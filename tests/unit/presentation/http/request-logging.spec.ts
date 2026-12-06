import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PaymentWebhookVerifier } from '../../../../src/application/ports/payment-webhook-verifier';
import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../../../../src/presentation/http/controllers/list-payments.controller';
import type { ProcessPaymentWebhookExecutor } from '../../../../src/presentation/http/controllers/stripe-webhook.controller';
import type { HttpLogger } from '../../../../src/presentation/http/middlewares/request-logger';

const REQUEST_ID = '74dd5f87-b96c-4e4b-8793-b8d67947f044';
const TEST_API_KEY = 'test-api-key-with-at-least-32-characters';

interface HttpResult {
  status: number;
  headers: Headers;
  body: unknown;
}

describe('HTTP request logging', () => {
  let createPaymentUseCase: CreatePaymentExecutor;
  let getPaymentUseCase: GetPaymentExecutor;
  let listPaymentsUseCase: ListPaymentsExecutor;
  let paymentWebhookVerifier: PaymentWebhookVerifier;
  let processPaymentWebhookUseCase: ProcessPaymentWebhookExecutor;
  let rootLogger: HttpLogger;
  let requestLogger: HttpLogger;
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

    paymentWebhookVerifier = {
      verify: vi.fn().mockReturnValue(null),
    };

    processPaymentWebhookUseCase = {
      execute: vi.fn(),
    };

    requestLogger = {
      child: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
    };

    rootLogger = {
      child: vi.fn().mockReturnValue(requestLogger),
      info: vi.fn(),
      error: vi.fn(),
    };

    app = createApp({
      createPaymentUseCase,
      getPaymentUseCase,
      listPaymentsUseCase,
      paymentWebhookVerifier,
      processPaymentWebhookUseCase,
      apiKey: TEST_API_KEY,
      logger: rootLogger,
    });
  });

  it('reuses a valid request id and logs the completed request', async () => {
    const result = await getJson(app, '/health', {
      'X-Request-Id': REQUEST_ID,
    });

    expect(result.status).toBe(200);
    expect(result.headers.get('x-request-id')).toBe(REQUEST_ID);
    expect(rootLogger.child).toHaveBeenCalledWith({
      requestId: REQUEST_ID,
    });

    expect(requestLogger.info).toHaveBeenCalledWith(
      {
        http: {
          request: {
            method: 'GET',
            path: '/health',
          },
          response: {
            statusCode: 200,
          },
        },
        responseTimeMs: expect.any(Number),
      },
      'HTTP request completed',
    );
  });

  it('generates a UUID when the request id is absent or invalid', async () => {
    const result = await getJson(app, '/health', {
      'X-Request-Id': 'invalid-request-id',
    });

    const generatedRequestId = result.headers.get('x-request-id');

    expect(result.status).toBe(200);
    expect(generatedRequestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );

    expect(rootLogger.child).toHaveBeenCalledWith({
      requestId: generatedRequestId,
    });
  });

  it('does not include sensitive headers in the request log', async () => {
    await getJson(app, '/health?token=should-not-be-logged', {
      Authorization: `Bearer ${TEST_API_KEY}`,
      Cookie: 'session=secret-session',
      'Idempotency-Key': 'secret-idempotency-key',
      'Stripe-Signature': 'secret-stripe-signature',
    });

    const serializedCalls = JSON.stringify(
      vi.mocked(requestLogger.info).mock.calls,
    );

    expect(serializedCalls).not.toContain(TEST_API_KEY);
    expect(serializedCalls).not.toContain('secret-session');
    expect(serializedCalls).not.toContain('secret-idempotency-key');
    expect(serializedCalls).not.toContain('secret-stripe-signature');
    expect(serializedCalls).not.toContain('should-not-be-logged');

    expect(requestLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        http: {
          request: {
            method: 'GET',
            path: '/health',
          },
          response: {
            statusCode: 200,
          },
        },
      }),
      'HTTP request completed',
    );
  });

  it('does not include the webhook body or signature in logs', async () => {
    const payload = JSON.stringify({
      id: 'evt_sensitive',
      object: 'event',
      type: 'payment_intent.succeeded',
      sensitiveValue: 'secret-webhook-body',
      data: {
        object: {
          id: 'pi_sensitive',
          object: 'payment_intent',
        },
      },
    });

    const result = await postWebhook(app, payload, 'secret-stripe-signature');

    expect(result.status).toBe(200);

    const serializedInfoCalls = JSON.stringify(
      vi.mocked(requestLogger.info).mock.calls,
    );
    const serializedErrorCalls = JSON.stringify(
      vi.mocked(requestLogger.error).mock.calls,
    );

    expect(serializedInfoCalls).not.toContain('secret-webhook-body');
    expect(serializedInfoCalls).not.toContain('secret-stripe-signature');
    expect(serializedInfoCalls).not.toContain('evt_sensitive');
    expect(serializedInfoCalls).not.toContain('pi_sensitive');

    expect(serializedErrorCalls).not.toContain('secret-webhook-body');
    expect(serializedErrorCalls).not.toContain('secret-stripe-signature');

    expect(paymentWebhookVerifier.verify).toHaveBeenCalledWith(
      Buffer.from(payload),
      'secret-stripe-signature',
    );
  });

  it('logs an unexpected error with the request logger', async () => {
    const unexpectedError = new Error('Database unavailable');

    vi.mocked(getPaymentUseCase.execute).mockRejectedValue(unexpectedError);

    const result = await getJson(
      app,
      '/payments/74dd5f87-b96c-4e4b-8793-b8d67947f044',
      {
        Authorization: `Bearer ${TEST_API_KEY}`,
        'X-Request-Id': REQUEST_ID,
      },
    );

    expect(result.status).toBe(500);
    expect(result.body).toEqual({
      error: 'internal_server_error',
      message: 'An unexpected error occurred',
    });

    expect(requestLogger.error).toHaveBeenCalledWith(
      {
        err: unexpectedError,
      },
      'Unexpected request error',
    );
  });
});

async function getJson(
  app: Express,
  path: string,
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      headers,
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

async function postWebhook(
  app: Express,
  payload: string,
  signature: string,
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
          'Stripe-Signature': signature,
        },
        body: payload,
      },
    );

    return {
      status: response.status,
      headers: response.headers,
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
