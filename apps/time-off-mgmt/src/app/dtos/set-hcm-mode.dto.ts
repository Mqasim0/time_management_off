import { IsIn } from 'class-validator';
import type { HcmMode } from '../services/hcm.service';

export class SetHcmModeDto {
  @IsIn(['normal', 'error', 'timeout', 'silent-fail'])
  mode!: HcmMode;
}

