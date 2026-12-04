import 'dotenv/config';

import { CreatePaymentUseCase } from '../application/use-cases/create-payment';
import { GetPaymentUseCase } from '../application/use-cases/get-payment';
import { ListPaymentsUseCase } from '../application/use-cases/list-payments';
import { PrismaPaymentRepository } from '../infrastructure/database/repositories/prisma-payment-repository';
import { JuntosSeFazPaymentGateway } from '../infrastructure/gateways/juntos-se-faz/juntos-se-faz-payment-gateway';
import { logger } from '../infrastructure/logging/logger';
import { createApp } from './app';

const DEFAULT_PORT = 3000;

const port = Number.parseInt(process.env.PORT ?? String(DEFAULT_PORT), 10);
const gatewayBaseUrl = process.env.JUNTOS_SE_FAZ_BASE_URL;

const paymentRepository = new PrismaPaymentRepository();

const paymentGateway = new JuntosSeFazPaymentGateway({
  token: process.env.JUNTOS_SE_FAZ_API_TOKEN ?? '',
  ...(gatewayBaseUrl !== undefined ? { baseUrl: gatewayBaseUrl } : {}),
});

const createPaymentUseCase = new CreatePaymentUseCase(
  paymentRepository,
  paymentGateway,
);

const getPaymentUseCase = new GetPaymentUseCase(paymentRepository);
const listPaymentsUseCase = new ListPaymentsUseCase(paymentRepository);

const app = createApp({
  createPaymentUseCase,
  getPaymentUseCase,
  listPaymentsUseCase,
  logger,
});

app.listen(port, () => {
  logger.info({ port }, 'HTTP server listening');
});
