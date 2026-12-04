import type { NextFunction, Request, Response } from 'express';

import { InvalidWebhookSignatureError } from '../../../application/errors/invalid-webhook-signature-error';
import type { PaymentWebhookEvent } from '../../../application/ports/payment-webhook-verifier';
import type { PaymentWebhookVerifier } from '../../../application/ports/payment-webhook-verifier';

export interface ProcessPaymentWebhookExecutor {
  execute(event: PaymentWebhookEvent): Promise<void>;
}

export class StripeWebhookController {
  constructor(
    private readonly webhookVerifier: PaymentWebhookVerifier,
    private readonly processPaymentWebhookUseCase: ProcessPaymentWebhookExecutor,
  ) {}

  handle = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<Response | void> => {
    try {
      const signature = request.header('stripe-signature');

      if (signature === undefined || !Buffer.isBuffer(request.body)) {
        throw new InvalidWebhookSignatureError();
      }

      const event = this.webhookVerifier.verify(request.body, signature);

      if (event !== null) {
        await this.processPaymentWebhookUseCase.execute(event);
      }

      return response.status(200).json({
        received: true,
      });
    } catch (error) {
      next(error);
    }
  };
}
