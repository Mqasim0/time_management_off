import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type TimeOffRequestStatus =
  | 'PROCESSING'
  | 'PENDING'
  | 'FAILED'
  | 'CANCELLED'
  | 'APPROVED'
  | 'REJECTED';

@Entity({ name: 'time_off_requests' })
export class TimeOffRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate!: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate!: string;

  @Column({ name: 'reason', nullable: true })
  reason!: string | null;

  @Column({ name: 'status', default: 'PROCESSING' })
  status!: TimeOffRequestStatus;

  @Column({ name: 'deducted_amount', type: 'integer', default: 0 })
  deductedAmount!: number;

  @Column({ name: 'balance_id', nullable: true })
  balanceId!: string | null;

  @Index({ unique: true })
  @Column({ name: 'idempotency_key', nullable: true })
  idempotencyKey!: string | null;

  @Column({ name: 'hcm_request_id', nullable: true })
  hcmRequestId!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;
}

