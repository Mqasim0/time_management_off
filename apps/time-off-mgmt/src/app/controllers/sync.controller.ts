import { Controller, Param, Post } from '@nestjs/common';
import { SyncService } from '../services/sync.service';

@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Post('balances/:employeeId')
  async syncBalance(@Param('employeeId') employeeId: string) {
    return this.sync.syncBalance(employeeId);
  }
}

