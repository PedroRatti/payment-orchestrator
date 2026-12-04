import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';
import { openApiDocument } from '../../../../src/presentation/http/docs/openapi';

describe('API documentation', () => {
  let app: Express;

  beforeEach(() => {
    const createPaymentUseCase: CreatePaymentExecutor = {
      execute: vi.fn(),
    };

    const getPaymentUseCase: GetPaymentExecutor = {
      execute: vi.fn(),
    };

    app = createApp({
      createPaymentUseCase,
      getPaymentUseCase,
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
    ]);

    expect(openApiDocument.paths['/health'].get).toBeDefined();
    expect(openApiDocument.paths['/payments'].post).toBeDefined();
    expect(openApiDocument.paths['/payments/{id}'].get).toBeDefined();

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
