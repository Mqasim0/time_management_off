import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimeOffBalance } from '../entities/time-off-balance.entity';

const RETRY_DELAYS_MS = [100, 200, 400];

@Injectable()
export class BalanceService {
  constructor(
    @InjectRepository(TimeOffBalance)
    private readonly balances: Repository<TimeOffBalance>,
  ) {}

  async getOrCreateBalance(employeeId: string): Promise<TimeOffBalance> {
    let balance = await this.balances.findOne({
      where: { employeeId },
    });
    if (!balance) {
      balance = this.balances.create({
        employeeId,
        amount: 0,
        balanceType: 'VACATION',
        syncedAt: null,
      });
      balance = await this.balances.save(balance);
    }
    return balance;
  }

  async getFreshBalance(employeeId: string): Promise<TimeOffBalance> {
    // Staleness check on read: if never synced or older than 60s, mark for sync
    const balance = await this.getOrCreateBalance(employeeId);
    const now = new Date();
    if (!balance.syncedAt) {
      return balance;
    }
    const ageMs = now.getTime() - balance.syncedAt.getTime();
    if (ageMs > 60_000) {
      balance.syncedAt = null;
      await this.balances.save(balance);
    }
    return balance;
  }

  async setBalance(
    employeeId: string,
    amount: number,
    syncedAt: Date | null = new Date(),
  ): Promise<TimeOffBalance> {
    let balance = await this.balances.findOne({ where: { employeeId } });
    if (!balance) {
      balance = this.balances.create({
        employeeId,
        amount,
        balanceType: 'VACATION',
        syncedAt,
      });
    } else {
      balance.amount = amount;
      balance.syncedAt = syncedAt;
    }
    return this.balances.save(balance);
  }

  async deductWithOptimisticLock(
    employeeId: string,
    amount: number,
  ): Promise<TimeOffBalance> {
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      const balance = await this.balances.findOne({
        where: { employeeId },
      });
      if (!balance) {
        throw new NotFoundException('Balance not found');
      }
      if (balance.amount < amount) {
        throw new ConflictException('Insufficient balance');
      }

      const currentVersion = balance.version;
      const qb = this.balances
        .createQueryBuilder()
        .update(TimeOffBalance)
        .set({
          amount: () => 'amount - :deduct',
          version: () => 'version + 1',
        })
        .where('id = :id', { id: balance.id })
        .andWhere('version = :version', { version: currentVersion })
        .andWhere('amount >= :amount', { amount })
        .setParameter('deduct', amount);

      const result = await qb.execute();

      if (result.affected && result.affected > 0) {
        return (await this.balances.findOne({
          where: { id: balance.id },
        })) as TimeOffBalance;
      }

      if (attempt < RETRY_DELAYS_MS.length) {
        await new Promise((resolve) =>
          setTimeout(resolve, RETRY_DELAYS_MS[attempt]),
        );
      }
    }

    throw new ConflictException('Failed to deduct balance due to contention');
  }

  async restore(
    employeeId: string,
    amount: number,
  ): Promise<TimeOffBalance> {
    const balance = await this.getOrCreateBalance(employeeId);
    balance.amount += amount;
    return this.balances.save(balance);
  }
}

