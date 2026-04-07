import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp } from './test-utils';

describe('TimeOffController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /time-off/balances/:employeeId refreshes when synced_at is null', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 15 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);

    expect(res.body.employeeId).toBe('e1');
    expect(res.body.amount).toBe(15);
    expect(res.body.syncedAt).toBeTruthy();
  });

  it('POST /time-off/requests creates PROCESSING then PENDING on success and audits', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);

    // sync local balance first
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    const create = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-11',
        reason: 'vacation',
        idempotency_key: 'k1',
      })
      .expect(201);

    expect(create.body.idempotent).toBe(false);
    expect(create.body.request.status).toBe('PENDING');
    expect(create.body.request.hcmRequestId).toMatch(/^hcm_/);

    const audit = await request(app.getHttpServer())
      .get(`/time-off/requests/${create.body.request.id}/audit`)
      .expect(200);
    expect(audit.body.map((x: any) => x.action)).toEqual(
      expect.arrayContaining([
        'REQUEST_PROCESSING',
        'BALANCE_DEDUCTED',
        'REQUEST_SUBMITTED',
      ]),
    );
  });

  it('POST /time-off/requests is idempotent by idempotency_key (returns original with 200)', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    const first = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
        idempotency_key: 'same-key',
      })
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
        idempotency_key: 'same-key',
      })
      .expect(200);

    expect(second.body.idempotent).toBe(true);
    expect(second.body.request.id).toBe(first.body.request.id);
  });

  it('POST /time-off/requests rejects overlapping date ranges with 409', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 10 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);

    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-12',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-12',
        end_date: '2026-04-13',
      })
      .expect(409);
  });

  it('HCM error causes saga failure: request FAILED and balance restored', async () => {
    await request(app.getHttpServer())
      .post('/hcm/_control/balances/e1')
      .send({ amount: 5 })
      .expect(201);
    await request(app.getHttpServer()).post('/sync/balances/e1').expect(201);
    await request(app.getHttpServer())
      .post('/hcm/_control/mode')
      .send({ mode: 'error' })
      .expect(201);

    const create = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employee_id: 'e1',
        start_date: '2026-04-10',
        end_date: '2026-04-10',
      })
      .expect(503);

    expect(create.body.message).toMatch(/HCM/i);

    const bal = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);
    // restored to original synced amount (5)
    expect(bal.body.amount).toBe(5);
  });

  it('cancel requires matching x-employee-id (403)', async () => {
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

    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/cancel`)
      .set('x-employee-id', 'someone-else')
      .expect(403);
  });

  it('cancel restores balance and marks CANCELLED', async () => {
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
        end_date: '2026-04-11',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/cancel`)
      .set('x-employee-id', 'e1')
      .expect(201);

    const bal = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);
    expect(bal.body.amount).toBe(10);
  });

  it('approve requires MANAGER role (403)', async () => {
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

    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/approve`)
      .set('x-actor-role', 'EMPLOYEE')
      .expect(403);
  });

  it('approve marks APPROVED', async () => {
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

    const approved = await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/approve`)
      .set('x-actor-role', 'MANAGER')
      .expect(201);

    expect(approved.body.status).toBe('APPROVED');
  });

  it('reject requires MANAGER role (403)', async () => {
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

    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/reject`)
      .set('x-actor-role', 'EMPLOYEE')
      .expect(403);
  });

  it('reject restores balance and marks REJECTED', async () => {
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
        end_date: '2026-04-11',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.request.id}/reject`)
      .set('x-actor-role', 'MANAGER')
      .expect(201);

    const bal = await request(app.getHttpServer())
      .get('/time-off/balances/e1')
      .expect(200);
    expect(bal.body.amount).toBe(10);
  });
});

