import { Router } from 'express';

import type { StripeWebhookController } from '../controllers/stripe-webhook.controller';

export function createStripeWebhookRouter(
  stripeWebhookController: StripeWebhookController,
): Router {
  const router = Router();

  router.post('/', stripeWebhookController.handle);

  return router;
}
