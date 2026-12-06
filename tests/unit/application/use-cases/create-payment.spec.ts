import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IdempotencyConflictError } from '../../../../src/application/errors/idempotency-conflict-error';
import { IdempotencyKeyAlreadyExistsError } from '../../../../src/application/errors/idempotency-key-already-exists-error';
import { PaymentGatewayError } from '../../../../src/application/errors/payment-gateway-error';
import type { PaymentGateway } from '../../../../src/application/ports/payment-gateway';
import type { PaymentRepository } from '../../../../src/application/ports/payment-repository';
import { CreatePaymentUseCase } from '../../../../src/application/use-cases/create-payment';
import { Payment } from '../../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { InvalidPaymentError } from '../../../../src/domain/errors/invalid-payment-error';

const IDEMPOTENCY_KEY = '0ac9af1e-d972-4db1-a508-3c33d46faf17';
const PAYMENT_METHOD_ID = 'pm_card_visa';

describe('CreatePaymentUseCase', () => {
  let paymentRepository: PaymentRepository;
  let paymentGateway: PaymentGateway;
  let sut: CreatePaymentUseCase;

  beforeEach(() => {
    paymentRepository = {
      create: vi.fn(),
      update: vi.fn(),
      findById: vi.fn(),
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
    };

    paymentGateway = {
      createPayment: vi.fn(),
    };

    sut = new CreatePaymentUseCase(paymentRepository, paymentGateway);
  });

  it('creates and persists a pending card payment', async () => {
    vi.mocked(paymentGateway.createPayment).mockResolvedValue({
      providerPaymentId: 'pi_123',
      status: PaymentStatus.PENDING,
    });

    const output = await sut.execute(createInput());

    expect(paymentRepository.findByIdempotencyKey).toHaveBeenCalledWith(
      IDEMPOTENCY_KEY,
    );
    expect(paymentRepository.create).toHaveBeenCalledOnce();

    expect(paymentGateway.createPayment).toHaveBeenCalledWith({
      paymentId: expect.any(String),
      idempotencyKey: IDEMPOTENCY_KEY,
      amountInCents: 3990,
      currency: 'BRL',
      method: PaymentMethod.CARD,
      reference: 'order-123',
      providerPaymentMethodId: PAYMENT_METHOD_ID,
    });

    expect(paymentRepository.update).toHaveBeenCalledOnce();

    expect(output).toMatchObject({
      amountInCents: 3990,
      currency: 'BRL',
      method: PaymentMethod.CARD,
      reference: 'order-123',
      status: PaymentStatus.PENDING,
      providerPaymentId: 'pi_123',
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
        providerPaymentId: 'pi_123',
        status: gatewayStatus,
      });

      const output = await sut.execute(createInput());

      expect(paymentRepository.update).toHaveBeenCalledOnce();
      expect(output.status).toBe(expectedStatus);
      expect(output.providerPaymentId).toBe('pi_123');
    },
  );

  it('returns an existing payment without processing it again', async () => {
    const existingPayment = createPayment();
    existingPayment.attachProviderDetails('pi_123');

    vi.mocked(paymentRepository.findByIdempotencyKey).mockResolvedValue(
      existingPayment,
    );

    const output = await sut.execute(createInput());

    expect(output).toMatchObject({
      id: existingPayment.id,
      amountInCents: 3990,
      reference: 'order-123',
      method: PaymentMethod.CARD,
      providerPaymentId: 'pi_123',
    });

    expect(paymentRepository.create).not.toHaveBeenCalled();
    expect(paymentRepository.update).not.toHaveBeenCalled();
    expect(paymentGateway.createPayment).not.toHaveBeenCalled();
  });

  it('returns the concurrently persisted payment without processing it again', async () => {
    const concurrentPayment = createPayment();
    vi.mocked(paymentRepository.create).mockRejectedValue(
      new IdempotencyKeyAlreadyExistsError(IDEMPOTENCY_KEY),
    );
    vi.mocked(paymentRepository.findByIdempotencyKey)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(concurrentPayment);

    const output = await sut.execute(createInput());

    expect(output.id).toBe(concurrentPayment.id);
    expect(output.status).toBe(PaymentStatus.PENDING);
    expect(paymentRepository.findByIdempotencyKey).toHaveBeenCalledTimes(2);
    expect(paymentGateway.createPayment).not.toHaveBeenCalled();
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });

  it('rejects different data after a concurrent insert', async () => {
    vi.mocked(paymentRepository.create).mockRejectedValue(
      new IdempotencyKeyAlreadyExistsError(IDEMPOTENCY_KEY),
    );
    vi.mocked(paymentRepository.findByIdempotencyKey)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(createPayment());

    await expect(
      sut.execute({ ...createInput(), amountInCents: 4990 }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);

    expect(paymentGateway.createPayment).not.toHaveBeenCalled();
  });

  it('propagates unrelated repository errors', async () => {
    const databaseError = new Error('database unavailable');
    vi.mocked(paymentRepository.create).mockRejectedValue(databaseError);

    await expect(sut.execute(createInput())).rejects.toBe(databaseError);

    expect(paymentRepository.findByIdempotencyKey).toHaveBeenCalledOnce();
    expect(paymentGateway.createPayment).not.toHaveBeenCalled();
  });

  it.each([
    {
      amountInCents: 4990,
      reference: 'order-123',
      providerPaymentMethodId: PAYMENT_METHOD_ID,
    },
    {
      amountInCents: 3990,
      reference: 'another-order',
      providerPaymentMethodId: PAYMENT_METHOD_ID,
    },
    {
      amountInCents: 3990,
      reference: 'order-123',
      providerPaymentMethodId: 'pm_card_mastercard',
    },
  ])(
    'rejects the reuse of a key with different payment data',
    async (differentInput) => {
      vi.mocked(paymentRepository.findByIdempotencyKey).mockResolvedValue(
        createPayment(),
      );

      await expect(
        sut.execute({
          idempotencyKey: IDEMPOTENCY_KEY,
          ...differentInput,
        }),
      ).rejects.toBeInstanceOf(IdempotencyConflictError);

      expect(paymentRepository.create).not.toHaveBeenCalled();
      expect(paymentRepository.update).not.toHaveBeenCalled();
      expect(paymentGateway.createPayment).not.toHaveBeenCalled();
    },
  );

  it('marks the payment as failed when Stripe rejects the request', async () => {
    const gatewayError = new PaymentGatewayError(
      'gateway_unavailable',
      'Unable to reach Stripe gateway',
    );

    vi.mocked(paymentGateway.createPayment).mockRejectedValue(gatewayError);

    await expect(sut.execute(createInput())).rejects.toBe(gatewayError);

    expect(paymentRepository.create).toHaveBeenCalledOnce();
    expect(paymentRepository.update).toHaveBeenCalledOnce();

    const failedPayment = vi.mocked(paymentRepository.update).mock.calls[0]![0];

    expect(failedPayment.status).toBe(PaymentStatus.FAILED);
    expect(failedPayment.failureCode).toBe('gateway_unavailable');
    expect(failedPayment.failureMessage).toBe('Unable to reach Stripe gateway');
  });

  it('does not access external dependencies when the input is invalid', async () => {
    await expect(
      sut.execute({
        ...createInput(),
        amountInCents: 0,
      }),
    ).rejects.toBeInstanceOf(InvalidPaymentError);

    expect(paymentRepository.findByIdempotencyKey).not.toHaveBeenCalled();
    expect(paymentRepository.create).not.toHaveBeenCalled();
    expect(paymentGateway.createPayment).not.toHaveBeenCalled();
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });
});

function createInput() {
  return {
    idempotencyKey: IDEMPOTENCY_KEY,
    amountInCents: 3990,
    reference: ' order-123 ',
    providerPaymentMethodId: PAYMENT_METHOD_ID,
  };
}

function createPayment(): Payment {
  return Payment.create({
    idempotencyKey: IDEMPOTENCY_KEY,
    amountInCents: 3990,
    reference: 'order-123',
    providerPaymentMethodId: PAYMENT_METHOD_ID,
  });
}
