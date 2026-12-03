import { Router } from 'express';

import type { CreatePaymentController } from '../controllers/create-payment.controller';
import type { GetPaymentController } from '../controllers/get-payment.controller';

export function createPaymentRouter(
  createPaymentController: CreatePaymentController,
  getPaymentController: GetPaymentController,
): Router {
  const router = Router();

  router.post('/', createPaymentController.handle);
  router.get('/:id', getPaymentController.handle);

  return router;
}
