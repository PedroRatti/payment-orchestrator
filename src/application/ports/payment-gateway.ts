import type { PaymentMethod } from '../../domain/enums/payment-method';
import type { PaymentStatus } from '../../domain/enums/payment-status';

export interface CreateGatewayPaymentInput {
  paymentId: string;
  idempotencyKey: string;
  amountInCents: number;
  currency: 'BRL';
  method: PaymentMethod;
  reference: string;
  providerPaymentMethodId: string;
}

export interface CreateGatewayPaymentOutput {
  providerPaymentId: string;
  status: PaymentStatus;
}

export interface PaymentGateway {
  createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentOutput>;
}
