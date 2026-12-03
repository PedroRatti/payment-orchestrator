import { PaymentGatewayError } from '../errors/payment-gateway-error';
import type { PaymentGateway } from '../ports/payment-gateway';
import type { PaymentRepository } from '../ports/payment-repository';
import { Payment } from '../../domain/entities/payment';
import { PaymentMethod } from '../../domain/enums/payment-method';
import { PaymentStatus } from '../../domain/enums/payment-status';

export interface CreatePaymentInput {
  amountInCents: number;
  reference: string;
}

export interface CreatePaymentOutput {
  id: string;
  amountInCents: number;
  currency: 'BRL';
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  providerPaymentId?: string;
  pixCode?: string;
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
    const payment = Payment.create(input);

    await this.paymentRepository.create(payment);

    try {
      const gatewayPayment = await this.paymentGateway.createPayment({
        amountInCents: payment.amountInCents,
        currency: payment.currency,
        method: payment.method,
        reference: payment.reference,
      });

      switch (gatewayPayment.status) {
        case PaymentStatus.PENDING:
          payment.attachProviderDetails(
            gatewayPayment.providerPaymentId,
            gatewayPayment.pixCode,
          );
          break;

        case PaymentStatus.APPROVED:
          payment.markAsApproved(
            gatewayPayment.providerPaymentId,
            gatewayPayment.pixCode,
          );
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
      ...(payment.pixCode !== undefined ? { pixCode: payment.pixCode } : {}),
      ...(payment.failureCode !== undefined
        ? { failureCode: payment.failureCode }
        : {}),
      ...(payment.failureMessage !== undefined
        ? { failureMessage: payment.failureMessage }
        : {}),
    };
  }
}
