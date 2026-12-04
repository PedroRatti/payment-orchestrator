import { beforeEach, describe, expect, it, vi } from 'vitest';

import { InvalidPaymentHistoryQueryError } from '../../../../src/application/errors/invalid-payment-history-query-error';
import type { PaymentHistoryRepository } from '../../../../src/application/ports/payment-history-repository';
import {
  type ListPaymentsInput,
  ListPaymentsUseCase,
} from '../../../../src/application/use-cases/list-payments';
import { Payment } from '../../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';

describe('ListPaymentsUseCase', () => {
  let paymentHistoryRepository: PaymentHistoryRepository;
  let sut: ListPaymentsUseCase;

  beforeEach(() => {
    paymentHistoryRepository = {
      findMany: vi.fn(),
    };

    sut = new ListPaymentsUseCase(paymentHistoryRepository);
  });

  it('lists payments using the default pagination', async () => {
    const firstPayment = createPayment({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      idempotencyKey: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
      reference: 'order-123',
      createdAt: new Date('2026-12-03T20:00:00.000Z'),
    });

    const secondPayment = createPayment({
      id: 'cc832b84-49ff-43ab-8729-d742c303ffb5',
      idempotencyKey: '773a6974-d189-4f09-9c0a-3c41971a7677',
      reference: 'order-456',
      createdAt: new Date('2026-12-02T20:00:00.000Z'),
    });

    vi.mocked(paymentHistoryRepository.findMany).mockResolvedValue({
      payments: [firstPayment, secondPayment],
      total: 2,
    });

    const output = await sut.execute();

    expect(paymentHistoryRepository.findMany).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
    });

    expect(output.data).toHaveLength(2);
    expect(output.data[0]?.id).toBe(firstPayment.id);
    expect(output.data[1]?.id).toBe(secondPayment.id);

    expect(output.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });
  });

  it('passes pagination and combined filters to the repository', async () => {
    const createdFrom = new Date('2026-12-01T00:00:00.000Z');
    const createdTo = new Date('2026-12-31T23:59:59.999Z');

    vi.mocked(paymentHistoryRepository.findMany).mockResolvedValue({
      payments: [],
      total: 0,
    });

    const output = await sut.execute({
      page: 2,
      limit: 10,
      status: PaymentStatus.APPROVED,
      reference: ' order-123 ',
      createdFrom,
      createdTo,
    });

    expect(paymentHistoryRepository.findMany).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      status: PaymentStatus.APPROVED,
      reference: 'order-123',
      createdFrom,
      createdTo,
    });

    expect(output).toEqual({
      data: [],
      pagination: {
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      },
    });
  });

  it('calculates the total number of pages', async () => {
    vi.mocked(paymentHistoryRepository.findMany).mockResolvedValue({
      payments: [],
      total: 21,
    });

    const output = await sut.execute({
      page: 1,
      limit: 10,
    });

    expect(output.pagination.totalPages).toBe(3);
  });

  it.each<{
    input: ListPaymentsInput;
    message: string;
  }>([
    {
      input: { page: 0 },
      message: 'Page must be a positive integer',
    },
    {
      input: { page: 1.5 },
      message: 'Page must be a positive integer',
    },
    {
      input: { limit: 0 },
      message: 'Limit must be an integer between 1 and 100',
    },
    {
      input: { limit: 101 },
      message: 'Limit must be an integer between 1 and 100',
    },
    {
      input: { reference: '   ' },
      message: 'Reference cannot be empty',
    },
    {
      input: { createdFrom: new Date('invalid') },
      message: 'createdFrom must be a valid date',
    },
    {
      input: { createdTo: new Date('invalid') },
      message: 'createdTo must be a valid date',
    },
    {
      input: {
        createdFrom: new Date('2026-12-31T00:00:00.000Z'),
        createdTo: new Date('2026-12-01T00:00:00.000Z'),
      },
      message: 'createdFrom cannot be later than createdTo',
    },
  ])(
    'rejects an invalid history query: $message',
    async ({ input, message }) => {
      await expect(sut.execute(input)).rejects.toMatchObject({
        name: 'InvalidPaymentHistoryQueryError',
        message,
      });

      expect(paymentHistoryRepository.findMany).not.toHaveBeenCalled();
    },
  );

  it('creates a specific query error', () => {
    const error = new InvalidPaymentHistoryQueryError('Invalid history query');

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('InvalidPaymentHistoryQueryError');
    expect(error.message).toBe('Invalid history query');
  });
});

interface CreatePaymentFixtureInput {
  id: string;
  idempotencyKey: string;
  reference: string;
  createdAt: Date;
}

function createPayment(input: CreatePaymentFixtureInput): Payment {
  return Payment.restore({
    id: input.id,
    idempotencyKey: input.idempotencyKey,
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.CARD,
    reference: input.reference,
    status: PaymentStatus.APPROVED,
    providerPaymentMethodId: 'pm_card_visa',
    providerPaymentId: `pi_${input.id.replaceAll('-', '')}`,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  });
}
