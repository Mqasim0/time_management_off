import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'time_off_balances' })
export class TimeOffBalance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'balance_type', default: 'VACATION' })
  balanceType!: string;

  @Column('integer', { name: 'amount' })
  amount!: number;

  @Column('integer', { name: 'version', default: 0 })
  version!: number;

  @Column({ name: 'synced_at', type: 'datetime', nullable: true })
  syncedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;
}

