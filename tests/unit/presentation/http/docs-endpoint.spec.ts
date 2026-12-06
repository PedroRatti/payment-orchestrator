import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../../../../src/presentation/http/controllers/list-payments.controller';
import { openApiDocument } from '../../../../src/presentation/http/docs/openapi';

const TEST_API_KEY = 'test-api-key-with-at-least-32-characters';

describe('API documentation', () => {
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

    app = createApp({
      createPaymentUseCase,
      getPaymentUseCase,
      listPaymentsUseCase,
      apiKey: TEST_API_KEY,
    });
  });

  it('exposes the Swagger UI', async () => {
    const result = await getText(app, '/docs/');

    expect(result.status).toBe(200);
    expect(result.contentType).toContain('text/html');
    expect(result.body).toContain('<div id="swagger-ui"></div>');
    expect(result.body).toContain('Payment Orchestrator API');
  });

  it('documents every public API endpoint', () => {
    expect(Object.keys(openApiDocument.paths)).toEqual([
      '/health',
      '/payments',
      '/payments/{id}',
      '/webhooks/stripe',
    ]);

    expect(openApiDocument.paths['/health'].get).toBeDefined();
    expect(openApiDocument.paths['/payments'].get).toBeDefined();
    expect(openApiDocument.paths['/payments'].post).toBeDefined();
    expect(openApiDocument.paths['/payments/{id}'].get).toBeDefined();
    expect(openApiDocument.paths['/webhooks/stripe'].post).toBeDefined();
  });

  it('documents API key authentication for payment operations', () => {
    expect(openApiDocument.components.securitySchemes.ApiKeyBearer).toEqual({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'API key',
      description:
        'Static API key configured by the server through API_KEY. The key must contain at least 32 characters.',
    });

    const paymentOperations = [
      openApiDocument.paths['/payments'].get,
      openApiDocument.paths['/payments'].post,
      openApiDocument.paths['/payments/{id}'].get,
    ];

    for (const operation of paymentOperations) {
      expect(operation.security).toEqual([
        {
          ApiKeyBearer: [],
        },
      ]);

      expect(operation.responses['401']).toEqual({
        $ref: '#/components/responses/Unauthorized',
      });
    }
  });

  it('keeps health and Stripe webhook operations public', () => {
    expect(openApiDocument.paths['/health'].get).not.toHaveProperty('security');
    expect(openApiDocument.paths['/webhooks/stripe'].post).not.toHaveProperty(
      'security',
    );
  });

  it('documents payment history filters', () => {
    const listPaymentsOperation = openApiDocument.paths['/payments'].get;

    expect(listPaymentsOperation.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'page',
          in: 'query',
        }),
        expect.objectContaining({
          name: 'limit',
          in: 'query',
        }),
        expect.objectContaining({
          name: 'status',
          in: 'query',
        }),
        expect.objectContaining({
          name: 'reference',
          in: 'query',
        }),
        expect.objectContaining({
          name: 'createdFrom',
          in: 'query',
        }),
        expect.objectContaining({
          name: 'createdTo',
          in: 'query',
        }),
      ]),
    );

    expect(listPaymentsOperation.responses['200']).toBeDefined();
    expect(listPaymentsOperation.responses['400']).toBeDefined();
  });

  it('documents payment idempotency', () => {
    const createPaymentOperation = openApiDocument.paths['/payments'].post;

    expect(createPaymentOperation.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Idempotency-Key',
          in: 'header',
          required: true,
        }),
      ]),
    );

    expect(createPaymentOperation.responses['409']).toBeDefined();
  });

  it('documents the signed Stripe webhook', () => {
    const webhookOperation = openApiDocument.paths['/webhooks/stripe'].post;

    expect(webhookOperation.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Stripe-Signature',
          in: 'header',
          required: true,
        }),
      ]),
    );

    expect(webhookOperation.responses['200']).toBeDefined();
    expect(webhookOperation.responses['400']).toBeDefined();
  });
});

interface HttpResult {
  status: number;
  contentType: string | null;
  body: string;
}

async function getText(app: Express, path: string): Promise<HttpResult> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`);

    return {
      status: response.status,
      contentType: response.headers.get('content-type'),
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
