import express, { type Express } from 'express';

import type { CreatePaymentExecutor } from '../presentation/http/controllers/create-payment.controller';
import { CreatePaymentController } from '../presentation/http/controllers/create-payment.controller';
import { healthRouter } from '../presentation/http/routes/health.routes';
import { createPaymentRouter } from '../presentation/http/routes/payment.routes';

export interface AppDependencies {
  createPaymentUseCase: CreatePaymentExecutor;
}

export function createApp(dependencies: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  const createPaymentController = new CreatePaymentController(
    dependencies.createPaymentUseCase,
  );

  app.use('/health', healthRouter);
  app.use('/payments', createPaymentRouter(createPaymentController));

  return app;
}
