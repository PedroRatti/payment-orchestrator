import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Payment } from '../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../src/domain/enums/payment-status';
import { prisma } from '../../../src/infrastructure/database/prisma/prisma-client';
import { PrismaPaymentRepository } from '../../../src/infrastructure/database/repositories/prisma-payment-repository';

const IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';

describe('PrismaPaymentRepository', () => {
  const repository = new PrismaPaymentRepository(prisma);

  beforeEach(async () => {
    await prisma.payment.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates and finds a payment by id', async () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    await repository.create(payment);

    const persistedPayment = await repository.findById(payment.id);

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.id).toBe(payment.id);
    expect(persistedPayment?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
    expect(persistedPayment?.amountInCents).toBe(3990);
    expect(persistedPayment?.currency).toBe('BRL');
    expect(persistedPayment?.reference).toBe('order-123');
    expect(persistedPayment?.status).toBe(PaymentStatus.PENDING);
  });

  it('finds a payment by idempotency key', async () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    await repository.create(payment);

    const persistedPayment =
      await repository.findByIdempotencyKey(IDEMPOTENCY_KEY);

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.id).toBe(payment.id);
    expect(persistedPayment?.idempotencyKey).toBe(IDEMPOTENCY_KEY);
  });

  it('rejects duplicate idempotency keys', async () => {
    const firstPayment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    const duplicatePayment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    await repository.create(firstPayment);

    await expect(repository.create(duplicatePayment)).rejects.toThrow();
  });

  it('updates a persisted payment', async () => {
    const payment = Payment.create({
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      reference: 'order-123',
    });

    await repository.create(payment);

    payment.markAsApproved('payments_123', 'pix-code');

    await repository.update(payment);

    const persistedPayment = await repository.findById(payment.id);

    expect(persistedPayment?.status).toBe(PaymentStatus.APPROVED);
    expect(persistedPayment?.providerPaymentId).toBe('payments_123');
    expect(persistedPayment?.pixCode).toBe('pix-code');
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

function createPaymentFixture(input: CreatePaymentFixtureInput): Payment {
  return Payment.restore({
    id: input.id,
    idempotencyKey: input.idempotencyKey,
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.PIX,
    reference: input.reference,
    status: input.status,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  });
}
