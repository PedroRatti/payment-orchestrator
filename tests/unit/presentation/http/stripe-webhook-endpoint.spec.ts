import type { Server } from 'node:http';

import type { Express } from 'express';
import Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../../../../src/presentation/http/controllers/list-payments.controller';
import type { ProcessPaymentWebhookExecutor } from '../../../../src/presentation/http/controllers/stripe-webhook.controller';
import { PaymentWebhookEventType } from '../../../../src/application/ports/payment-webhook-verifier';
import { StripeWebhookVerifier } from '../../../../src/infrastructure/gateways/stripe/stripe-webhook-verifier';
import { createApp } from '../../../../src/main/app';

const STRIPE_SECRET_KEY = 'sk_test_example';
const WEBHOOK_SECRET = 'whsec_test_secret';
const PROVIDER_PAYMENT_ID = 'pi_123';
const TEST_API_KEY = 'test-api-key-with-at-least-32-characters';

interface HttpResult {
  status: number;
  body: unknown;
}

describe('POST /webhooks/stripe', () => {
  let processPaymentWebhookUseCase: ProcessPaymentWebhookExecutor;
  let app: Express;

  beforeEach(() => {
    const createPaymentUseCase: CreatePaymentExecutor = {
      execute: vi.fn(),
    };

    const getPaymentUseCase: GetPaymentExecutor = {
      execute: vi.fn(),
    };

    const listPaymentsUseCase: ListPaymentsExecutor = {
      execute: vi.fn(),
    };

    processPaymentWebhookUseCase = {
      execute: vi.fn(),
    };

    const paymentWebhookVerifier = new StripeWebhookVerifier({
      secretKey: STRIPE_SECRET_KEY,
      webhookSecret: WEBHOOK_SECRET,
    });

    app = createApp({
      createPaymentUseCase,
      getPaymentUseCase,
      listPaymentsUseCase,
      paymentWebhookVerifier,
      processPaymentWebhookUseCase,
      apiKey: TEST_API_KEY,
    });
  });

  it('validates the signature using the original raw body', async () => {
    const payload = createPayload('payment_intent.succeeded');
    const signature = createSignature(payload);

    const result = await postWebhook(app, payload, signature);

    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      received: true,
    });

    expect(processPaymentWebhookUseCase.execute).toHaveBeenCalledWith({
      type: PaymentWebhookEventType.SUCCEEDED,
      providerPaymentId: PROVIDER_PAYMENT_ID,
    });
  });

  it('rejects an invalid signature', async () => {
    const payload = createPayload('payment_intent.succeeded');

    const result = await postWebhook(app, payload, 'invalid-signature');

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_webhook_signature',
      message: 'Stripe webhook signature is invalid',
    });

    expect(processPaymentWebhookUseCase.execute).not.toHaveBeenCalled();
  });

  it('rejects a request without a signature', async () => {
    const payload = createPayload('payment_intent.succeeded');

    const result = await postWebhook(app, payload, null);

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_webhook_signature',
      message: 'Stripe webhook signature is invalid',
    });

    expect(processPaymentWebhookUseCase.execute).not.toHaveBeenCalled();
  });

  it('accepts an unknown signed event without processing it', async () => {
    const payload = createPayload('customer.created');
    const signature = createSignature(payload);

    const result = await postWebhook(app, payload, signature);

    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      received: true,
    });

    expect(processPaymentWebhookUseCase.execute).not.toHaveBeenCalled();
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

async function postWebhook(
  app: Express,
  payload: string,
  signature: string | null,
): Promise<HttpResult> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(
      `http://127.0.0.1:${address.port}/webhooks/stripe`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(signature !== null ? { 'Stripe-Signature': signature } : {}),
        },
        body: payload,
      },
    );

    return {
      status: response.status,
      body: await response.json(),
    };
  } finally {
    await closeServer(server);
  }
}

async function startServer(app: Express): Promise<Server> {
  return await new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1');

    server.once('listening', () => {
      resolve(server);
    });

    server.once('error', reject);
  });
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error !== undefined) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}
