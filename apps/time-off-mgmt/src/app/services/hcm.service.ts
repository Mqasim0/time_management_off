import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export type HcmMode = 'normal' | 'error' | 'timeout' | 'silent-fail';

@Injectable()
export class HcmService {
  private mode: HcmMode = 'normal';
  private balances = new Map<string, number>();

  setMode(mode: HcmMode) {
    this.mode = mode;
  }

  seedBalance(employeeId: string, amount: number) {
    this.balances.set(employeeId, amount);
  }

  getMode() {
    return this.mode;
  }

  async getTimeOffBalance(employeeId: string): Promise<{ employeeId: string; amount: number }> {
    await this.simulate();
    return {
      employeeId,
      amount: this.balances.get(employeeId) ?? 0,
    };
  }

  async createTimeOffRequest(payload: {
    employeeId: string;
    startDate: string;
    endDate: string;
    amount: number;
  }): Promise<{ hcmRequestId: string }> {
    await this.simulate();
    // If `simulate()` returns, we are in normal mode.
    const current = this.balances.get(payload.employeeId) ?? 0;
    this.balances.set(payload.employeeId, current - payload.amount);
    return { hcmRequestId: `hcm_${Math.random().toString(16).slice(2)}` };
  }

  private async simulate() {
    if (this.mode === 'timeout') {
      // Simulate a hung downstream call: callers should treat as failure.
      const ms = process.env.HCM_SIM_TIMEOUT_MS
        ? Number(process.env.HCM_SIM_TIMEOUT_MS)
        : 25;
      await new Promise((resolve) => setTimeout(resolve, ms));
      throw new ServiceUnavailableException('HCM timeout');
    }
    if (this.mode === 'error') {
      throw new ServiceUnavailableException('HCM error');
    }
    if (this.mode === 'silent-fail') {
      // Acts like a non-throwing but invalid response scenario.
      throw new ServiceUnavailableException('HCM silent failure');
    }
  }
}

