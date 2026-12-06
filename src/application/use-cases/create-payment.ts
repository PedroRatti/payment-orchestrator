import { Payment } from '../../domain/entities/payment';
import { PaymentMethod } from '../../domain/enums/payment-method';
import { PaymentStatus } from '../../domain/enums/payment-status';
import { IdempotencyConflictError } from '../errors/idempotency-conflict-error';
import { IdempotencyKeyAlreadyExistsError } from '../errors/idempotency-key-already-exists-error';
import { PaymentGatewayError } from '../errors/payment-gateway-error';
import type { PaymentGateway } from '../ports/payment-gateway';
import type { PaymentRepository } from '../ports/payment-repository';

export interface CreatePaymentInput {
  idempotencyKey: string;
  amountInCents: number;
  reference: string;
  providerPaymentMethodId: string;
}

export interface CreatePaymentOutput {
  id: string;
  amountInCents: number;
  currency: 'BRL';
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  providerPaymentId?: string;
  failureCode?: string;
  failureMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CreatePaymentUseCase {
  constructor(
    private readonly paymentRepository: PaymentRepository,
    private readonly paymentGateway: PaymentGateway,
  ) {}

  async execute(input: CreatePaymentInput): Promise<CreatePaymentOutput> {
    const idempotencyKey = input.idempotencyKey.trim();

    const payment = Payment.create({
      idempotencyKey,
      amountInCents: input.amountInCents,
      reference: input.reference,
      providerPaymentMethodId: input.providerPaymentMethodId,
    });

    const existingPayment =
      await this.paymentRepository.findByIdempotencyKey(idempotencyKey);

    if (existingPayment !== null) {
      this.ensureSamePayment(existingPayment, payment);
      return this.toOutput(existingPayment);
    }

    try {
      await this.paymentRepository.create(payment);
    } catch (error) {
      if (!(error instanceof IdempotencyKeyAlreadyExistsError)) {
        throw error;
      }

      const concurrentlyCreatedPayment =
        await this.paymentRepository.findByIdempotencyKey(idempotencyKey);

      if (concurrentlyCreatedPayment === null) {
        throw error;
      }

      this.ensureSamePayment(concurrentlyCreatedPayment, payment);
      return this.toOutput(concurrentlyCreatedPayment);
    }

    try {
      const gatewayPayment = await this.paymentGateway.createPayment({
        paymentId: payment.id,
        idempotencyKey: payment.idempotencyKey,
        amountInCents: payment.amountInCents,
        currency: payment.currency,
        method: payment.method,
        reference: payment.reference,
        providerPaymentMethodId: input.providerPaymentMethodId.trim(),
      });

      switch (gatewayPayment.status) {
        case PaymentStatus.PENDING:
          payment.attachProviderDetails(gatewayPayment.providerPaymentId);
          break;

        case PaymentStatus.APPROVED:
          payment.markAsApproved(gatewayPayment.providerPaymentId);
          break;

        case PaymentStatus.DECLINED:
          payment.markAsDeclined(gatewayPayment.providerPaymentId);
          break;

        case PaymentStatus.FAILED:
          payment.markAsFailed(
            'payment_failed',
            'Payment was marked as failed by the provider',
            gatewayPayment.providerPaymentId,
          );
          break;
      }

      await this.paymentRepository.update(payment);

      return this.toOutput(payment);
    } catch (error) {
      if (error instanceof PaymentGatewayError) {
        payment.markAsFailed(error.code, error.message);
        await this.paymentRepository.update(payment);
      }

      throw error;
    }
  }

  private ensureSamePayment(
    existingPayment: Payment,
    requestedPayment: Payment,
  ): void {
    if (
      existingPayment.amountInCents !== requestedPayment.amountInCents ||
      existingPayment.reference !== requestedPayment.reference ||
      existingPayment.currency !== requestedPayment.currency ||
      existingPayment.method !== requestedPayment.method ||
      existingPayment.providerPaymentMethodId !==
        requestedPayment.providerPaymentMethodId
    ) {
      throw new IdempotencyConflictError(requestedPayment.idempotencyKey);
    }
  }

  private toOutput(payment: Payment): CreatePaymentOutput {
    return {
      id: payment.id,
      amountInCents: payment.amountInCents,
      currency: payment.currency,
      method: payment.method,
      reference: payment.reference,
      status: payment.status,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      ...(payment.providerPaymentId !== undefined
        ? { providerPaymentId: payment.providerPaymentId }
        : {}),
      ...(payment.failureCode !== undefined
        ? { failureCode: payment.failureCode }
        : {}),
      ...(payment.failureMessage !== undefined
        ? { failureMessage: payment.failureMessage }
        : {}),
    };
  }
}
