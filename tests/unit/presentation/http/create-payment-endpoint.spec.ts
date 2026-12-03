import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentGatewayError } from '../../../../src/application/errors/payment-gateway-error';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import { InvalidPaymentError } from '../../../../src/domain/errors/invalid-payment-error';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { createApp } from '../../../../src/main/app';

interface HttpResult {
  status: number;
  body: unknown;
}

describe('POST /payments', () => {
  let createPaymentUseCase: CreatePaymentExecutor;
  let getPaymentUseCase: GetPaymentExecutor;
  let app: Express;

  beforeEach(() => {
    createPaymentUseCase = {
      execute: vi.fn(),
    };

    getPaymentUseCase = {
      execute: vi.fn(),
    };

    app = createApp({
      createPaymentUseCase,
      getPaymentUseCase,
    });
  });

  it('creates a payment', async () => {
    const createdAt = new Date('2026-12-03T20:00:00.000Z');
    const updatedAt = new Date('2026-12-03T20:00:01.000Z');

    vi.mocked(createPaymentUseCase.execute).mockResolvedValue({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      amountInCents: 3990,
      currency: 'BRL',
      method: PaymentMethod.PIX,
      reference: 'order-123',
      status: PaymentStatus.PENDING,
      providerPaymentId: 'payments_123',
      pixCode: 'pix-code-123',
      createdAt,
      updatedAt,
    });

    const result = await postJson(app, '/payments', {
      amountInCents: 3990,
      reference: 'order-123',
    });

    expect(result.status).toBe(201);

    expect(createPaymentUseCase.execute).toHaveBeenCalledWith({
      amountInCents: 3990,
      reference: 'order-123',
    });

    expect(result.body).toEqual({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      amountInCents: 3990,
      currency: 'BRL',
      method: 'pix',
      reference: 'order-123',
      status: 'pending',
      providerPaymentId: 'payments_123',
      pixCode: 'pix-code-123',
      createdAt: '2026-12-03T20:00:00.000Z',
      updatedAt: '2026-12-03T20:00:01.000Z',
    });
  });

  it('rejects a request with an invalid body', async () => {
    const result = await postJson(app, '/payments', {
      reference: 'order-123',
    });

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_request',
      message: 'amountInCents must be a number and reference must be a string',
    });

    expect(createPaymentUseCase.execute).not.toHaveBeenCalled();
  });

  it('maps an invalid payment to HTTP 400', async () => {
    vi.mocked(createPaymentUseCase.execute).mockRejectedValue(
      new InvalidPaymentError('Payment amount must be a positive integer'),
    );

    const result = await postJson(app, '/payments', {
      amountInCents: 0,
      reference: 'order-123',
    });

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_payment',
      message: 'Payment amount must be a positive integer',
    });
  });

  it('maps a gateway error to HTTP 502', async () => {
    vi.mocked(createPaymentUseCase.execute).mockRejectedValue(
      new PaymentGatewayError(
        'gateway_unavailable',
        'Unable to reach Juntos Se Faz gateway',
      ),
    );

    const result = await postJson(app, '/payments', {
      amountInCents: 3990,
      reference: 'order-123',
    });

    expect(result.status).toBe(502);
    expect(result.body).toEqual({
      error: 'gateway_unavailable',
      message: 'Unable to reach Juntos Se Faz gateway',
    });
  });
});

async function postJson(
  app: Express,
  path: string,
  body: unknown,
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
        'Content-Type': 'application/json',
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
