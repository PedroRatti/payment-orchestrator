import express, { type Express } from 'express';

import type { PaymentWebhookVerifier } from '../application/ports/payment-webhook-verifier';
import { logger } from '../infrastructure/logging/logger';
import type { CreatePaymentExecutor } from '../presentation/http/controllers/create-payment.controller';
import { CreatePaymentController } from '../presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../presentation/http/controllers/get-payment.controller';
import { GetPaymentController } from '../presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../presentation/http/controllers/list-payments.controller';
import { ListPaymentsController } from '../presentation/http/controllers/list-payments.controller';
import type { ProcessPaymentWebhookExecutor } from '../presentation/http/controllers/stripe-webhook.controller';
import { StripeWebhookController } from '../presentation/http/controllers/stripe-webhook.controller';
import { createApiKeyAuth } from '../presentation/http/middlewares/api-key-auth';
import { errorHandler } from '../presentation/http/middlewares/error-handler';
import type { HttpLogger } from '../presentation/http/middlewares/request-logger';
import { createRequestLogger } from '../presentation/http/middlewares/request-logger';
import { docsRouter } from '../presentation/http/routes/docs.routes';
import { healthRouter } from '../presentation/http/routes/health.routes';
import { createPaymentRouter } from '../presentation/http/routes/payment.routes';
import { createStripeWebhookRouter } from '../presentation/http/routes/stripe-webhook.routes';

export interface AppDependencies {
  apiKey: string;
  createPaymentUseCase: CreatePaymentExecutor;
  getPaymentUseCase: GetPaymentExecutor;
  listPaymentsUseCase: ListPaymentsExecutor;
  paymentWebhookVerifier?: PaymentWebhookVerifier;
  processPaymentWebhookUseCase?: ProcessPaymentWebhookExecutor;
  logger?: HttpLogger;
}

export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const appLogger = dependencies.logger ?? logger;
  const authenticateApiKey = createApiKeyAuth(dependencies.apiKey);

  app.disable('x-powered-by');
  app.use(createRequestLogger(appLogger));

  const hasWebhookVerifier = dependencies.paymentWebhookVerifier !== undefined;
  const hasWebhookUseCase =
    dependencies.processPaymentWebhookUseCase !== undefined;

  if (hasWebhookVerifier !== hasWebhookUseCase) {
    throw new Error(
      'Stripe webhook verifier and use case must be configured together',
    );
  }

  if (
    dependencies.paymentWebhookVerifier !== undefined &&
    dependencies.processPaymentWebhookUseCase !== undefined
  ) {
    const stripeWebhookController = new StripeWebhookController(
      dependencies.paymentWebhookVerifier,
      dependencies.processPaymentWebhookUseCase,
    );

    app.use(
      '/webhooks/stripe',
      express.raw({
        type: 'application/json',
      }),
      createStripeWebhookRouter(stripeWebhookController),
    );
  }

  app.use(express.json());

  const createPaymentController = new CreatePaymentController(
    dependencies.createPaymentUseCase,
  );

  const getPaymentController = new GetPaymentController(
    dependencies.getPaymentUseCase,
  );

  const listPaymentsController = new ListPaymentsController(
    dependencies.listPaymentsUseCase,
  );

  app.use('/docs', docsRouter);
  app.use('/health', healthRouter);
  app.use(
    '/payments',
    authenticateApiKey,
    createPaymentRouter(
      createPaymentController,
      getPaymentController,
      listPaymentsController,
    ),
  );

  app.use(errorHandler);

  return app;
}
