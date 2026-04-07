import { BadRequestException, Injectable } from '@nestjs/common';

type Mode = 'normal' | 'error' | 'timeout' | 'silent-fail';

interface TimeOffBody {
  employeeId: string;
  locationId: string;
  daysRequested: number;
  requestId: string;
}

@Injectable()
export class HcmService {
  private readonly balances = new Map<string, number>();
  private mode: Mode = 'normal';

  private key(employeeId: string, locationId: string) {
    return `${employeeId}:${locationId}`;
  }

  private ensureBalance(employeeId: string, locationId: string): number {
    const k = this.key(employeeId, locationId);
    const existing = this.balances.get(k);
    if (existing == null) {
      this.balances.set(k, 10);
      return 10;
    }
    return existing;
  }

  getBalance(employeeId: string, locationId: string) {
    const balanceDays = this.ensureBalance(employeeId, locationId);
    return { employeeId, locationId, balanceDays };
  }

  setBalance(employeeId: string, locationId: string, balanceDays: number) {
    this.balances.set(this.key(employeeId, locationId), balanceDays);
    return { employeeId, locationId, balanceDays };
  }

  triggerAnniversary(employeeId: string, locationId: string, bonusDays: number) {
    const current = this.ensureBalance(employeeId, locationId);
    const next = current + bonusDays;
    this.balances.set(this.key(employeeId, locationId), next);
    return { employeeId, locationId, balanceDays: next };
  }

  setMode(mode: Mode) {
    this.mode = mode;
    return { mode };
  }

  reset() {
    this.balances.clear();
    this.mode = 'normal';
    return { ok: true };
  }

  async submitTimeOff(body: TimeOffBody) {
    switch (this.mode) {
      case 'normal': {
        return {
          success: true,
          submissionId: crypto.randomUUID(),
        };
      }
      case 'silent-fail': {
        return { success: true };
      }
      case 'error': {
        throw new BadRequestException({
          success: false,
          error: 'HCM rejected',
        });
      }
      case 'timeout': {
        await new Promise((r) => setTimeout(r, 10_000));
        throw new BadRequestException({
          success: false,
          error: 'HCM timeout',
        });
      }
      default: {
        throw new BadRequestException({
          success: false,
          error: 'HCM unknown mode',
        });
      }
    }
  }
}

