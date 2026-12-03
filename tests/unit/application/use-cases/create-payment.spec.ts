import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentGatewayError } from '../../../../src/application/errors/payment-gateway-error';
import type { PaymentGateway } from '../../../../src/application/ports/payment-gateway';
import type { PaymentRepository } from '../../../../src/application/ports/payment-repository';
import { CreatePaymentUseCase } from '../../../../src/application/use-cases/create-payment';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { InvalidPaymentError } from '../../../../src/domain/errors/invalid-payment-error';

describe('CreatePaymentUseCase', () => {
  let paymentRepository: PaymentRepository;
  let paymentGateway: PaymentGateway;
  let sut: CreatePaymentUseCase;

  beforeEach(() => {
    paymentRepository = {
      create: vi.fn(),
      update: vi.fn(),
      findById: vi.fn(),
    };

    paymentGateway = {
      createPayment: vi.fn(),
    };

    sut = new CreatePaymentUseCase(paymentRepository, paymentGateway);
  });

  it('creates and persists a pending Pix payment', async () => {
    vi.mocked(paymentGateway.createPayment).mockResolvedValue({
      providerPaymentId: 'payments_123',
      status: PaymentStatus.PENDING,
      pixCode: 'pix-code-123',
    });

    const output = await sut.execute({
      amountInCents: 3990,
      reference: ' order-123 ',
    });

    expect(paymentRepository.create).toHaveBeenCalledOnce();

    expect(paymentGateway.createPayment).toHaveBeenCalledWith({
      amountInCents: 3990,
      currency: 'BRL',
      method: 'pix',
      reference: 'order-123',
    });

    expect(paymentRepository.update).toHaveBeenCalledOnce();

    expect(output).toMatchObject({
      amountInCents: 3990,
      currency: 'BRL',
      method: 'pix',
      reference: 'order-123',
      status: PaymentStatus.PENDING,
      providerPaymentId: 'payments_123',
      pixCode: 'pix-code-123',
    });
  });

  it.each([
    {
      gatewayStatus: PaymentStatus.APPROVED,
      expectedStatus: PaymentStatus.APPROVED,
    },
    {
      gatewayStatus: PaymentStatus.DECLINED,
      expectedStatus: PaymentStatus.DECLINED,
    },
    {
      gatewayStatus: PaymentStatus.FAILED,
      expectedStatus: PaymentStatus.FAILED,
    },
  ])(
    'persists a payment returned as $gatewayStatus',
    async ({ gatewayStatus, expectedStatus }) => {
      vi.mocked(paymentGateway.createPayment).mockResolvedValue({
        providerPaymentId: 'payments_123',
        status: gatewayStatus,
      });

      const output = await sut.execute({
        amountInCents: 3990,
        reference: 'order-123',
      });

      expect(paymentRepository.update).toHaveBeenCalledOnce();
      expect(output.status).toBe(expectedStatus);
      expect(output.providerPaymentId).toBe('payments_123');
    },
  );

  it('marks the payment as failed when the gateway rejects the request', async () => {
    const gatewayError = new PaymentGatewayError(
      'gateway_unavailable',
      'Unable to reach Juntos Se Faz gateway',
    );

    vi.mocked(paymentGateway.createPayment).mockRejectedValue(gatewayError);

    await expect(
      sut.execute({
        amountInCents: 3990,
        reference: 'order-123',
      }),
    ).rejects.toBe(gatewayError);

    expect(paymentRepository.create).toHaveBeenCalledOnce();
    expect(paymentRepository.update).toHaveBeenCalledOnce();

    const failedPayment = vi.mocked(paymentRepository.update).mock.calls[0]![0];

    expect(failedPayment.status).toBe(PaymentStatus.FAILED);
    expect(failedPayment.failureCode).toBe('gateway_unavailable');
    expect(failedPayment.failureMessage).toBe(
      'Unable to reach Juntos Se Faz gateway',
    );
  });

  it('does not access external dependencies when the input is invalid', async () => {
    await expect(
      sut.execute({
        amountInCents: 0,
        reference: 'order-123',
      }),
    ).rejects.toBeInstanceOf(InvalidPaymentError);

    expect(paymentRepository.create).not.toHaveBeenCalled();
    expect(paymentGateway.createPayment).not.toHaveBeenCalled();
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });
});
