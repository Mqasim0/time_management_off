import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

const decimalToNumberTransformer = {
  to: (value: number) => value,
  from: (value: string | number | null) => (value == null ? 0 : Number(value)),
};

export type TimeOffRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'PROCESSING'
  | 'FAILED';

@Entity({ name: 'time_off_request' })
export class TimeOffRequest {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text', name: 'employee_id' })
  employeeId!: string;

  @Column({ type: 'text', name: 'location_id' })
  locationId!: string;

  @Column({ type: 'date', name: 'start_date' })
  startDate!: string;

  @Column({ type: 'date', name: 'end_date' })
  endDate!: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    name: 'days_requested',
    transformer: decimalToNumberTransformer,
  })
  daysRequested!: number;

  @Column({
    type: 'text',
    default: 'PENDING',
  })
  status!: TimeOffRequestStatus;

  @Index({ unique: true })
  @Column({ type: 'text', name: 'idempotency_key', nullable: true, unique: true })
  idempotencyKey!: string | null;

  @Column({ type: 'text', name: 'hcm_submission_id', nullable: true })
  hcmSubmissionId!: string | null;

  @Column({ type: 'text', name: 'approved_by', nullable: true })
  approvedBy!: string | null;

  @Column({ type: 'datetime', name: 'approved_at', nullable: true })
  approvedAt!: Date | null;

  @Column({
    type: 'datetime',
    name: 'created_at',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;
}

