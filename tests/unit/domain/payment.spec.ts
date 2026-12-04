import { describe, expect, it } from 'vitest';

import { Payment } from '../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../src/domain/enums/payment-status';
import { InvalidPaymentError } from '../../../src/domain/errors/invalid-payment-error';
import { InvalidPaymentStatusTransitionError } from '../../../src/domain/errors/invalid-payment-status-transition-error';

const IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';
const PAYMENT_METHOD_ID = 'pm_card_visa';
const MAX_REFERENCE_LENGTH = 255;
const MAX_PAYMENT_METHOD_ID_LENGTH = 255;

describe('Payment', () => {
  it('creates a pending card payment in BRL', () => {
    const payment = createPayment();

    expect(payment.id).toBeTruthy();
    expect(payment.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(payment.amountInCents).toBe(3990);
    expect(payment.reference).toBe('order-123');
    expect(payment.currency).toBe('BRL');
    expect(payment.method).toBe(PaymentMethod.CARD);
    expect(payment.status).toBe(PaymentStatus.PENDING);
    expect(payment.providerPaymentMethodId).toBe(PAYMENT_METHOD_ID);
  });

  it.each([0, -1, 10.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid amount %s',
    (amountInCents) => {
      expect(() =>
        Payment.create({
          idempotencyKey: IDEMPOTENCY_KEY,
          amountInCents,
          reference: 'order-123',
          providerPaymentMethodId: PAYMENT_METHOD_ID,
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
        providerPaymentMethodId: PAYMENT_METHOD_ID,
      }),
    ).toThrow(InvalidPaymentError);
  });

  it('rejects an empty reference', () => {
    expect(() =>
      Payment.create({
        idempotencyKey: IDEMPOTENCY_KEY,
        amountInCents: 3990,
        reference: '   ',
        providerPaymentMethodId: PAYMENT_METHOD_ID,
      }),
    ).toThrow(InvalidPaymentError);
  });

  it('accepts a reference at the maximum length', () => {
    const reference = 'a'.repeat(MAX_REFERENCE_LENGTH);

    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference,
      providerPaymentMethodId: PAYMENT_METHOD_ID,
    });

    expect(payment.reference).toBe(reference);
  });

  it('rejects a reference above the maximum length', () => {
    const reference = 'a'.repeat(MAX_REFERENCE_LENGTH + 1);

    expect(() =>
      Payment.create({
        idempotencyKey: IDEMPOTENCY_KEY,
        amountInCents: 3990,
        reference,
        providerPaymentMethodId: PAYMENT_METHOD_ID,
      }),
    ).toThrow(
      `Payment reference cannot exceed ${MAX_REFERENCE_LENGTH} characters`,
    );
  });

  it('rejects an invalid Stripe PaymentMethod id', () => {
    expect(() =>
      Payment.create({
        idempotencyKey: IDEMPOTENCY_KEY,
        amountInCents: 3990,
        reference: 'order-123',
        providerPaymentMethodId: 'invalid-payment-method',
      }),
    ).toThrow(InvalidPaymentError);
  });

  it('accepts a PaymentMethod id at the maximum length', () => {
    const providerPaymentMethodId = `pm_${'a'.repeat(
      MAX_PAYMENT_METHOD_ID_LENGTH - 3,
    )}`;

    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
      providerPaymentMethodId,
    });

    expect(payment.providerPaymentMethodId).toBe(providerPaymentMethodId);
  });

  it('rejects a PaymentMethod id above the maximum length', () => {
    const providerPaymentMethodId = `pm_${'a'.repeat(
      MAX_PAYMENT_METHOD_ID_LENGTH - 2,
    )}`;

    expect(() =>
      Payment.create({
        idempotencyKey: IDEMPOTENCY_KEY,
        amountInCents: 3990,
        reference: 'order-123',
        providerPaymentMethodId,
      }),
    ).toThrow(
      'Provider payment method id must be a valid Stripe PaymentMethod id',
    );
  });

  it('attaches provider details to a pending payment', () => {
    const payment = createPayment();

    payment.attachProviderDetails('pi_123');

    expect(payment.status).toBe(PaymentStatus.PENDING);
    expect(payment.providerPaymentId).toBe('pi_123');
  });

  it('rejects an empty provider payment id', () => {
    const payment = createPayment();

    expect(() => payment.attachProviderDetails('   ')).toThrow(
      'Provider payment id cannot be empty',
    );
  });

  it('marks a pending payment as approved', () => {
    const payment = createPayment();

    payment.markAsApproved('pi_123');

    expect(payment.status).toBe(PaymentStatus.APPROVED);
    expect(payment.providerPaymentId).toBe('pi_123');
  });

  it('marks a pending payment as declined', () => {
    const payment = createPayment();

    payment.markAsDeclined('pi_123');

    expect(payment.status).toBe(PaymentStatus.DECLINED);
    expect(payment.providerPaymentId).toBe('pi_123');
  });

  it('records a payment failure', () => {
    const payment = createPayment();

    payment.markAsFailed(
      'gateway_unavailable',
      'Payment gateway is unavailable',
    );

    expect(payment.status).toBe(PaymentStatus.FAILED);
    expect(payment.failureCode).toBe('gateway_unavailable');
    expect(payment.failureMessage).toBe('Payment gateway is unavailable');
  });

  it('rejects an empty failure code', () => {
    const payment = createPayment();

    expect(() =>
      payment.markAsFailed('   ', 'Payment gateway is unavailable'),
    ).toThrow('Failure code cannot be empty');

    expect(payment.status).toBe(PaymentStatus.PENDING);
  });

  it('prevents transitions from a terminal status', () => {
    const payment = createPayment();

    payment.markAsApproved('pi_123');

    expect(() => payment.markAsDeclined('pi_123')).toThrow(
      InvalidPaymentStatusTransitionError,
    );
  });
});

function createPayment(): Payment {
  return Payment.create({
    idempotencyKey: IDEMPOTENCY_KEY,
    amountInCents: 3990,
    reference: ' order-123 ',
    providerPaymentMethodId: PAYMENT_METHOD_ID,
  });
}
