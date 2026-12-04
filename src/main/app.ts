import express, { type Express } from 'express';

import type { CreatePaymentExecutor } from '../presentation/http/controllers/create-payment.controller';
import { CreatePaymentController } from '../presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../presentation/http/controllers/get-payment.controller';
import { GetPaymentController } from '../presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../presentation/http/controllers/list-payments.controller';
import { ListPaymentsController } from '../presentation/http/controllers/list-payments.controller';
import { errorHandler } from '../presentation/http/middlewares/error-handler';
import { docsRouter } from '../presentation/http/routes/docs.routes';
import { healthRouter } from '../presentation/http/routes/health.routes';
import { createPaymentRouter } from '../presentation/http/routes/payment.routes';

export interface AppDependencies {
  createPaymentUseCase: CreatePaymentExecutor;
  getPaymentUseCase: GetPaymentExecutor;
  listPaymentsUseCase: ListPaymentsExecutor;
}

export function createApp(dependencies: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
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
    createPaymentRouter(
      createPaymentController,
      getPaymentController,
      listPaymentsController,
    ),
  );

  app.use(errorHandler);

  return app;
}
