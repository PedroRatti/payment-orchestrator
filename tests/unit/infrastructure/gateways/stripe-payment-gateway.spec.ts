import Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentGatewayError } from '../../../../src/application/errors/payment-gateway-error';
import type { CreateGatewayPaymentInput } from '../../../../src/application/ports/payment-gateway';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { StripePaymentGateway } from '../../../../src/infrastructure/gateways/stripe/stripe-payment-gateway';

const STRIPE_SECRET_KEY = 'sk_test_example';
const IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';

describe('StripePaymentGateway', () => {
  let createPaymentIntent: ReturnType<typeof vi.fn>;
  let stripeClient: Stripe;
  let gateway: StripePaymentGateway;

  beforeEach(() => {
    createPaymentIntent = vi.fn();

    stripeClient = {
      paymentIntents: {
        create: createPaymentIntent,
      },
    } as unknown as Stripe;

    gateway = new StripePaymentGateway({
      secretKey: STRIPE_SECRET_KEY,
      stripeClient,
    });
  });

  it('creates and confirms an idempotent card PaymentIntent', async () => {
    createPaymentIntent.mockResolvedValue(
      createPaymentIntentResult('succeeded'),
    );

    const result = await gateway.createPayment(createInput());

    expect(createPaymentIntent).toHaveBeenCalledWith(
      {
        amount: 3990,
        currency: 'brl',
        payment_method: 'pm_card_visa',
        allowed_payment_method_types: ['card'],
        confirm: true,
        description: 'order-123',
        metadata: {
          paymentId: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
          reference: 'order-123',
        },
      },
      {
        idempotencyKey: IDEMPOTENCY_KEY,
      },
    );

    expect(result).toEqual({
      providerPaymentId: 'pi_123',
      status: PaymentStatus.APPROVED,
    });
  });

  it.each([
    {
      stripeStatus: 'processing',
      expectedStatus: PaymentStatus.PENDING,
    },
    {
      stripeStatus: 'requires_action',
      expectedStatus: PaymentStatus.PENDING,
    },
    {
      stripeStatus: 'requires_capture',
      expectedStatus: PaymentStatus.PENDING,
    },
    {
      stripeStatus: 'requires_confirmation',
      expectedStatus: PaymentStatus.PENDING,
    },
    {
      stripeStatus: 'requires_payment_method',
      expectedStatus: PaymentStatus.DECLINED,
    },
    {
      stripeStatus: 'canceled',
      expectedStatus: PaymentStatus.FAILED,
    },
  ] as const)(
    'maps $stripeStatus to $expectedStatus',
    async ({ stripeStatus, expectedStatus }) => {
      createPaymentIntent.mockResolvedValue(
        createPaymentIntentResult(stripeStatus),
      );

      await expect(gateway.createPayment(createInput())).resolves.toEqual({
        providerPaymentId: 'pi_123',
        status: expectedStatus,
      });
    },
  );

  it('maps a Stripe card error with a PaymentIntent to declined', async () => {
    createPaymentIntent.mockRejectedValue({
      type: 'StripeCardError',
      statusCode: 402,
      payment_intent: createPaymentIntentResult('requires_payment_method'),
    });

    await expect(gateway.createPayment(createInput())).resolves.toEqual({
      providerPaymentId: 'pi_123',
      status: PaymentStatus.DECLINED,
    });
  });

  it.each([
    {
      stripeError: {
        type: 'StripeAuthenticationError',
        statusCode: 401,
      },
      expectedCode: 'invalid_gateway_credentials',
    },
    {
      stripeError: {
        type: 'StripeInvalidRequestError',
        statusCode: 400,
      },
      expectedCode: 'gateway_request_failed',
    },
    {
      stripeError: {
        type: 'StripeConnectionError',
      },
      expectedCode: 'gateway_unavailable',
    },
    {
      stripeError: {
        type: 'StripeRateLimitError',
        statusCode: 429,
      },
      expectedCode: 'gateway_unavailable',
    },
  ])(
    'maps $stripeError.type to $expectedCode',
    async ({ stripeError, expectedCode }) => {
      createPaymentIntent.mockRejectedValue(stripeError);

      await expect(gateway.createPayment(createInput())).rejects.toMatchObject({
        name: 'PaymentGatewayError',
        code: expectedCode,
      });
    },
  );

  it('rejects an unsupported Stripe status', async () => {
    createPaymentIntent.mockResolvedValue(
      createPaymentIntentResult('future_status'),
    );

    await expect(gateway.createPayment(createInput())).rejects.toMatchObject({
      name: 'PaymentGatewayError',
      code: 'invalid_gateway_response',
    });
  });

  it('requires a Stripe test secret key', () => {
    expect(
      () =>
        new StripePaymentGateway({
          secretKey: '',
        }),
    ).toThrow(PaymentGatewayError);

    expect(
      () =>
        new StripePaymentGateway({
          secretKey: 'sk_live_example',
        }),
    ).toThrow(PaymentGatewayError);
  });
});

function createInput(): CreateGatewayPaymentInput {
  return {
    paymentId: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
    idempotencyKey: IDEMPOTENCY_KEY,
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.CARD,
    reference: 'order-123',
    providerPaymentMethodId: 'pm_card_visa',
  };
}

function createPaymentIntentResult(status: string): Stripe.PaymentIntent {
  return {
    id: 'pi_123',
    object: 'payment_intent',
    status,
  } as Stripe.PaymentIntent;
}
