import type { PaymentRepository } from '../../../application/ports/payment-repository';
import type { Payment } from '../../../domain/entities/payment';
import type { PrismaClient } from '../prisma/generated/client';
import { prisma } from '../prisma/prisma-client';
import { PrismaPaymentMapper } from '../prisma/prisma-payment-mapper';

export class PrismaPaymentRepository implements PaymentRepository {
  constructor(private readonly database: PrismaClient = prisma) {}

  async create(payment: Payment): Promise<void> {
    await this.database.payment.create({
      data: PrismaPaymentMapper.toCreateInput(payment),
    });
  }

  async update(payment: Payment): Promise<void> {
    await this.database.payment.update({
      where: {
        id: payment.id,
      },
      data: PrismaPaymentMapper.toUpdateInput(payment),
    });
  }

  async findById(id: string): Promise<Payment | null> {
    const payment = await this.database.payment.findUnique({
      where: {
        id,
      },
    });

    if (payment === null) {
      return null;
    }

    return PrismaPaymentMapper.toDomain(payment);
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<Payment | null> {
    const payment = await this.database.payment.findUnique({
      where: {
        idempotencyKey,
      },
    });

    if (payment === null) {
      return null;
    }

    return PrismaPaymentMapper.toDomain(payment);
  }
}
