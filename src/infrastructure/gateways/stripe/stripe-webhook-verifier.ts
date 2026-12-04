import Stripe from 'stripe';

import { InvalidWebhookSignatureError } from '../../../application/errors/invalid-webhook-signature-error';
import {
  PaymentWebhookEventType,
  type PaymentWebhookEvent,
  type PaymentWebhookVerifier,
} from '../../../application/ports/payment-webhook-verifier';

export interface StripeWebhookVerifierOptions {
  secretKey: string;
  webhookSecret: string;
  stripeClient?: Stripe;
}

export class StripeWebhookVerifier implements PaymentWebhookVerifier {
  private readonly stripeClient: Stripe;
  private readonly webhookSecret: string;

  constructor(options: StripeWebhookVerifierOptions) {
    const secretKey = options.secretKey.trim();
    const webhookSecret = options.webhookSecret.trim();

    if (!secretKey.startsWith('sk_test_')) {
      throw new Error('Stripe test secret key is required');
    }

    if (!webhookSecret.startsWith('whsec_')) {
      throw new Error('Stripe webhook secret is required');
    }

    this.stripeClient = options.stripeClient ?? new Stripe(secretKey);
    this.webhookSecret = webhookSecret;
  }

  verify(payload: Buffer, signature: string): PaymentWebhookEvent | null {
    let event: Stripe.Event;

    try {
      event = this.stripeClient.webhooks.constructEvent(
        payload,
        signature,
        this.webhookSecret,
      );
    } catch {
      throw new InvalidWebhookSignatureError();
    }

    switch (event.type) {
      case 'payment_intent.succeeded':
        return this.toPaymentEvent(
          event.data.object,
          PaymentWebhookEventType.SUCCEEDED,
        );

      case 'payment_intent.processing':
        return this.toPaymentEvent(
          event.data.object,
          PaymentWebhookEventType.PROCESSING,
        );

      case 'payment_intent.payment_failed':
        return this.toPaymentEvent(
          event.data.object,
          PaymentWebhookEventType.FAILED,
        );

      case 'payment_intent.canceled':
        return this.toPaymentEvent(
          event.data.object,
          PaymentWebhookEventType.CANCELED,
        );

      default:
        return null;
    }
  }

  private toPaymentEvent(
    paymentIntent: Stripe.PaymentIntent,
    type: PaymentWebhookEventType,
  ): PaymentWebhookEvent {
    return {
      type,
      providerPaymentId: paymentIntent.id,
    };
  }
}
