export class InvalidWebhookSignatureError extends Error {
  constructor() {
    super('Stripe webhook signature is invalid');

    this.name = 'InvalidWebhookSignatureError';
  }
}
