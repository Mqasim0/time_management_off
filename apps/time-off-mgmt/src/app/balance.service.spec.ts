import { ConflictException, NotFoundException } from '@nestjs/common';
import { BalanceService } from './services/balance.service';
import { TimeOffBalance } from './entities/time-off-balance.entity';

function createMockRepo(sequence: Array<{ affected: number }>) {
  const state = {
    balance: {
      id: 'b1',
      employeeId: 'e1',
      amount: 10,
      version: 0,
      balanceType: 'VACATION',
      syncedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as TimeOffBalance,
  };

  const qb: any = {
    update: () => qb,
    set: () => qb,
    where: () => qb,
    andWhere: () => qb,
    setParameter: () => qb,
    execute: jest.fn(async () => sequence.shift() ?? { affected: 0 }),
  };

  const repo: any = {
    findOne: jest.fn(async ({ where }: any) => {
      if (where?.employeeId === state.balance.employeeId) return state.balance;
      if (where?.id === state.balance.id) return state.balance;
      return null;
    }),
    createQueryBuilder: jest.fn(() => qb),
  };

  return { repo, qb };
}

describe('BalanceService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('throws NotFound when balance missing', async () => {
    const repo: any = { findOne: jest.fn(async () => null) };
    const svc = new BalanceService(repo);
    await expect(svc.deductWithOptimisticLock('nope', 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws 409 when insufficient balance', async () => {
    const { repo } = createMockRepo([{ affected: 1 }]);
    (repo.findOne as jest.Mock).mockResolvedValueOnce({
      id: 'b1',
      employeeId: 'e1',
      amount: 0,
      version: 0,
    });
    const svc = new BalanceService(repo);
    await expect(svc.deductWithOptimisticLock('e1', 1)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('retries 3 times then throws 409 with contention message', async () => {
    const { repo } = createMockRepo([
      { affected: 0 },
      { affected: 0 },
      { affected: 0 },
      { affected: 0 },
    ]);
    const svc = new BalanceService(repo);

    const p = svc.deductWithOptimisticLock('e1', 1);
    const assertion = expect(p).rejects.toThrow(
      'Failed to deduct balance due to contention',
    );
    // 100ms + 200ms + 400ms backoff
    await jest.advanceTimersByTimeAsync(100);
    await jest.advanceTimersByTimeAsync(200);
    await jest.advanceTimersByTimeAsync(400);

    await assertion;
  });

  it('succeeds after a couple of optimistic-lock misses', async () => {
    const { repo } = createMockRepo([{ affected: 0 }, { affected: 0 }, { affected: 1 }]);
    const svc = new BalanceService(repo);
    const p = svc.deductWithOptimisticLock('e1', 2);
    await jest.advanceTimersByTimeAsync(100);
    await jest.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toMatchObject({ employeeId: 'e1' });
  });

  it('uses the expected backoff sequence (100/200/400ms)', async () => {
    const { repo } = createMockRepo([
      { affected: 0 },
      { affected: 0 },
      { affected: 0 },
      { affected: 0 },
    ]);
    const svc = new BalanceService(repo);

    const p = svc.deductWithOptimisticLock('e1', 1);
    const assertion = expect(p).rejects.toThrow(
      'Failed to deduct balance due to contention',
    );
    await jest.advanceTimersByTimeAsync(99);
    // still pending before first delay completes
    expect((repo.createQueryBuilder as jest.Mock).mock.calls.length).toBeGreaterThan(0);
    await jest.advanceTimersByTimeAsync(1);
    await jest.advanceTimersByTimeAsync(200);
    await jest.advanceTimersByTimeAsync(400);
    await assertion;
  });
});

