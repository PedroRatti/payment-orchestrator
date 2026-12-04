import type { Payment } from '../../domain/entities/payment';

export interface PaymentWebhookRepository {
  update(payment: Payment): Promise<void>;
  findByProviderPaymentId(providerPaymentId: string): Promise<Payment | null>;
}
