import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CreateTimeOffRequestDto } from '../dtos/create-time-off-request.dto';
import { RequestService } from '../services/request.service';
import { SyncService } from '../services/sync.service';
import { AuditLogService } from '../services/audit-log.service';

@Controller('time-off')
export class TimeOffController {
  constructor(
    private readonly requests: RequestService,
    private readonly sync: SyncService,
    private readonly audits: AuditLogService,
  ) {}

  @Get('balances/:employeeId')
  async getBalance(@Param('employeeId') employeeId: string) {
    return this.sync.syncBalanceIfStale(employeeId);
  }

  @Post('requests')
  async create(
    @Body() dto: CreateTimeOffRequestDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { request, idempotent } = await this.requests.create({
      employeeId: dto.employee_id,
      startDate: dto.start_date,
      endDate: dto.end_date,
      reason: dto.reason,
      idempotencyKey: dto.idempotency_key,
      amountDays: dto.amount_days,
    });
    res.status(idempotent ? 200 : 201);
    return { request, idempotent };
  }

  @Get('requests/:id')
  async get(@Param('id') id: string) {
    return this.requests.get(id);
  }

  @Get('requests/:id/audit')
  async audit(@Param('id') id: string) {
    return this.audits.listForRequest(id);
  }

  @Post('requests/:id/cancel')
  async cancel(
    @Param('id') id: string,
    @Headers('x-employee-id') employeeId: string,
  ) {
    return this.requests.cancel(id, employeeId);
  }

  @Post('requests/:id/approve')
  async approve(@Param('id') id: string, @Headers('x-actor-role') role: string) {
    return this.requests.approve(id, role);
  }

  @Post('requests/:id/reject')
  async reject(@Param('id') id: string, @Headers('x-actor-role') role: string) {
    return this.requests.reject(id, role);
  }
}

