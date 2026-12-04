import Stripe from 'stripe';
import { describe, expect, it } from 'vitest';

import { InvalidWebhookSignatureError } from '../../../../src/application/errors/invalid-webhook-signature-error';
import { PaymentWebhookEventType } from '../../../../src/application/ports/payment-webhook-verifier';
import { StripeWebhookVerifier } from '../../../../src/infrastructure/gateways/stripe/stripe-webhook-verifier';

const STRIPE_SECRET_KEY = 'sk_test_example';
const WEBHOOK_SECRET = 'whsec_test_secret';
const PROVIDER_PAYMENT_ID = 'pi_123';

describe('StripeWebhookVerifier', () => {
  const verifier = new StripeWebhookVerifier({
    secretKey: STRIPE_SECRET_KEY,
    webhookSecret: WEBHOOK_SECRET,
  });

  it.each([
    ['payment_intent.succeeded', PaymentWebhookEventType.SUCCEEDED],
    ['payment_intent.processing', PaymentWebhookEventType.PROCESSING],
    ['payment_intent.payment_failed', PaymentWebhookEventType.FAILED],
    ['payment_intent.canceled', PaymentWebhookEventType.CANCELED],
  ] as const)('maps %s to %s', (stripeEventType, expectedEventType) => {
    const payload = createPayload(stripeEventType);
    const signature = createSignature(payload);

    const event = verifier.verify(Buffer.from(payload), signature);

    expect(event).toEqual({
      type: expectedEventType,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });
  });

  it('returns null for an unknown signed event', () => {
    const payload = createPayload('customer.created');
    const signature = createSignature(payload);

    const event = verifier.verify(Buffer.from(payload), signature);

    expect(event).toBeNull();
  });

  it('rejects an invalid signature', () => {
    const payload = createPayload('payment_intent.succeeded');

    expect(() =>
      verifier.verify(Buffer.from(payload), 'invalid-signature'),
    ).toThrow(InvalidWebhookSignatureError);
  });

  it('requires a Stripe test secret key', () => {
    expect(
      () =>
        new StripeWebhookVerifier({
          secretKey: 'sk_live_example',
          webhookSecret: WEBHOOK_SECRET,
        }),
    ).toThrow('Stripe test secret key is required');
  });

  it('requires a webhook signing secret', () => {
    expect(
      () =>
        new StripeWebhookVerifier({
          secretKey: STRIPE_SECRET_KEY,
          webhookSecret: '',
        }),
    ).toThrow('Stripe webhook secret is required');
  });
});

function createPayload(eventType: string): string {
  return JSON.stringify({
    id: 'evt_123',
    object: 'event',
    type: eventType,
    data: {
      object: {
        id: PROVIDER_PAYMENT_ID,
        object: 'payment_intent',
      },
    },
  });
}

function createSignature(payload: string): string {
  return Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: WEBHOOK_SECRET,
  });
}
