import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../../../../src/presentation/http/controllers/list-payments.controller';
import type { ProcessPaymentWebhookExecutor } from '../../../../src/presentation/http/controllers/stripe-webhook.controller';
import type { PaymentWebhookVerifier } from '../../../../src/application/ports/payment-webhook-verifier';

const TEST_API_KEY = 'test-api-key-with-at-least-32-characters';

interface HttpResult {
  status: number;
  headers: Headers;
  body: unknown;
}

describe('API key authentication', () => {
  let createPaymentUseCase: CreatePaymentExecutor;
  let getPaymentUseCase: GetPaymentExecutor;
  let listPaymentsUseCase: ListPaymentsExecutor;
  let paymentWebhookVerifier: PaymentWebhookVerifier;
  let processPaymentWebhookUseCase: ProcessPaymentWebhookExecutor;
  let app: Express;

  beforeEach(() => {
    createPaymentUseCase = {
      execute: vi.fn(),
    };

    getPaymentUseCase = {
      execute: vi.fn(),
    };

    listPaymentsUseCase = {
      execute: vi.fn().mockResolvedValue({
        data: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      }),
    };

    paymentWebhookVerifier = {
      verify: vi.fn(),
    };

    processPaymentWebhookUseCase = {
      execute: vi.fn(),
    };

    app = createApp({
      apiKey: TEST_API_KEY,
      createPaymentUseCase,
      getPaymentUseCase,
      listPaymentsUseCase,
      paymentWebhookVerifier,
      processPaymentWebhookUseCase,
    });
  });

  it.each([
    {
      name: 'missing authorization',
      authorization: null,
    },
    {
      name: 'invalid API key',
      authorization: 'Bearer invalid-api-key',
    },
    {
      name: 'unsupported authentication scheme',
      authorization: `Basic ${TEST_API_KEY}`,
    },
    {
      name: 'missing bearer token',
      authorization: 'Bearer',
    },
  ])('rejects $name with the same response', async ({ authorization }) => {
    const result = await requestJson(app, 'GET', '/payments', authorization);

    expect(result.status).toBe(401);
    expect(result.body).toEqual({
      error: 'unauthorized',
      message: 'Authentication required',
    });
    expect(result.headers.get('www-authenticate')).toBe(
      'Bearer realm="payment-orchestrator"',
    );

    expect(listPaymentsUseCase.execute).not.toHaveBeenCalled();

    expect(JSON.stringify(result.body)).not.toContain(TEST_API_KEY);
    expect(JSON.stringify(result.body)).not.toContain(authorization);
  });

  it('allows a valid API key to access payment history', async () => {
    const result = await requestJson(
      app,
      'GET',
      '/payments',
      `Bearer ${TEST_API_KEY}`,
    );

    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      data: [],
      pagination: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      },
    });

    expect(listPaymentsUseCase.execute).toHaveBeenCalledWith({});
  });

  it('keeps the health endpoint public', async () => {
    const result = await requestJson(app, 'GET', '/health', null);

    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      status: 'ok',
    });
  });

  it('keeps the documentation endpoint public', async () => {
    const result = await requestText(app, '/docs/');

    expect(result.status).toBe(200);
    expect(result.body).toContain('<div id="swagger-ui"></div>');
  });

  it('keeps the Stripe webhook outside API key authentication', async () => {
    const result = await requestJson(
      app,
      'POST',
      '/webhooks/stripe',
      null,
      '{}',
    );

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'invalid_webhook_signature',
      message: 'Stripe webhook signature is invalid',
    });
  });
});

async function requestJson(
  app: Express,
  method: 'GET' | 'POST',
  path: string,
  authorization: string | null,
  body?: string,
): Promise<HttpResult> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method,
      headers: {
        ...(authorization !== null ? { Authorization: authorization } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body } : {}),
    });

    return {
      status: response.status,
      headers: response.headers,
      body: await response.json(),
    };
  } finally {
    await closeServer(server);
  }
}

async function requestText(
  app: Express,
  path: string,
): Promise<{
  status: number;
  body: string;
}> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`);

    return {
      status: response.status,
      body: await response.text(),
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
