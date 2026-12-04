import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentNotFoundError } from '../../../../src/application/errors/payment-not-found-error';
import type { PaymentRepository } from '../../../../src/application/ports/payment-repository';
import { GetPaymentUseCase } from '../../../../src/application/use-cases/get-payment';
import { Payment } from '../../../../src/domain/entities/payment';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';

describe('GetPaymentUseCase', () => {
  let paymentRepository: PaymentRepository;
  let sut: GetPaymentUseCase;

  beforeEach(() => {
    paymentRepository = {
      create: vi.fn(),
      update: vi.fn(),
      findById: vi.fn(),
      findByIdempotencyKey: vi.fn(),
    };

    sut = new GetPaymentUseCase(paymentRepository);
  });

  it('returns an existing payment', async () => {
    const createdAt = new Date('2026-12-03T20:00:00.000Z');
    const updatedAt = new Date('2026-12-03T20:00:01.000Z');

    const payment = Payment.restore({
      id: '74dd5f87-b96c-4e4b-8793-b8d67947f044',
      idempotencyKey: '0ac9af1e-d972-4db1-a508-3c33d46faf17',
      amountInCents: 3990,
      currency: 'BRL',
      method: PaymentMethod.PIX,
      reference: 'order-123',
      status: PaymentStatus.APPROVED,
      providerPaymentId: 'payments_123',
      pixCode: 'pix-code-123',
      createdAt,
      updatedAt,
    });

    vi.mocked(paymentRepository.findById).mockResolvedValue(payment);

    const output = await sut.execute({
      id: payment.id,
    });

    expect(paymentRepository.findById).toHaveBeenCalledOnce();
    expect(paymentRepository.findById).toHaveBeenCalledWith(payment.id);

    expect(output).toEqual({
      id: payment.id,
      amountInCents: 3990,
      currency: 'BRL',
      method: PaymentMethod.PIX,
      reference: 'order-123',
      status: PaymentStatus.APPROVED,
      providerPaymentId: 'payments_123',
      pixCode: 'pix-code-123',
      createdAt,
      updatedAt,
    });

    expect(paymentRepository.create).not.toHaveBeenCalled();
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });

  it('throws when the payment does not exist', async () => {
    const paymentId = '74dd5f87-b96c-4e4b-8793-b8d67947f044';

    vi.mocked(paymentRepository.findById).mockResolvedValue(null);

    await expect(
      sut.execute({
        id: paymentId,
      }),
    ).rejects.toMatchObject({
      name: 'PaymentNotFoundError',
      message: `Payment not found: ${paymentId}`,
      paymentId,
    });

    expect(paymentRepository.findById).toHaveBeenCalledWith(paymentId);
    expect(paymentRepository.create).not.toHaveBeenCalled();
    expect(paymentRepository.update).not.toHaveBeenCalled();
  });

  it('creates a payment not found error with its identifier', () => {
    const paymentId = '74dd5f87-b96c-4e4b-8793-b8d67947f044';
    const error = new PaymentNotFoundError(paymentId);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('PaymentNotFoundError');
    expect(error.message).toBe(`Payment not found: ${paymentId}`);
    expect(error.paymentId).toBe(paymentId);
  });
});
