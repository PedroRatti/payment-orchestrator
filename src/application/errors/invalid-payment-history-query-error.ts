export class InvalidPaymentHistoryQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPaymentHistoryQueryError';
  }
}
