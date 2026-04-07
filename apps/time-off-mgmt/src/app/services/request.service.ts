import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimeOffRequest, TimeOffRequestStatus } from '../entities/time-off-request.entity';
import { BalanceService } from './balance.service';
import { AuditLogService } from './audit-log.service';
import { HcmService } from './hcm.service';

function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

function diffDaysInclusive(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00.000Z`).getTime();
  const e = new Date(`${end}T00:00:00.000Z`).getTime();
  const days = Math.floor((e - s) / 86_400_000) + 1;
  return days;
}

@Injectable()
export class RequestService {
  constructor(
    @InjectRepository(TimeOffRequest)
    private readonly requests: Repository<TimeOffRequest>,
    private readonly balances: BalanceService,
    private readonly audits: AuditLogService,
    private readonly hcm: HcmService,
  ) {}

  async create(input: {
    employeeId: string;
    startDate: string;
    endDate: string;
    reason?: string;
    idempotencyKey?: string;
    amountDays?: number;
  }) {
    if (input.idempotencyKey) {
      const existing = await this.requests.findOne({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return { request: existing, idempotent: true };
      }
    }

    if (input.startDate > input.endDate) {
      throw new ConflictException('Invalid date range');
    }

    const amountDays = input.amountDays ?? diffDaysInclusive(input.startDate, input.endDate);

    // Overlap check (defensive local validation)
    const existing = await this.requests.find({
      where: { employeeId: input.employeeId },
    });
    const activeStatuses: TimeOffRequestStatus[] = ['PROCESSING', 'PENDING', 'APPROVED'];
    const hasOverlap = existing.some((r) => {
      if (!activeStatuses.includes(r.status)) return false;
      return datesOverlap(input.startDate, input.endDate, r.startDate, r.endDate);
    });
    if (hasOverlap) {
      throw new ConflictException('Date range overlaps with existing request');
    }

    let request = this.requests.create({
      employeeId: input.employeeId,
      startDate: input.startDate,
      endDate: input.endDate,
      reason: input.reason ?? null,
      status: 'PROCESSING',
      deductedAmount: amountDays,
      idempotencyKey: input.idempotencyKey ?? null,
      balanceId: null,
      hcmRequestId: null,
    });
    request = await this.requests.save(request);
    await this.audits.record('REQUEST_PROCESSING', request.id, {
      employeeId: request.employeeId,
      startDate: request.startDate,
      endDate: request.endDate,
      amountDays,
    });

    // Deduct (optimistic lock + retries)
    try {
      const balance = await this.balances.getOrCreateBalance(input.employeeId);
      request.balanceId = balance.id;
      await this.requests.save(request);
      await this.balances.deductWithOptimisticLock(input.employeeId, amountDays);
      await this.audits.record('BALANCE_DEDUCTED', request.id, { amountDays });
    } catch (e) {
      request.status = 'FAILED';
      await this.requests.save(request);
      await this.audits.record('REQUEST_FAILED', request.id, {
        stage: 'DEDUCT',
        error: (e as Error).message,
      });
      throw e;
    }

    // Call mock HCM
    try {
      const hcmResp = await this.hcm.createTimeOffRequest({
        employeeId: input.employeeId,
        startDate: input.startDate,
        endDate: input.endDate,
        amount: amountDays,
      });
      request.status = 'PENDING';
      request.hcmRequestId = hcmResp.hcmRequestId;
      request = await this.requests.save(request);
      await this.audits.record('REQUEST_SUBMITTED', request.id, {
        hcmRequestId: request.hcmRequestId,
      });
      return { request, idempotent: false };
    } catch (e) {
      // Failure: restore balance, mark FAILED
      await this.balances.restore(input.employeeId, amountDays);
      await this.audits.record('BALANCE_RESTORED', request.id, { amountDays });
      request.status = 'FAILED';
      request = await this.requests.save(request);
      await this.audits.record('REQUEST_FAILED', request.id, {
        stage: 'HCM',
        error: (e as Error).message,
      });
      throw new ServiceUnavailableException((e as Error).message);
    }
  }

  async get(id: string) {
    const req = await this.requests.findOne({ where: { id } });
    if (!req) throw new NotFoundException('Request not found');
    return req;
  }

  async cancel(id: string, actorEmployeeId: string) {
    const req = await this.get(id);
    if (req.employeeId !== actorEmployeeId) {
      throw new ForbiddenException('Not allowed');
    }
    if (req.status !== 'PENDING' && req.status !== 'PROCESSING') {
      throw new ConflictException('Cannot cancel');
    }
    await this.balances.restore(req.employeeId, req.deductedAmount);
    await this.audits.record('BALANCE_RESTORED', req.id, {
      amountDays: req.deductedAmount,
    });
    req.status = 'CANCELLED';
    const saved = await this.requests.save(req);
    await this.audits.record('REQUEST_CANCELLED', req.id);
    return saved;
  }

  async approve(id: string, actorRole: string) {
    if (actorRole !== 'MANAGER') throw new ForbiddenException('Not allowed');
    const req = await this.get(id);
    if (req.status !== 'PENDING') throw new ConflictException('Cannot approve');
    req.status = 'APPROVED';
    const saved = await this.requests.save(req);
    await this.audits.record('REQUEST_APPROVED', req.id);
    return saved;
  }

  async reject(id: string, actorRole: string) {
    if (actorRole !== 'MANAGER') throw new ForbiddenException('Not allowed');
    const req = await this.get(id);
    if (req.status !== 'PENDING') throw new ConflictException('Cannot reject');
    await this.balances.restore(req.employeeId, req.deductedAmount);
    await this.audits.record('BALANCE_RESTORED', req.id, { amountDays: req.deductedAmount });
    req.status = 'REJECTED';
    const saved = await this.requests.save(req);
    await this.audits.record('REQUEST_REJECTED', req.id);
    return saved;
  }
}

