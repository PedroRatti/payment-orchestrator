import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { IdempotencyKeyAlreadyExistsError } from '../../../src/application/errors/idempotency-key-already-exists-error';
import type { PaymentGateway } from '../../../src/application/ports/payment-gateway';
import type { PaymentRepository } from '../../../src/application/ports/payment-repository';
import { CreatePaymentUseCase } from '../../../src/application/use-cases/create-payment';
import { Payment } from '../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../src/domain/enums/payment-status';
import { prisma } from '../../../src/infrastructure/database/prisma/prisma-client';
import { PrismaPaymentRepository } from '../../../src/infrastructure/database/repositories/prisma-payment-repository';

const IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';
const PAYMENT_METHOD_ID = 'pm_card_visa';

describe('PrismaPaymentRepository', () => {
  const repository = new PrismaPaymentRepository(prisma);

  beforeEach(async () => {
    await prisma.payment.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates and finds a payment by id', async () => {
    const payment = createPayment();

    await repository.create(payment);

    const persistedPayment = await repository.findById(payment.id);

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.id).toBe(payment.id);
    expect(persistedPayment?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(persistedPayment?.amountInCents).toBe(3990);
    expect(persistedPayment?.currency).toBe('BRL');
    expect(persistedPayment?.method).toBe(PaymentMethod.CARD);
    expect(persistedPayment?.reference).toBe('order-123');
    expect(persistedPayment?.status).toBe(PaymentStatus.PENDING);
    expect(persistedPayment?.providerPaymentMethodId).toBe(PAYMENT_METHOD_ID);
  });

  it('finds a payment by idempotency key', async () => {
    const payment = createPayment();

    await repository.create(payment);

    const persistedPayment =
      await repository.findByIdempotencyKey(IDEMPOTENCY_KEY);

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.id).toBe(payment.id);
    expect(persistedPayment?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
  });

  it('finds a payment by provider payment id', async () => {
    const payment = createPayment();

    payment.attachProviderDetails('pi_123');

    await repository.create(payment);

    const persistedPayment = await repository.findByProviderPaymentId('pi_123');

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.id).toBe(payment.id);
    expect(persistedPayment?.providerPaymentId).toBe('pi_123');
  });

  it('returns null for an unknown provider payment id', async () => {
    const persistedPayment =
      await repository.findByProviderPaymentId('pi_unknown');

    expect(persistedPayment).toBeNull();
  });

  it('rejects duplicate idempotency keys', async () => {
    const firstPayment = createPayment();
    const duplicatePayment = createPayment();

    await repository.create(firstPayment);

    await expect(repository.create(duplicatePayment)).rejects.toBeInstanceOf(
      IdempotencyKeyAlreadyExistsError,
    );
  });

  it('does not translate a P2002 violation unrelated to idempotency', async () => {
    const firstPayment = createPaymentFixture({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      idempotencyKey: IDEMPOTENCY_KEY,
      reference: 'order-123',
      status: PaymentStatus.PENDING,
      createdAt: new Date(),
    });
    const duplicateIdPayment = createPaymentFixture({
      id: firstPayment.id,
      idempotencyKey: '773a6974-d189-4f09-9c0a-3c41971a7677',
      reference: 'order-456',
      status: PaymentStatus.PENDING,
      createdAt: new Date(),
    });

    await repository.create(firstPayment);

    const error = await repository
      .create(duplicateIdPayment)
      .catch((caughtError: unknown) => caughtError);

    expect(error).toMatchObject({ code: 'P2002' });
    expect(error).not.toBeInstanceOf(IdempotencyKeyAlreadyExistsError);
  });

  it('coordinates concurrent equal requests with one row and one gateway call', async () => {
    const synchronizedRepository = synchronizeInitialLookups(repository);
    const paymentGateway = createPaymentGateway();
    const useCase = new CreatePaymentUseCase(
      synchronizedRepository,
      paymentGateway,
    );

    const [firstResult, secondResult] = await Promise.all([
      useCase.execute(createPaymentInput()),
      useCase.execute(createPaymentInput()),
    ]);

    expect(firstResult.id).toBe(secondResult.id);
    expect(await prisma.payment.count()).toBe(1);
    expect(paymentGateway.createPayment).toHaveBeenCalledOnce();
  });

  it('rejects one of two concurrent requests with different data', async () => {
    const synchronizedRepository = synchronizeInitialLookups(repository);
    const paymentGateway = createPaymentGateway();
    const useCase = new CreatePaymentUseCase(
      synchronizedRepository,
      paymentGateway,
    );

    const results = await Promise.allSettled([
      useCase.execute(createPaymentInput()),
      useCase.execute({ ...createPaymentInput(), amountInCents: 4990 }),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejectedResult = results.find(
      (result) => result.status === 'rejected',
    );
    expect(rejectedResult).toMatchObject({
      status: 'rejected',
      reason: expect.objectContaining({ name: 'IdempotencyConflictError' }),
    });
    expect(await prisma.payment.count()).toBe(1);
    expect(paymentGateway.createPayment).toHaveBeenCalledOnce();
  });

  it('updates a persisted payment', async () => {
    const payment = createPayment();

    await repository.create(payment);

    payment.markAsApproved('pi_123');

    await repository.update(payment);

    const persistedPayment = await repository.findById(payment.id);

    expect(persistedPayment?.status).toBe(PaymentStatus.APPROVED);
    expect(persistedPayment?.providerPaymentId).toBe('pi_123');
  });

  it('persists payment failure details', async () => {
    const payment = createPayment();

    await repository.create(payment);

    payment.markAsFailed(
      'payment_canceled',
      'Payment was canceled by the provider',
      'pi_123',
    );

    await repository.update(payment);

    const persistedPayment = await repository.findById(payment.id);

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.status).toBe(PaymentStatus.FAILED);
    expect(persistedPayment?.providerPaymentId).toBe('pi_123');
    expect(persistedPayment?.failureCode).toBe('payment_canceled');
    expect(persistedPayment?.failureMessage).toBe(
      'Payment was canceled by the provider',
    );
  });

  it('lists payments using pagination and newest-first ordering', async () => {
    const newestPayment = createPaymentFixture({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      idempotencyKey: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
      reference: 'order-123',
      status: PaymentStatus.APPROVED,
      createdAt: new Date('2026-12-03T20:00:00.000Z'),
    });

    const middlePayment = createPaymentFixture({
      id: 'cc832b84-49ff-43ab-8729-d742c303ffb5',
      idempotencyKey: '773a6974-d189-4f09-9c0a-3c41971a7677',
      reference: 'order-456',
      status: PaymentStatus.PENDING,
      createdAt: new Date('2026-12-02T20:00:00.000Z'),
    });

    const oldestPayment = createPaymentFixture({
      id: '03216f53-9237-4f76-9a03-c0f62fbfdb76',
      idempotencyKey: '651464b0-80d6-4c55-9843-15913d598f6a',
      reference: 'order-789',
      status: PaymentStatus.DECLINED,
      createdAt: new Date('2026-12-01T20:00:00.000Z'),
    });

    await repository.create(oldestPayment);
    await repository.create(newestPayment);
    await repository.create(middlePayment);

    const result = await repository.findMany({
      page: 1,
      limit: 2,
    });

    expect(result.total).toBe(3);
    expect(result.payments).toHaveLength(2);
    expect(result.payments[0]?.id).toBe(newestPayment.id);
    expect(result.payments[1]?.id).toBe(middlePayment.id);
  });

  it('lists payments using combined filters', async () => {
    const matchingPayment = createPaymentFixture({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      idempotencyKey: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
      reference: 'order-123',
      status: PaymentStatus.APPROVED,
      createdAt: new Date('2026-12-03T20:00:00.000Z'),
    });

    const differentReference = createPaymentFixture({
      id: 'cc832b84-49ff-43ab-8729-d742c303ffb5',
      idempotencyKey: '773a6974-d189-4f09-9c0a-3c41971a7677',
      reference: 'order-456',
      status: PaymentStatus.APPROVED,
      createdAt: new Date('2026-12-03T20:00:00.000Z'),
    });

    const outsidePeriod = createPaymentFixture({
      id: '03216f53-9237-4f76-9a03-c0f62fbfdb76',
      idempotencyKey: '651464b0-80d6-4c55-9843-15913d598f6a',
      reference: 'order-123',
      status: PaymentStatus.APPROVED,
      createdAt: new Date('2026-11-30T20:00:00.000Z'),
    });

    await repository.create(matchingPayment);
    await repository.create(differentReference);
    await repository.create(outsidePeriod);

    const result = await repository.findMany({
      page: 1,
      limit: 20,
      status: PaymentStatus.APPROVED,
      reference: 'order-123',
      createdFrom: new Date('2026-12-01T00:00:00.000Z'),
      createdTo: new Date('2026-12-31T23:59:59.999Z'),
    });

    expect(result.total).toBe(1);
    expect(result.payments).toHaveLength(1);
    expect(result.payments[0]?.id).toBe(matchingPayment.id);
  });
});

interface CreatePaymentFixtureInput {
  id: string;
  idempotencyKey: string;
  reference: string;
  status: PaymentStatus;
  createdAt: Date;
}

function createPayment(): Payment {
  return Payment.create({
    idempotencyKey: IDEMPOTENCY_KEY,
    amountInCents: 3990,
    reference: 'order-123',
    providerPaymentMethodId: PAYMENT_METHOD_ID,
  });
}

function createPaymentInput() {
  return {
    idempotencyKey: IDEMPOTENCY_KEY,
    amountInCents: 3990,
    reference: 'order-123',
    providerPaymentMethodId: PAYMENT_METHOD_ID,
  };
}

function createPaymentGateway(): PaymentGateway {
  return {
    createPayment: vi.fn().mockResolvedValue({
      providerPaymentId: 'pi_concurrent',
      status: PaymentStatus.APPROVED,
    }),
  };
}

function synchronizeInitialLookups(
  delegate: PaymentRepository,
): PaymentRepository {
  let lookupCount = 0;
  let releaseLookups: (() => void) | undefined;
  const bothLookupsStarted = new Promise<void>((resolve) => {
    releaseLookups = resolve;
  });

  return {
    create: (payment) => delegate.create(payment),
    update: (payment) => delegate.update(payment),
    findById: (id) => delegate.findById(id),
    async findByIdempotencyKey(idempotencyKey) {
      lookupCount += 1;

      if (lookupCount <= 2) {
        if (lookupCount === 2) {
          releaseLookups?.();
        }
        await bothLookupsStarted;
      }

      return delegate.findByIdempotencyKey(idempotencyKey);
    },
  };
}

function createPaymentFixture(input: CreatePaymentFixtureInput): Payment {
  return Payment.restore({
    id: input.id,
    idempotencyKey: input.idempotencyKey,
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.CARD,
    reference: input.reference,
    status: input.status,
    providerPaymentMethodId: PAYMENT_METHOD_ID,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  });
}
