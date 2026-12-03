import type { Request, Response } from 'express';

import { PaymentNotFoundError } from '../../../application/errors/payment-not-found-error';
import type {
  GetPaymentInput,
  GetPaymentOutput,
} from '../../../application/use-cases/get-payment';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface GetPaymentExecutor {
  execute(input: GetPaymentInput): Promise<GetPaymentOutput>;
}

export class GetPaymentController {
  constructor(private readonly getPaymentUseCase: GetPaymentExecutor) {}

  handle = async (
    request: Request<{ id: string }>,
    response: Response,
  ): Promise<Response> => {
    const paymentId = request.params.id;

    if (!UUID_PATTERN.test(paymentId)) {
      return response.status(400).json({
        error: 'invalid_payment_id',
        message: 'Payment id must be a valid UUID',
      });
    }

    try {
      const payment = await this.getPaymentUseCase.execute({
        id: paymentId,
      });

      return response.status(200).json(payment);
    } catch (error) {
      if (error instanceof PaymentNotFoundError) {
        return response.status(404).json({
          error: 'payment_not_found',
          message: error.message,
        });
      }

      return response.status(500).json({
        error: 'internal_server_error',
        message: 'An unexpected error occurred',
      });
    }
  };
}
