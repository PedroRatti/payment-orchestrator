import type { Request, Response } from 'express';

import type {
  CreatePaymentInput,
  CreatePaymentOutput,
} from '../../../application/use-cases/create-payment';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STRIPE_PAYMENT_METHOD_ID_PATTERN = /^pm_[a-zA-Z0-9_]+$/;

export interface CreatePaymentExecutor {
  execute(input: CreatePaymentInput): Promise<CreatePaymentOutput>;
}

export class CreatePaymentController {
  constructor(private readonly createPaymentUseCase: CreatePaymentExecutor) {}

  handle = async (request: Request, response: Response): Promise<Response> => {
    const idempotencyKey = request.get('Idempotency-Key');

    if (idempotencyKey === undefined || !UUID_PATTERN.test(idempotencyKey)) {
      return response.status(400).json({
        error: 'invalid_idempotency_key',
        message: 'Idempotency-Key must be a valid UUID',
      });
    }

    const body: unknown = request.body;

    if (
      !this.isRecord(body) ||
      typeof body.amountInCents !== 'number' ||
      typeof body.reference !== 'string' ||
      typeof body.paymentMethodId !== 'string'
    ) {
      return response.status(400).json({
        error: 'invalid_request',
        message:
          'amountInCents must be a number, reference must be a string and paymentMethodId must be a string',
      });
    }

    if (!STRIPE_PAYMENT_METHOD_ID_PATTERN.test(body.paymentMethodId)) {
      return response.status(400).json({
        error: 'invalid_payment_method_id',
        message: 'paymentMethodId must be a valid Stripe PaymentMethod id',
      });
    }

    const payment = await this.createPaymentUseCase.execute({
      idempotencyKey,
      amountInCents: body.amountInCents,
      reference: body.reference,
      providerPaymentMethodId: body.paymentMethodId,
    });

    return response.status(201).json(payment);
  };

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
