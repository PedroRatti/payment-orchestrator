import { Payment as DomainPayment } from '../../../domain/entities/payment';
import { PaymentMethod as DomainPaymentMethod } from '../../../domain/enums/payment-method';
import { PaymentStatus as DomainPaymentStatus } from '../../../domain/enums/payment-status';
import type { Payment as PrismaPaymentModel, Prisma } from './generated/client';
import {
  PaymentMethod as PrismaPaymentMethod,
  PaymentStatus as PrismaPaymentStatus,
} from './generated/enums';

export class PrismaPaymentMapper {
  static toCreateInput(payment: DomainPayment): Prisma.PaymentCreateInput {
    return {
      id: payment.id,
      idempotencyKey: payment.idempotencyKey,
      amountInCents: payment.amountInCents,
      currency: payment.currency,
      method: this.toPrismaMethod(payment.method),
      reference: payment.reference,
      status: this.toPrismaStatus(payment.status),
      providerPaymentId: payment.providerPaymentId ?? null,
      pixCode: payment.pixCode ?? null,
      failureCode: payment.failureCode ?? null,
      failureMessage: payment.failureMessage ?? null,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    };
  }

  static toUpdateInput(payment: DomainPayment): Prisma.PaymentUpdateInput {
    return {
      status: this.toPrismaStatus(payment.status),
      providerPaymentId: payment.providerPaymentId ?? null,
      pixCode: payment.pixCode ?? null,
      failureCode: payment.failureCode ?? null,
      failureMessage: payment.failureMessage ?? null,
      updatedAt: payment.updatedAt,
    };
  }

  static toDomain(payment: PrismaPaymentModel): DomainPayment {
    return DomainPayment.restore({
      id: payment.id,
      idempotencyKey: payment.idempotencyKey,
      amountInCents: payment.amountInCents,
      currency: this.toDomainCurrency(payment.currency),
      method: this.toDomainMethod(payment.method),
      reference: payment.reference,
      status: this.toDomainStatus(payment.status),
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      ...(payment.providerPaymentId !== null
        ? { providerPaymentId: payment.providerPaymentId }
        : {}),
      ...(payment.pixCode !== null ? { pixCode: payment.pixCode } : {}),
      ...(payment.failureCode !== null
        ? { failureCode: payment.failureCode }
        : {}),
      ...(payment.failureMessage !== null
        ? { failureMessage: payment.failureMessage }
        : {}),
    });
  }

  private static toPrismaMethod(
    method: DomainPaymentMethod,
  ): PrismaPaymentMethod {
    switch (method) {
      case DomainPaymentMethod.PIX:
        return PrismaPaymentMethod.PIX;
    }
  }

  private static toDomainMethod(
    method: PrismaPaymentMethod,
  ): DomainPaymentMethod {
    switch (method) {
      case PrismaPaymentMethod.PIX:
        return DomainPaymentMethod.PIX;
    }
  }

  private static toPrismaStatus(
    status: DomainPaymentStatus,
  ): PrismaPaymentStatus {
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

  private static toDomainStatus(
    status: PrismaPaymentStatus,
  ): DomainPaymentStatus {
    switch (status) {
      case PrismaPaymentStatus.PENDING:
        return DomainPaymentStatus.PENDING;
      case PrismaPaymentStatus.APPROVED:
        return DomainPaymentStatus.APPROVED;
      case PrismaPaymentStatus.DECLINED:
        return DomainPaymentStatus.DECLINED;
      case PrismaPaymentStatus.FAILED:
        return DomainPaymentStatus.FAILED;
    }
  }

  private static toDomainCurrency(currency: string): 'BRL' {
    if (currency !== 'BRL') {
      throw new Error(`Unsupported payment currency: ${currency}`);
    }

    return currency;
  }
}
