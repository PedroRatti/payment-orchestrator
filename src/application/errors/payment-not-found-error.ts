export class PaymentNotFoundError extends Error {
  constructor(public readonly paymentId: string) {
    super(`Payment not found: ${paymentId}`);
    this.name = 'PaymentNotFoundError';
  }
}
