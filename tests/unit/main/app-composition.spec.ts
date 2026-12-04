import { describe, expect, it, vi } from 'vitest';

import type { PaymentWebhookVerifier } from '../../../src/application/ports/payment-webhook-verifier';
import { createApp } from '../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../src/presentation/http/controllers/get-payment.controller';
import type { ListPaymentsExecutor } from '../../../src/presentation/http/controllers/list-payments.controller';
import type { ProcessPaymentWebhookExecutor } from '../../../src/presentation/http/controllers/stripe-webhook.controller';

describe('createApp', () => {
  it('rejects a webhook verifier without its use case', () => {
    const paymentWebhookVerifier: PaymentWebhookVerifier = {
      verify: vi.fn(),
    };

    expect(() =>
      createApp({
        ...createRequiredDependencies(),
        paymentWebhookVerifier,
      }),
    ).toThrow(
      'Stripe webhook verifier and use case must be configured together',
    );
  });

  it('rejects a webhook use case without its verifier', () => {
    const processPaymentWebhookUseCase: ProcessPaymentWebhookExecutor = {
      execute: vi.fn(),
    };

    expect(() =>
      createApp({
        ...createRequiredDependencies(),
        processPaymentWebhookUseCase,
      }),
    ).toThrow(
      'Stripe webhook verifier and use case must be configured together',
    );
  });

  it('accepts the complete webhook configuration', () => {
    const paymentWebhookVerifier: PaymentWebhookVerifier = {
      verify: vi.fn(),
    };

    const processPaymentWebhookUseCase: ProcessPaymentWebhookExecutor = {
      execute: vi.fn(),
    };

    expect(() =>
      createApp({
        ...createRequiredDependencies(),
        paymentWebhookVerifier,
        processPaymentWebhookUseCase,
      }),
    ).not.toThrow();
  });
});

function createRequiredDependencies(): {
  createPaymentUseCase: CreatePaymentExecutor;
  getPaymentUseCase: GetPaymentExecutor;
  listPaymentsUseCase: ListPaymentsExecutor;
} {
  return {
    createPaymentUseCase: {
      execute: vi.fn(),
    },
    getPaymentUseCase: {
      execute: vi.fn(),
    },
    listPaymentsUseCase: {
      execute: vi.fn(),
    },
  };
}
