import { describe, expect, it } from 'vitest';

import { Payment } from '../../../src/domain/entities/payment';
import { PaymentStatus } from '../../../src/domain/enums/payment-status';
import { InvalidPaymentError } from '../../../src/domain/errors/invalid-payment-error';
import { InvalidPaymentStatusTransitionError } from '../../../src/domain/errors/invalid-payment-status-transition-error';

const IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';

describe('Payment', () => {
  it('creates a pending Pix payment in BRL', () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: ' order-123 ',
    });

    expect(payment.id).toBeTruthy();
    expect(payment.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(payment.amountInCents).toBe(3990);
    expect(payment.reference).toBe('order-123');
    expect(payment.currency).toBe('BRL');
    expect(payment.method).toBe('pix');
    expect(payment.status).toBe(PaymentStatus.PENDING);
  });

  it.each([0, -1, 10.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid amount %s',
    (amountInCents) => {
      expect(() =>
        Payment.create({
          idempotencyKey: IDEMPOTENCY_KEY,
          amountInCents,
          reference: 'order-123',
        }),
      ).toThrow(InvalidPaymentError);
    },
  );

  it('rejects an invalid idempotency key', () => {
    expect(() =>
      Payment.create({
        idempotencyKey: 'invalid-key',
        amountInCents: 3990,
        reference: 'order-123',
      }),
    ).toThrow(InvalidPaymentError);
  });

  it('rejects an empty reference', () => {
    expect(() =>
      Payment.create({
        idempotencyKey: IDEMPOTENCY_KEY,
        amountInCents: 3990,
        reference: '   ',
      }),
    ).toThrow(InvalidPaymentError);
  });

  it('marks a pending payment as approved', () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    payment.markAsApproved('payments_123', 'pix-code');

    expect(payment.status).toBe(PaymentStatus.APPROVED);
    expect(payment.providerPaymentId).toBe('payments_123');
    expect(payment.pixCode).toBe('pix-code');
  });

  it('records a payment failure', () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    payment.markAsFailed(
      'gateway_unavailable',
      'Payment gateway is unavailable',
    );

    expect(payment.status).toBe(PaymentStatus.FAILED);
    expect(payment.failureCode).toBe('gateway_unavailable');
    expect(payment.failureMessage).toBe('Payment gateway is unavailable');
  });

  it('prevents transitions from a terminal status', () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    payment.markAsApproved('payments_123');

    expect(() => payment.markAsDeclined('payments_123')).toThrow(
      InvalidPaymentStatusTransitionError,
    );
  });
});
