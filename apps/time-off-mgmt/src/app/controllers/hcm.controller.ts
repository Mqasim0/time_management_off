import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { SetHcmModeDto } from '../dtos/set-hcm-mode.dto';
import { HcmService } from '../services/hcm.service';

@Controller('hcm')
export class HcmController {
  constructor(private readonly hcm: HcmService) {}

  // Control endpoints for tests
  @Post('_control/mode')
  setMode(@Body() dto: SetHcmModeDto) {
    this.hcm.setMode(dto.mode);
    return { mode: this.hcm.getMode() };
  }

  @Post('_control/balances/:employeeId')
  seed(@Param('employeeId') employeeId: string, @Body() body: { amount: number }) {
    this.hcm.seedBalance(employeeId, body.amount);
    return { employeeId, amount: body.amount };
  }

  // Mock HCM APIs
  @Get('balances/:employeeId')
  async getBalance(@Param('employeeId') employeeId: string) {
    return this.hcm.getTimeOffBalance(employeeId);
  }

  @Post('time-off')
  async createTimeOff(@Body() body: { employeeId: string; startDate: string; endDate: string; amount: number }) {
    return this.hcm.createTimeOffRequest(body);
  }
}

