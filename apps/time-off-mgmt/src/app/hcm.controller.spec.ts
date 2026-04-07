import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './test-utils';

describe('HcmController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /hcm/_control/mode switches modes', async () => {
    const res = await request(app.getHttpServer())
      .post('/hcm/_control/mode')
      .send({ mode: 'normal' })
      .expect(201);
    expect(res.body.mode).toBe('normal');
  });

  it('POST /hcm/_control/balances/:employeeId seeds and GET /hcm/balances reads', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 42 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get('/hcm/balances/e1')
      .expect(200);
    expect(res.body).toEqual({ employeeId: 'e1', amount: 42 });
  });

  it('POST /hcm/time-off returns an hcmRequestId in normal mode', async () => {
    const res = await request(app.getHttpServer())
      .post('/hcm/time-off')
      .send({ employeeId: 'e1', startDate: '2026-04-10', endDate: '2026-04-10', amount: 1 })
      .expect(201);
    expect(res.body.hcmRequestId).toMatch(/^hcm_/);

    // cover: non-normal modes throw 503 (silent-fail + timeout)
    await request(app.getHttpServer())
      .post('/hcm/_control/mode')
      .send({ mode: 'silent-fail' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/hcm/time-off')
      .send({ employeeId: 'e1', startDate: '2026-04-10', endDate: '2026-04-10', amount: 1 })
      .expect(503);

    await request(app.getHttpServer())
      .post('/hcm/_control/mode')
      .send({ mode: 'timeout' })
      .expect(201);
    const prevTimeout = process.env.HCM_SIM_TIMEOUT_MS;
    try {
      // cover: default timeout duration path (env unset)
      delete process.env.HCM_SIM_TIMEOUT_MS;
      await request(app.getHttpServer())
        .post('/hcm/time-off')
        .send({ employeeId: 'e1', startDate: '2026-04-10', endDate: '2026-04-10', amount: 1 })
        .expect(503);

      // cover: configured timeout duration path (env set)
      process.env.HCM_SIM_TIMEOUT_MS = '1';
      await request(app.getHttpServer())
        .post('/hcm/time-off')
        .send({ employeeId: 'e1', startDate: '2026-04-10', endDate: '2026-04-10', amount: 1 })
        .expect(503);
    } finally {
      process.env.HCM_SIM_TIMEOUT_MS = prevTimeout;
    }
  });

  it('invalid mode payload fails validation with 400', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/mode')
      .send({ mode: 'nope' })
      .expect(400);
  });

  it('GET /hcm/balances default is 0 when not seeded', async () => {
    const res = await request(app.getHttpServer())
      .get('/hcm/balances/unseeded')
      .expect(200);
    expect(res.body).toEqual({ employeeId: 'unseeded', amount: 0 });
  });
});

