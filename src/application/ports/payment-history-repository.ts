import type { Payment } from '../../domain/entities/payment';
import type { PaymentStatus } from '../../domain/enums/payment-status';

export interface FindPaymentsInput {
  page: number;
  limit: number;
  status?: PaymentStatus;
  reference?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

export interface FindPaymentsOutput {
  payments: Payment[];
  total: number;
}

export interface PaymentHistoryRepository {
  findMany(input: FindPaymentsInput): Promise<FindPaymentsOutput>;
}
