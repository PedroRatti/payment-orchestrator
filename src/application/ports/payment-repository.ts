import type { Payment } from '../../domain/entities/payment';

export interface PaymentRepository {
  create(payment: Payment): Promise<void>;
  update(payment: Payment): Promise<void>;
  findById(id: string): Promise<Payment | null>;
  findByIdempotencyKey(idempotencyKey: string): Promise<Payment | null>;
}
