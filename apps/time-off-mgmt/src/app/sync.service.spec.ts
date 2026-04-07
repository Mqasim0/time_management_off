import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './test-utils';

describe('Sync + balance staleness (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /sync/balances/:employeeId pulls from HCM', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 7 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/sync/balances/e1')
      .expect(201);
    expect(res.body.employeeId).toBe('e1');
    expect(res.body.amount).toBe(7);
    expect(res.body.syncedAt).toBeTruthy();
  });

  it('GET /time-off/balances/:employeeId refreshes when syncedAt older than 60s', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-04-07T00:00:00.000Z').getTime());

    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    // advance >60s and change HCM value
    jest.advanceTimersByTime(61_000);
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 99 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);
    expect(res.body.amount).toBe(99);
    jest.useRealTimers();
  });

  it('GET /time-off/balances/:employeeId does not refresh when syncedAt is recent', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-04-07T00:00:00.000Z').getTime());

    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    // change HCM but do not pass 60s
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 55 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);
    expect(res.body.amount).toBe(10);
    jest.useRealTimers();
  });

  it('GET /time-off/balances/:employeeId refreshes again once marked stale', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-04-07T00:00:00.000Z').getTime());

    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    jest.advanceTimersByTime(61_000);
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 11 })
      .expect(201);

    await request(app.getHttpServer()).get('/time-off/balances/e1').expect(200);

    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 12 })
      .expect(201);

    jest.advanceTimersByTime(61_000);
    const res2 = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);
    expect(res2.body.amount).toBe(12);
    jest.useRealTimers();
  });
});

