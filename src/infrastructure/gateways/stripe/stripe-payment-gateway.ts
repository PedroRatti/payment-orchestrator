import Stripe from 'stripe';

import { PaymentGatewayError } from '../../../application/errors/payment-gateway-error';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentOutput,
  PaymentGateway,
} from '../../../application/ports/payment-gateway';
import { PaymentMethod } from '../../../domain/enums/payment-method';
import { PaymentStatus } from '../../../domain/enums/payment-status';
import { logger } from '../../logging/logger';

export interface StripePaymentGatewayOptions {
  secretKey: string;
  stripeClient?: Stripe;
}

export class StripePaymentGateway implements PaymentGateway {
  private readonly stripeClient: Stripe;

  constructor(options: StripePaymentGatewayOptions) {
    const secretKey = options.secretKey.trim();

    if (!secretKey.startsWith('sk_test_') || secretKey.length <= 8) {
      throw new PaymentGatewayError(
        'missing_gateway_token',
        'Stripe test secret key is required',
      );
    }

    this.stripeClient = options.stripeClient ?? new Stripe(secretKey);
  }

  async createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentOutput> {
    if (input.method !== PaymentMethod.CARD) {
      throw new PaymentGatewayError(
        'unsupported_payment_method',
        `Unsupported Stripe payment method: ${input.method}`,
      );
    }

    try {
      const paymentIntent = await this.stripeClient.paymentIntents.create(
        {
          amount: input.amountInCents,
          currency: input.currency.toLowerCase(),
          payment_method: input.providerPaymentMethodId,
          allowed_payment_method_types: ['card'],
          confirm: true,
          description: input.reference,
          metadata: {
            paymentId: input.paymentId,
            reference: input.reference,
          },
        },
        {
          idempotencyKey: input.idempotencyKey,
        },
      );

      return {
        providerPaymentId: paymentIntent.id,
        status: this.toPaymentStatus(paymentIntent.status),
      };
    } catch (error) {
      this.logStripeError(error);

      if (error instanceof PaymentGatewayError) {
        throw error;
      }

      const declinedPayment = this.toDeclinedPayment(error);

      if (declinedPayment !== null) {
        return declinedPayment;
      }

      throw this.toGatewayError(error);
    }
  }

  private toPaymentStatus(status: Stripe.PaymentIntent.Status): PaymentStatus {
    switch (status) {
      case 'succeeded':
        return PaymentStatus.APPROVED;

      case 'requires_payment_method':
        return PaymentStatus.DECLINED;

      case 'processing':
      case 'requires_action':
      case 'requires_capture':
      case 'requires_confirmation':
        return PaymentStatus.PENDING;

      case 'canceled':
        return PaymentStatus.FAILED;

      default:
        throw new PaymentGatewayError(
          'invalid_gateway_response',
          `Unsupported Stripe payment status: ${status}`,
        );
    }
  }

  private toDeclinedPayment(error: unknown): CreateGatewayPaymentOutput | null {
    if (!this.isRecord(error) || error.type !== 'StripeCardError') {
      return null;
    }

    const paymentIntent = this.getPaymentIntentFromError(error);

    if (paymentIntent === null) {
      return null;
    }

    return {
      providerPaymentId: paymentIntent.id,
      status: PaymentStatus.DECLINED,
    };
  }

  private getPaymentIntentFromError(
    error: Record<string, unknown>,
  ): Stripe.PaymentIntent | null {
    if (this.isPaymentIntent(error.payment_intent)) {
      return error.payment_intent;
    }

    if (
      this.isRecord(error.raw) &&
      this.isPaymentIntent(error.raw.payment_intent)
    ) {
      return error.raw.payment_intent;
    }

    return null;
  }

  private toGatewayError(error: unknown): PaymentGatewayError {
    if (!this.isRecord(error) || typeof error.type !== 'string') {
      return new PaymentGatewayError(
        'gateway_unavailable',
        'Unable to reach Stripe gateway',
      );
    }

    const statusCode =
      typeof error.statusCode === 'number' ? error.statusCode : undefined;

    switch (error.type) {
      case 'StripeAuthenticationError':
        return new PaymentGatewayError(
          'invalid_gateway_credentials',
          'Stripe gateway credentials are invalid',
          statusCode,
        );

      case 'StripeCardError':
        return new PaymentGatewayError(
          'payment_declined',
          'Stripe declined the payment',
          statusCode,
        );

      case 'StripeInvalidRequestError':
        return new PaymentGatewayError(
          'gateway_request_failed',
          'Stripe rejected the payment request',
          statusCode,
        );

      case 'StripeAPIError':
      case 'StripeConnectionError':
      case 'StripeRateLimitError':
        return new PaymentGatewayError(
          'gateway_unavailable',
          'Unable to reach Stripe gateway',
          statusCode,
        );

      default:
        return new PaymentGatewayError(
          'gateway_request_failed',
          'Stripe payment request failed',
          statusCode,
        );
    }
  }

  private logStripeError(error: unknown): void {
    if (error instanceof PaymentGatewayError) {
      logger.warn(
        {
          stripeError: {
            type: error.name,
            code: error.code,
            statusCode: error.statusCode,
            message: error.message,
          },
        },
        'Stripe payment request failed',
      );

      return;
    }

    if (this.isRecord(error)) {
      logger.warn(
        {
          stripeError: {
            type:
              typeof error.type === 'string'
                ? error.type
                : this.getConstructorName(error),
            code: typeof error.code === 'string' ? error.code : undefined,
            statusCode:
              typeof error.statusCode === 'number'
                ? error.statusCode
                : undefined,
            message:
              typeof error.message === 'string'
                ? error.message
                : 'Unknown Stripe error',
          },
        },
        'Stripe payment request failed',
      );

      return;
    }

    logger.warn(
      {
        stripeError: {
          type: typeof error,
          message: 'Unknown Stripe error',
        },
      },
      'Stripe payment request failed',
    );
  }

  private getConstructorName(value: object): string {
    const constructor = value.constructor;

    if (
      typeof constructor === 'function' &&
      constructor.name.trim().length > 0
    ) {
      return constructor.name;
    }

    return 'UnknownError';
  }

  private isPaymentIntent(value: unknown): value is Stripe.PaymentIntent {
    return (
      this.isRecord(value) &&
      value.object === 'payment_intent' &&
      typeof value.id === 'string' &&
      typeof value.status === 'string'
    );
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
