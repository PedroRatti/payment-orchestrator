import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PaymentWebhookRepository } from '../../../../src/application/ports/payment-webhook-repository';
import { PaymentWebhookEventType } from '../../../../src/application/ports/payment-webhook-verifier';
import { ProcessPaymentWebhookUseCase } from '../../../../src/application/use-cases/process-payment-webhook';
import { Payment } from '../../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';

const PROVIDER_PAYMENT_ID = 'pi_123';

describe('ProcessPaymentWebhookUseCase', () => {
  let paymentRepository: PaymentWebhookRepository;
  let useCase: ProcessPaymentWebhookUseCase;

  beforeEach(() => {
    paymentRepository = {
      findByProviderPaymentId: vi.fn(),
      update: vi.fn(),
    };

    useCase = new ProcessPaymentWebhookUseCase(paymentRepository);
  });

  it('approves a pending payment after a succeeded event', async () => {
    const payment = restorePayment(PaymentStatus.PENDING);

    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      payment,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.SUCCEEDED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(payment.status).toBe(PaymentStatus.APPROVED);
    expect(paymentRepository.update).toHaveBeenCalledWith(payment);
  });

  it('keeps a processing payment pending', async () => {
    const payment = restorePayment(PaymentStatus.PENDING);

    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      payment,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.PROCESSING,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(payment.status).toBe(PaymentStatus.PENDING);
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });

  it('declines a pending payment after a failed event', async () => {
    const payment = restorePayment(PaymentStatus.PENDING);

    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      payment,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.FAILED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(payment.status).toBe(PaymentStatus.DECLINED);
    expect(paymentRepository.update).toHaveBeenCalledWith(payment);
  });

  it('marks a pending payment as failed after a canceled event', async () => {
    const payment = restorePayment(PaymentStatus.PENDING);

    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      payment,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.CANCELED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(payment.status).toBe(PaymentStatus.FAILED);
    expect(payment.failureCode).toBe('payment_canceled');
    expect(payment.failureMessage).toBe('Payment was canceled by the provider');
    expect(paymentRepository.update).toHaveBeenCalledWith(payment);
  });

  it('ignores an event for an unknown payment', async () => {
    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      null,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.SUCCEEDED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(paymentRepository.update).not.toHaveBeenCalled();
  });

  it('ignores a repeated event for a terminal payment', async () => {
    const payment = restorePayment(PaymentStatus.APPROVED);

    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      payment,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.SUCCEEDED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(payment.status).toBe(PaymentStatus.APPROVED);
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });

  it('does not regress a terminal payment after an outdated event', async () => {
    const payment = restorePayment(PaymentStatus.DECLINED);

    vi.mocked(paymentRepository.findByProviderPaymentId).mockResolvedValue(
      payment,
    );

    await useCase.execute({
      type: PaymentWebhookEventType.SUCCEEDED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });

    expect(payment.status).toBe(PaymentStatus.DECLINED);
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });
});

function restorePayment(status: PaymentStatus): Payment {
  return Payment.restore({
    id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
    idempotencyKey: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.CARD,
    reference: 'order-123',
    status,
    providerPaymentMethodId: 'pm_card_visa',
    providerPaymentId: PROVIDER_PAYMENT_ID,
    createdAt: new Date('2026-12-03T20:00:00.000Z'),
    updatedAt: new Date('2026-12-03T20:00:01.000Z'),
  });
}
