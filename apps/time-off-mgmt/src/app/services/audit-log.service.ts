import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../entities/audit-log.entity';

@Injectable()
export class AuditLogService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly audits: Repository<AuditLog>,
  ) {}

  async record(action: string, requestId: string | null, details?: unknown) {
    const entry = this.audits.create({
      action,
      requestId,
      details: details ? JSON.stringify(details) : null,
    });
    return this.audits.save(entry);
  }

  async listForRequest(requestId: string) {
    return this.audits.find({
      where: { requestId },
      order: { createdAt: 'ASC' },
    });
  }
}

