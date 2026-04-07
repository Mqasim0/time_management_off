import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './test-utils';

describe('Request saga behaviors (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('validates DTOs (missing employee_id -> 400)', async () => {
    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({ start_date: '2026-04-10', end_date: '2026-04-10' })
      .expect(400);
  });

  it('rejects start_date > end_date with 409', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-11',
        end_date: '2026-04-10',
      })
      .expect(409);
  });

  it('rejects when insufficient balance with 409', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 0 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
      })
      .expect(409);
  });

  it('records failure audits on HCM failure (includes BALANCE_RESTORED)', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 5 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);
    await request(app.getHttpServer())
      .post('/hcm/_control/mode')
      .send({ mode: 'error' })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
        idempotency_key: 'fail-key',
      })
      .expect(503);

    expect(res.body.message).toMatch(/HCM/i);

    // idempotency should return the same FAILED request record now
    const res2 = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
        idempotency_key: 'fail-key',
      })
      .expect(200);

    const audit = await request(app.getHttpServer())
      .get(`/time-off/requests/${res2.body.request.id}/audit`)
      .expect(200);
    expect(audit.body.map((x: any) => x.action)).toEqual(
      expect.arrayContaining(['REQUEST_FAILED', 'BALANCE_RESTORED']),
    );
  });

  it('cannot approve a non-PENDING request (409)', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    const created = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
      })
      .expect(201);

    // approve once
    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/approve`)
      .set('x-actor-role', 'MANAGER')
      .expect(201);

    // approve again -> 409
    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/approve`)
      .set('x-actor-role', 'MANAGER')
      .expect(409);

    // cover: reject on non-PENDING -> 409
    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/reject`)
      .set('x-actor-role', 'MANAGER')
      .expect(409);

    // cover: cancel on non-PENDING -> 409
    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/cancel`)
      .set('x-employee-id', 'e1')
      .expect(409);
  });

  it('covers amount_days override, invalid amount_days, and non-active overlap behavior', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e2')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e2').expect(201);

    // cover: amount_days override (uses input.amountDays ?? diffDaysInclusive branch)
    const created = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e2',
        start_date: '2026-04-10',
        end_date: '2026-04-15',
        amount_days: 1,
      })
      .expect(201);

    // cancel it to make status non-active for overlap check
    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/cancel`)
      .set('x-employee-id', 'e2')
      .expect(201);

    // cover: overlap check skipping non-active statuses
    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e2',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
      })
      .expect(201);

    // cover: invalid amount_days (<= 0) -> 409
    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e2',
        start_date: '2026-04-20',
        end_date: '2026-04-20',
        amount_days: 0,
      })
      .expect(400);

    // cover: get nonexistent -> 404
    await request(app.getHttpServer())
      .get('/time-off/requests/does-not-exist')
      .expect(404);
  });
});

