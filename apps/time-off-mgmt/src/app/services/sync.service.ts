import { Injectable } from '@nestjs/common';
import { BalanceService } from './balance.service';
import { HcmService } from './hcm.service';

@Injectable()
export class SyncService {
  constructor(
    private readonly balanceService: BalanceService,
    private readonly hcm: HcmService,
  ) {}

  async syncBalance(employeeId: string) {
    const remote = await this.hcm.getTimeOffBalance(employeeId);
    return this.balanceService.setBalance(employeeId, remote.amount, new Date());
  }

  async syncBalanceIfStale(employeeId: string) {
    const balance = await this.balanceService.getFreshBalance(employeeId);
    if (!balance.syncedAt) {
      return this.syncBalance(employeeId);
    }
    return balance;
  }
}

