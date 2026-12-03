import type { Request, Response } from 'express';

import type {
  CreatePaymentInput,
  CreatePaymentOutput,
} from '../../../application/use-cases/create-payment';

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

    const payment = await this.createPaymentUseCase.execute({
      amountInCents: body.amountInCents,
      reference: body.reference,
    });

    return response.status(201).json(payment);
  };

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
