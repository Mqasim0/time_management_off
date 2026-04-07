import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

const decimalToNumberTransformer = {
  to: (value: number) => value,
  from: (value: string | number | null) => (value == null ? 0 : Number(value)),
};

@Entity({ name: 'leave_balance' })
@Index(['employeeId', 'locationId'], { unique: true })
export class LeaveBalance {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'text', name: 'employee_id' })
  employeeId!: string;

  @Column({ type: 'text', name: 'location_id' })
  locationId!: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    name: 'balance_days',
    default: 0,
    transformer: decimalToNumberTransformer,
  })
  balanceDays!: number;

  @Column({ type: 'integer', default: 0 })
  version!: number;

  @Column({ type: 'datetime', name: 'synced_at', nullable: true })
  syncedAt!: Date | null;

  @Column({
    type: 'datetime',
    name: 'created_at',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;

  @Column({
    type: 'datetime',
    name: 'updated_at',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt!: Date;
}

