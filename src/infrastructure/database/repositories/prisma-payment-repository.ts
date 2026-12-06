import type {
  FindPaymentsInput,
  FindPaymentsOutput,
  PaymentHistoryRepository,
} from '../../../application/ports/payment-history-repository';
import type { PaymentRepository } from '../../../application/ports/payment-repository';
import { IdempotencyKeyAlreadyExistsError } from '../../../application/errors/idempotency-key-already-exists-error';
import type { PaymentWebhookRepository } from '../../../application/ports/payment-webhook-repository';
import type { Payment } from '../../../domain/entities/payment';
import { PaymentStatus as DomainPaymentStatus } from '../../../domain/enums/payment-status';
import type { Prisma, PrismaClient } from '../prisma/generated/client';
import { PaymentStatus as PrismaPaymentStatus } from '../prisma/generated/enums';
import { prisma } from '../prisma/prisma-client';
import { PrismaPaymentMapper } from '../prisma/prisma-payment-mapper';

export class PrismaPaymentRepository
  implements
    PaymentRepository,
    PaymentHistoryRepository,
    PaymentWebhookRepository
{
  constructor(private readonly database: PrismaClient = prisma) {}

  async create(payment: Payment): Promise<void> {
    try {
      await this.database.payment.create({
        data: PrismaPaymentMapper.toCreateInput(payment),
      });
    } catch (error) {
      if (this.isIdempotencyKeyUniqueViolation(error)) {
        throw new IdempotencyKeyAlreadyExistsError(payment.idempotencyKey);
      }

      throw error;
    }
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

  async findByProviderPaymentId(
    providerPaymentId: string,
  ): Promise<Payment | null> {
    const payment = await this.database.payment.findUnique({
      where: {
        providerPaymentId,
      },
    });

    if (payment === null) {
      return null;
    }

    return PrismaPaymentMapper.toDomain(payment);
  }

  async findMany(input: FindPaymentsInput): Promise<FindPaymentsOutput> {
    const where = this.toWhereInput(input);

    const [payments, total] = await this.database.$transaction([
      this.database.payment.findMany({
        where,
        skip: (input.page - 1) * input.limit,
        take: input.limit,
        orderBy: {
          createdAt: 'desc',
        },
      }),
      this.database.payment.count({
        where,
      }),
    ]);

    return {
      payments: payments.map((payment) =>
        PrismaPaymentMapper.toDomain(payment),
      ),
      total,
    };
  }

  private toWhereInput(input: FindPaymentsInput): Prisma.PaymentWhereInput {
    return {
      ...(input.status !== undefined
        ? { status: this.toPrismaStatus(input.status) }
        : {}),
      ...(input.reference !== undefined ? { reference: input.reference } : {}),
      ...(input.createdFrom !== undefined || input.createdTo !== undefined
        ? {
            createdAt: {
              ...(input.createdFrom !== undefined
                ? { gte: input.createdFrom }
                : {}),
              ...(input.createdTo !== undefined
                ? { lte: input.createdTo }
                : {}),
            },
          }
        : {}),
    };
  }

  private toPrismaStatus(status: DomainPaymentStatus): PrismaPaymentStatus {
    switch (status) {
      case DomainPaymentStatus.PENDING:
        return PrismaPaymentStatus.PENDING;
      case DomainPaymentStatus.APPROVED:
        return PrismaPaymentStatus.APPROVED;
      case DomainPaymentStatus.DECLINED:
        return PrismaPaymentStatus.DECLINED;
      case DomainPaymentStatus.FAILED:
        return PrismaPaymentStatus.FAILED;
    }
  }

  private isIdempotencyKeyUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null || !('code' in error)) {
      return false;
    }

    const prismaError = error as { code?: unknown; meta?: unknown };

    if (prismaError.code !== 'P2002') {
      return false;
    }

    if (typeof prismaError.meta !== 'object' || prismaError.meta === null) {
      return false;
    }

    const target = (prismaError.meta as { target?: unknown }).target;

    if (
      Array.isArray(target) &&
      target.some(
        (field) => field === 'idempotencyKey' || field === 'idempotency_key',
      )
    ) {
      return true;
    }

    const driverAdapterError = (
      prismaError.meta as { driverAdapterError?: unknown }
    ).driverAdapterError;

    if (typeof driverAdapterError !== 'object' || driverAdapterError === null) {
      return false;
    }

    const cause = (driverAdapterError as { cause?: unknown }).cause;

    if (typeof cause !== 'object' || cause === null) {
      return false;
    }

    const constraint = (cause as { constraint?: unknown }).constraint;

    return (
      typeof constraint === 'object' &&
      constraint !== null &&
      (constraint as { index?: unknown }).index ===
        'payments_idempotency_key_key'
    );
  }
}
