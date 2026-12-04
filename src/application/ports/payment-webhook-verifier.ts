export enum PaymentWebhookEventType {
  SUCCEEDED = 'succeeded',
  PROCESSING = 'processing',
  FAILED = 'failed',
  CANCELED = 'canceled',
}

export interface PaymentWebhookEvent {
  type: PaymentWebhookEventType;
  providerPaymentId: string;
}

export interface PaymentWebhookVerifier {
  verify(payload: Buffer, signature: string): PaymentWebhookEvent | null;
}
