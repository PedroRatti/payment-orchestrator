import { PaymentStatus } from '../../domain/enums/payment-status';
import type { PaymentWebhookRepository } from '../ports/payment-webhook-repository';
import {
  PaymentWebhookEventType,
  type PaymentWebhookEvent,
} from '../ports/payment-webhook-verifier';

export class ProcessPaymentWebhookUseCase {
  constructor(private readonly paymentRepository: PaymentWebhookRepository) {}

  async execute(event: PaymentWebhookEvent): Promise<void> {
    const payment = await this.paymentRepository.findByProviderPaymentId(
      event.providerPaymentId,
    );

    if (payment === null || payment.status !== PaymentStatus.PENDING) {
      return;
    }

    switch (event.type) {
      case PaymentWebhookEventType.PROCESSING:
        return;

      case PaymentWebhookEventType.SUCCEEDED:
        payment.markAsApproved(event.providerPaymentId);
        break;

      case PaymentWebhookEventType.FAILED:
        payment.markAsDeclined(event.providerPaymentId);
        break;

      case PaymentWebhookEventType.CANCELED:
        payment.markAsFailed(
          'payment_canceled',
          'Payment was canceled by the provider',
          event.providerPaymentId,
        );
        break;
    }

    await this.paymentRepository.update(payment);
  }
}
