import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import axios, { AxiosError } from 'axios';

type HcmTimeOffResponse =
  | { success: true; submissionId: string }
  | { success: true }
  | { success: false; error: string };

type HcmBalanceResponse = {
  employeeId: string;
  locationId: string;
  balanceDays: number;
};

@Injectable()
export class HcmClientService {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxAttempts: number;

  constructor() {
    this.baseUrl = process.env.MOCK_HCM_URL || 'http://localhost:3001';
    this.timeoutMs = Number(process.env.HCM_REQUEST_TIMEOUT_MS || 2000);
    this.maxAttempts = 3;
  }

  private async sleep(ms: number) {
    await new Promise((r) => setTimeout(r, ms));
  }

  private isTimeoutError(err: AxiosError) {
    return err.code === 'ECONNABORTED' || /timeout/i.test(err.message);
  }

  private async requestWithRetry<T>(fn: () => Promise<T>) {
    const backoffs = [100, 200, 400];

    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (e) {
        const err = e as AxiosError;
        const shouldRetry = this.isTimeoutError(err) || !err.response;

        if (!shouldRetry || attempt === this.maxAttempts - 1) {
          throw e;
        }

        await this.sleep(backoffs[attempt] ?? 400);
      }
    }

    // Unreachable
    throw new Error('requestWithRetry exhausted');
  }

  async getBalance(
    employeeId: string,
    locationId: string,
  ): Promise<HcmBalanceResponse> {
    const url = `${this.baseUrl}/hcm/balances/${employeeId}/${locationId}`;

    try {
      const res = await this.requestWithRetry(() =>
        axios.get<HcmBalanceResponse>(url, {
          timeout: this.timeoutMs,
        }),
      );
      return res.data;
    } catch (e) {
      const err = e as AxiosError;
      const isTimeout = err.isAxiosError ? this.isTimeoutError(err) : false;
      if (isTimeout) {
        throw new HttpException(
          'HCM timeout',
          HttpStatus.GATEWAY_TIMEOUT,
        );
      }
      throw new HttpException(
        'Failed to fetch HCM balance',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  async submitTimeOff(input: {
    employeeId: string;
    locationId: string;
    daysRequested: number;
    requestId: string;
  }): Promise<HcmTimeOffResponse> {
    const url = `${this.baseUrl}/hcm/time-off`;

    try {
      const res = await this.requestWithRetry(() =>
        axios.post<HcmTimeOffResponse>(url, input, {
          timeout: this.timeoutMs,
        }),
      );

      if (res.data && 'success' in res.data && res.data.success === false) {
        throw new HttpException(
          (res.data as any).error || 'HCM rejected',
          HttpStatus.BAD_GATEWAY,
        );
      }

      return res.data;
    } catch (e) {
      const err = e as AxiosError;
      const isTimeout = err.isAxiosError ? this.isTimeoutError(err) : false;
      if (isTimeout) {
        throw new HttpException(
          'HCM timeout',
          HttpStatus.GATEWAY_TIMEOUT,
        );
      }

      if (err.response?.status) {
        throw new HttpException(
          'HCM rejected',
          HttpStatus.BAD_GATEWAY,
        );
      }

      throw new HttpException(
        'Failed to submit time-off',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }
}

