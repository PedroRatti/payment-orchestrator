import { PaymentNotFoundError } from '../errors/payment-not-found-error';
import type { PaymentRepository } from '../ports/payment-repository';
import type { Payment } from '../../domain/entities/payment';
import { PaymentMethod } from '../../domain/enums/payment-method';
import { PaymentStatus } from '../../domain/enums/payment-status';

export interface GetPaymentInput {
  id: string;
}

export interface GetPaymentOutput {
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

export class GetPaymentUseCase {
  constructor(private readonly paymentRepository: PaymentRepository) {}

  async execute(input: GetPaymentInput): Promise<GetPaymentOutput> {
    const payment = await this.paymentRepository.findById(input.id);

    if (payment === null) {
      throw new PaymentNotFoundError(input.id);
    }

    return this.toOutput(payment);
  }

  private toOutput(payment: Payment): GetPaymentOutput {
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
