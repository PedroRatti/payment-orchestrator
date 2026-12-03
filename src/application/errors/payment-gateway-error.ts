export class PaymentGatewayError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'PaymentGatewayError';
  }
}
