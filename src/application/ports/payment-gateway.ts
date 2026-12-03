import type { PaymentMethod } from '../../domain/enums/payment-method';
import type { PaymentStatus } from '../../domain/enums/payment-status';

export interface CreateGatewayPaymentInput {
  amountInCents: number;
  currency: 'BRL';
  method: PaymentMethod;
  reference: string;
}

export interface CreateGatewayPaymentOutput {
  providerPaymentId: string;
  status: PaymentStatus;
  pixCode?: string;
}

export interface PaymentGateway {
  createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentOutput>;
}
