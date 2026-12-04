import type { NextFunction, Request, Response } from 'express';

import { IdempotencyConflictError } from '../../../application/errors/idempotency-conflict-error';
import { InvalidPaymentHistoryQueryError } from '../../../application/errors/invalid-payment-history-query-error';
import { InvalidWebhookSignatureError } from '../../../application/errors/invalid-webhook-signature-error';
import { PaymentGatewayError } from '../../../application/errors/payment-gateway-error';
import { PaymentNotFoundError } from '../../../application/errors/payment-not-found-error';
import { InvalidPaymentError } from '../../../domain/errors/invalid-payment-error';
import type { HttpLogger } from './request-logger';

export function errorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction,
): Response | void {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof InvalidWebhookSignatureError) {
    return response.status(400).json({
      error: 'invalid_webhook_signature',
      message: error.message,
    });
  }

  if (error instanceof InvalidPaymentError) {
    return response.status(400).json({
      error: 'invalid_payment',
      message: error.message,
    });
  }

  if (error instanceof InvalidPaymentHistoryQueryError) {
    return response.status(400).json({
      error: 'invalid_payment_history_query',
      message: error.message,
    });
  }

  if (error instanceof PaymentNotFoundError) {
    return response.status(404).json({
      error: 'payment_not_found',
      message: error.message,
    });
  }

  if (error instanceof IdempotencyConflictError) {
    return response.status(409).json({
      error: 'idempotency_conflict',
      message: error.message,
    });
  }

  if (error instanceof PaymentGatewayError) {
    return response.status(502).json({
      error: error.code,
      message: error.message,
    });
  }

  const requestLogger = response.locals.logger as HttpLogger | undefined;

  requestLogger?.error(
    {
      err: error,
    },
    'Unexpected request error',
  );

  return response.status(500).json({
    error: 'internal_server_error',
    message: 'An unexpected error occurred',
  });
}
