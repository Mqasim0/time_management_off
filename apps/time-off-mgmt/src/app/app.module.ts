import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TimeOffBalance } from './entities/time-off-balance.entity';
import { TimeOffRequest } from './entities/time-off-request.entity';
import { AuditLog } from './entities/audit-log.entity';
import { BalanceService } from './services/balance.service';
import { RequestService } from './services/request.service';
import { SyncService } from './services/sync.service';
import { AuditLogService } from './services/audit-log.service';
import { TimeOffController } from './controllers/time-off.controller';
import { SyncController } from './controllers/sync.controller';
import { HcmController } from './controllers/hcm.controller';
import { HcmService } from './services/hcm.service';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: 'time-off-mgmt.sqlite',
      entities: [TimeOffBalance, TimeOffRequest, AuditLog],
      synchronize: true,
    }),
    TypeOrmModule.forFeature([TimeOffBalance, TimeOffRequest, AuditLog]),
  ],
  controllers: [
    AppController,
    TimeOffController,
    SyncController,
    HcmController,
  ],
  providers: [
    AppService,
    BalanceService,
    RequestService,
    SyncService,
    AuditLogService,
    HcmService,
  ],
})
export class AppModule {}
