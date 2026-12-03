import type { Request, Response } from 'express';

import { PaymentGatewayError } from '../../../application/errors/payment-gateway-error';
import type {
  CreatePaymentInput,
  CreatePaymentOutput,
} from '../../../application/use-cases/create-payment';
import { InvalidPaymentError } from '../../../domain/errors/invalid-payment-error';

export interface CreatePaymentExecutor {
  execute(input: CreatePaymentInput): Promise<CreatePaymentOutput>;
}

export class CreatePaymentController {
  constructor(private readonly createPaymentUseCase: CreatePaymentExecutor) {}

  handle = async (request: Request, response: Response): Promise<Response> => {
    const body: unknown = request.body;

    if (
      !this.isRecord(body) ||
      typeof body.amountInCents !== 'number' ||
      typeof body.reference !== 'string'
    ) {
      return response.status(400).json({
        error: 'invalid_request',
        message:
          'amountInCents must be a number and reference must be a string',
      });
    }

    try {
      const payment = await this.createPaymentUseCase.execute({
        amountInCents: body.amountInCents,
        reference: body.reference,
      });

      return response.status(201).json(payment);
    } catch (error) {
      if (error instanceof InvalidPaymentError) {
        return response.status(400).json({
          error: 'invalid_payment',
          message: error.message,
        });
      }

      if (error instanceof PaymentGatewayError) {
        return response.status(502).json({
          error: error.code,
          message: error.message,
        });
      }

      return response.status(500).json({
        error: 'internal_server_error',
        message: 'An unexpected error occurred',
      });
    }
  };

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
