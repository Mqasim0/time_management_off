import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { TimeOffBalance } from './entities/time-off-balance.entity';
import { TimeOffRequest } from './entities/time-off-request.entity';
import { HcmController } from './controllers/hcm.controller';
import { SyncController } from './controllers/sync.controller';
import { TimeOffController } from './controllers/time-off.controller';
import { AuditLogService } from './services/audit-log.service';
import { BalanceService } from './services/balance.service';
import { HcmService } from './services/hcm.service';
import { RequestService } from './services/request.service';
import { SyncService } from './services/sync.service';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      TypeOrmModule.forRoot({
        type: 'better-sqlite3',
        database: ':memory:',
        entities: [TimeOffBalance, TimeOffRequest, AuditLog],
        synchronize: true,
        dropSchema: true,
      }),
      TypeOrmModule.forFeature([TimeOffBalance, TimeOffRequest, AuditLog]),
    ],
    controllers: [TimeOffController, SyncController, HcmController],
    providers: [
      BalanceService,
      RequestService,
      SyncService,
      AuditLogService,
      HcmService,
    ],
  }).compile();

  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.init();
  return app;
}

