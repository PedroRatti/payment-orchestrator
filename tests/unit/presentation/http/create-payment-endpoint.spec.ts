import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IdempotencyConflictError } from '../../../../src/application/errors/idempotency-conflict-error';
import { PaymentGatewayError } from '../../../../src/application/errors/payment-gateway-error';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { InvalidPaymentError } from '../../../../src/domain/errors/invalid-payment-error';
import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../../../../src/presentation/http/controllers/list-payments.controller';

const TEST_API_KEY = 'test-api-key-with-at-least-32-characters';
const DEFAULT_IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';
const PAYMENT_METHOD_ID = 'pm_card_visa';

interface HttpResult {
  status: number;
  body: unknown;
}

describe('POST /payments', () => {
  let createPaymentUseCase: CreatePaymentExecutor;
  let getPaymentUseCase: GetPaymentExecutor;
  let listPaymentsUseCase: ListPaymentsExecutor;
  let app: Express;

  beforeEach(() => {
    createPaymentUseCase = {
      execute: vi.fn(),
    };

    getPaymentUseCase = {
      execute: vi.fn(),
    };

    listPaymentsUseCase = {
      execute: vi.fn(),
    };

    app = createApp({
      apiKey: TEST_API_KEY,
      createPaymentUseCase,
      getPaymentUseCase,
      listPaymentsUseCase,
    });
  });

  it('creates a card payment', async () => {
    const createdAt = new Date('2026-12-03T20:00:00.000Z');
    const updatedAt = new Date('2026-12-03T20:00:01.000Z');

    vi.mocked(createPaymentUseCase.execute).mockResolvedValue({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      amountInCents: 3990,
      currency: 'BRL',
      method: PaymentMethod.CARD,
      reference: 'order-123',
      status: PaymentStatus.APPROVED,
      providerPaymentId: 'pi_123',
      createdAt,
      updatedAt,
    });

    const result = await postJson(app, '/payments', validBody());

    expect(result.status).toBe(201);

    expect(createPaymentUseCase.execute).toHaveBeenCalledWith({
      idempotencyKey: DEFAULT_IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
      providerPaymentMethodId: PAYMENT_METHOD_ID,
    });

    expect(result.body).toEqual({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      amountInCents: 3990,
      currency: 'BRL',
      method: 'card',
      reference: 'order-123',
      status: 'approved',
      providerPaymentId: 'pi_123',
      createdAt: '2026-12-03T20:00:00.000Z',
      updatedAt: '2026-12-03T20:00:01.000Z',
    });
  });

  it('requires an idempotency key', async () => {
    const result = await postJson(app, '/payments', validBody(), null);

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_idempotency_key',
      message: 'Idempotency-Key must be a valid UUID',
    });

    expect(createPaymentUseCase.execute).not.toHaveBeenCalled();
  });

  it('rejects an invalid idempotency key', async () => {
    const result = await postJson(app, '/payments', validBody(), 'invalid-key');

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_idempotency_key',
      message: 'Idempotency-Key must be a valid UUID',
    });

    expect(createPaymentUseCase.execute).not.toHaveBeenCalled();
  });

  it('rejects a request with an invalid body', async () => {
    const result = await postJson(app, '/payments', {
      reference: 'order-123',
    });

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_request',
      message:
        'amountInCents must be a number, reference must be a string and paymentMethodId must be a string',
    });

    expect(createPaymentUseCase.execute).not.toHaveBeenCalled();
  });

  it('rejects an invalid Stripe PaymentMethod id', async () => {
    const result = await postJson(app, '/payments', {
      ...validBody(),
      paymentMethodId: 'invalid-payment-method',
    });

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_payment_method_id',
      message: 'paymentMethodId must be a valid Stripe PaymentMethod id',
    });

    expect(createPaymentUseCase.execute).not.toHaveBeenCalled();
  });

  it('maps an invalid payment to HTTP 400', async () => {
    vi.mocked(createPaymentUseCase.execute).mockRejectedValue(
      new InvalidPaymentError('Payment amount must be a positive integer'),
    );

    const result = await postJson(app, '/payments', {
      ...validBody(),
      amountInCents: 0,
    });

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_payment',
      message: 'Payment amount must be a positive integer',
    });
  });

  it('maps an idempotency conflict to HTTP 409', async () => {
    vi.mocked(createPaymentUseCase.execute).mockRejectedValue(
      new IdempotencyConflictError(DEFAULT_IDEMPOTENCY_KEY),
    );

    const result = await postJson(app, '/payments', {
      ...validBody(),
      amountInCents: 4990,
    });

    expect(result.status).toBe(409);
    expect(result.body).toEqual({
      error: 'idempotency_conflict',
      message: 'Idempotency key was already used with different payment data',
    });
  });

  it('maps a Stripe gateway error to HTTP 502', async () => {
    vi.mocked(createPaymentUseCase.execute).mockRejectedValue(
      new PaymentGatewayError(
        'gateway_unavailable',
        'Unable to reach Stripe gateway',
      ),
    );

    const result = await postJson(app, '/payments', validBody());

    expect(result.status).toBe(502);
    expect(result.body).toEqual({
      error: 'gateway_unavailable',
      message: 'Unable to reach Stripe gateway',
    });
  });
});

function validBody() {
  return {
    amountInCents: 3990,
    reference: 'order-123',
    paymentMethodId: PAYMENT_METHOD_ID,
  };
}

async function postJson(
  app: Express,
  path: string,
  body: unknown,
  idempotencyKey: string | null = DEFAULT_IDEMPOTENCY_KEY,
): Promise<HttpResult> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TEST_API_KEY}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey !== null
          ? {
              'Idempotency-Key': idempotencyKey,
            }
          : {}),
      },
      body: JSON.stringify(body),
    });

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
