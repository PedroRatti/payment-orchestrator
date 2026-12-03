import { Router } from 'express';

import type { CreatePaymentController } from '../controllers/create-payment.controller';

export function createPaymentRouter(
  controller: CreatePaymentController,
): Router {
  const router = Router();

  router.post('/', controller.handle);

  return router;
}
