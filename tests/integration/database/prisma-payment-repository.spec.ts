import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Payment } from '../../../src/domain/entities/payment';
import { PaymentStatus } from '../../../src/domain/enums/payment-status';
import { prisma } from '../../../src/infrastructure/database/prisma/prisma-client';
import { PrismaPaymentRepository } from '../../../src/infrastructure/database/repositories/prisma-payment-repository';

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
      amountInCents: 3990,
      reference: 'order-123',
    });

    await repository.create(payment);

    const persistedPayment = await repository.findById(payment.id);

    expect(persistedPayment).not.toBeNull();
    expect(persistedPayment?.id).toBe(payment.id);
    expect(persistedPayment?.amountInCents).toBe(3990);
    expect(persistedPayment?.currency).toBe('BRL');
    expect(persistedPayment?.reference).toBe('order-123');
    expect(persistedPayment?.status).toBe(PaymentStatus.PENDING);
  });

  it('updates a persisted payment', async () => {
    const payment = Payment.create({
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
});
