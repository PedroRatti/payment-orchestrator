import { Router } from 'express';

import type { CreatePaymentController } from '../controllers/create-payment.controller';
import type { GetPaymentController } from '../controllers/get-payment.controller';
import type { ListPaymentsController } from '../controllers/list-payments.controller';

export function createPaymentRouter(
  createPaymentController: CreatePaymentController,
  getPaymentController: GetPaymentController,
  listPaymentsController: ListPaymentsController,
): Router {
  const router = Router();

  router.post('/', createPaymentController.handle);
  router.get('/', listPaymentsController.handle);
  router.get('/:id', getPaymentController.handle);

  return router;
}
