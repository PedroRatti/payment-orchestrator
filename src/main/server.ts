import 'dotenv/config';

import { CreatePaymentUseCase } from '../application/use-cases/create-payment';
import { GetPaymentUseCase } from '../application/use-cases/get-payment';
import { ListPaymentsUseCase } from '../application/use-cases/list-payments';
import { ProcessPaymentWebhookUseCase } from '../application/use-cases/process-payment-webhook';
import { PrismaPaymentRepository } from '../infrastructure/database/repositories/prisma-payment-repository';
import { StripePaymentGateway } from '../infrastructure/gateways/stripe/stripe-payment-gateway';
import { StripeWebhookVerifier } from '../infrastructure/gateways/stripe/stripe-webhook-verifier';
import { logger } from '../infrastructure/logging/logger';
import { createApp } from './app';

const DEFAULT_PORT = 3000;

const port = Number.parseInt(process.env.PORT ?? String(DEFAULT_PORT), 10);

const apiKey = process.env.API_KEY ?? '';
const stripeSecretKey = process.env.STRIPE_SECRET_KEY ?? '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? '';

const paymentRepository = new PrismaPaymentRepository();

const paymentGateway = new StripePaymentGateway({
  secretKey: stripeSecretKey,
});

const paymentWebhookVerifier = new StripeWebhookVerifier({
  secretKey: stripeSecretKey,
  webhookSecret: stripeWebhookSecret,
});

const createPaymentUseCase = new CreatePaymentUseCase(
  paymentRepository,
  paymentGateway,
);

const getPaymentUseCase = new GetPaymentUseCase(paymentRepository);
const listPaymentsUseCase = new ListPaymentsUseCase(paymentRepository);
const processPaymentWebhookUseCase = new ProcessPaymentWebhookUseCase(
  paymentRepository,
);

const app = createApp({
  apiKey,
  createPaymentUseCase,
  getPaymentUseCase,
  listPaymentsUseCase,
  paymentWebhookVerifier,
  processPaymentWebhookUseCase,
  logger,
});

app.listen(port, () => {
  logger.info({ port }, 'HTTP server listening');
});
