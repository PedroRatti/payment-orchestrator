import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PaymentHistoryRepository } from '../../../../src/application/ports/payment-history-repository';
import { ListPaymentsUseCase } from '../../../../src/application/use-cases/list-payments';
import { Payment } from '../../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';

const TEST_API_KEY = 'test-api-key-with-at-least-32-characters';

interface HttpResult {
  status: number;
  body: unknown;
}

describe('GET /payments', () => {
  let paymentHistoryRepository: PaymentHistoryRepository;
  let app: Express;

  beforeEach(() => {
    const createPaymentUseCase: CreatePaymentExecutor = {
      execute: vi.fn(),
    };

    const getPaymentUseCase: GetPaymentExecutor = {
      execute: vi.fn(),
    };

    paymentHistoryRepository = {
      findMany: vi.fn(),
    };

    const listPaymentsUseCase = new ListPaymentsUseCase(
      paymentHistoryRepository,
    );

    app = createApp({
      apiKey: TEST_API_KEY,
      createPaymentUseCase,
      getPaymentUseCase,
      listPaymentsUseCase,
    });
  });

  it('lists payments using default pagination', async () => {
    const payment = createPaymentFixture();

    vi.mocked(paymentHistoryRepository.findMany).mockResolvedValue({
      payments: [payment],
      total: 1,
    });

    const result = await getJson(app, '/payments');

    expect(result.status).toBe(200);
    expect(paymentHistoryRepository.findMany).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
    });

    expect(result.body).toEqual({
      data: [
        {
          id: payment.id,
          amountInCents: 3990,
          currency: 'BRL',
          method: 'card',
          reference: 'order-123',
          status: 'approved',
          providerPaymentId: 'pi_123',
          createdAt: '2026-12-03T20:00:00.000Z',
          updatedAt: '2026-12-03T20:00:01.000Z',
        },
      ],
      pagination: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      },
    });
  });

  it('parses and forwards combined filters', async () => {
    vi.mocked(paymentHistoryRepository.findMany).mockResolvedValue({
      payments: [],
      total: 0,
    });

    const result = await getJson(
      app,
      '/payments?page=2&limit=10&status=approved&reference=order-123&createdFrom=2026-12-01T00%3A00%3A00.000Z&createdTo=2026-12-31T23%3A59%3A59.999Z',
    );

    expect(result.status).toBe(200);

    expect(paymentHistoryRepository.findMany).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      status: PaymentStatus.APPROVED,
      reference: 'order-123',
      createdFrom: new Date('2026-12-01T00:00:00.000Z'),
      createdTo: new Date('2026-12-31T23:59:59.999Z'),
    });

    expect(result.body).toEqual({
      data: [],
      pagination: {
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      },
    });
  });

  it.each([
    {
      query: 'page=0',
      message: 'Page must be a positive integer',
    },
    {
      query: 'limit=101',
      message: 'Limit must be an integer between 1 and 100',
    },
    {
      query: 'status=unknown',
      message: 'Status must be one of: pending, approved, declined, failed',
    },
    {
      query: 'status=pending&status=approved',
      message: 'status must be provided only once',
    },
    {
      query: 'createdFrom=invalid',
      message: 'createdFrom must be a valid date',
    },
    {
      query:
        'createdFrom=2026-12-31T00%3A00%3A00.000Z&createdTo=2026-12-01T00%3A00%3A00.000Z',
      message: 'createdFrom cannot be later than createdTo',
    },
  ])(
    'returns HTTP 400 for an invalid query: $query',
    async ({ query, message }) => {
      const result = await getJson(app, `/payments?${query}`);

      expect(result.status).toBe(400);
      expect(result.body).toEqual({
        error: 'invalid_payment_history_query',
        message,
      });

      expect(paymentHistoryRepository.findMany).not.toHaveBeenCalled();
    },
  );
});

function createPaymentFixture(): Payment {
  return Payment.restore({
    id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
    idempotencyKey: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.CARD,
    reference: 'order-123',
    status: PaymentStatus.APPROVED,
    providerPaymentMethodId: 'pm_card_visa',
    providerPaymentId: 'pi_123',
    createdAt: new Date('2026-12-03T20:00:00.000Z'),
    updatedAt: new Date('2026-12-03T20:00:01.000Z'),
  });
}

async function getJson(app: Express, path: string): Promise<HttpResult> {
  const server = await startServer(app);

  try {
    const address = server.address();

    if (address === null || typeof address === 'string') {
      throw new Error('Unable to determine HTTP server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      headers: {
        Authorization: `Bearer ${TEST_API_KEY}`,
      },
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
