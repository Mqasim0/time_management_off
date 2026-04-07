import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { HcmService } from './hcm.service';

@Controller('hcm')
export class HcmController {
  constructor(private readonly hcmService: HcmService) {}

  @Get('balances/:employeeId/:locationId')
  getBalance(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    return this.hcmService.getBalance(employeeId, locationId);
  }

  @Post('time-off')
  submitTimeOff(
    @Body()
    body: {
      employeeId: string;
      locationId: string;
      daysRequested: number;
      requestId: string;
    },
  ) {
    return this.hcmService.submitTimeOff(body);
  }

  @Post('test/set-balance')
  setBalance(
    @Body()
    body: { employeeId: string; locationId: string; balanceDays: number },
  ) {
    return this.hcmService.setBalance(
      body.employeeId,
      body.locationId,
      body.balanceDays,
    );
  }

  @Post('test/set-mode')
  setMode(@Body() body: { mode: 'normal' | 'error' | 'timeout' | 'silent-fail' }) {
    return this.hcmService.setMode(body.mode);
  }

  @Post('test/trigger-anniversary')
  triggerAnniversary(
    @Body()
    body: { employeeId: string; locationId: string; bonusDays: number },
  ) {
    return this.hcmService.triggerAnniversary(
      body.employeeId,
      body.locationId,
      body.bonusDays,
    );
  }

  @Post('test/reset')
  reset() {
    return this.hcmService.reset();
  }
}

