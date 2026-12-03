import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentGatewayError } from '../../../../src/application/errors/payment-gateway-error';
import type { CreateGatewayPaymentInput } from '../../../../src/application/ports/payment-gateway';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { JuntosSeFazPaymentGateway } from '../../../../src/infrastructure/gateways/juntos-se-faz/juntos-se-faz-payment-gateway';

describe('JuntosSeFazPaymentGateway', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const paymentInput: CreateGatewayPaymentInput = {
    amountInCents: 3990,
    currency: 'BRL',
    method: PaymentMethod.PIX,
    reference: 'order-123',
  };

  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('creates a payment and maps the gateway response', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'payments_123',
          status: 'pending',
          pix_code: 'pix-code-123',
        }),
        {
          status: 201,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    const gateway = new JuntosSeFazPaymentGateway({
      token: 'test-token',
      baseUrl: 'https://gateway.example/',
      fetchImplementation: fetchMock,
    });

    const output = await gateway.createPayment(paymentInput);

    expect(fetchMock).toHaveBeenCalledWith('https://gateway.example/payments', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 39.9,
        currency: 'BRL',
        method: 'pix',
        reference: 'order-123',
      }),
    });

    expect(output).toEqual({
      providerPaymentId: 'payments_123',
      status: PaymentStatus.PENDING,
      pixCode: 'pix-code-123',
    });
  });

  it('maps an HTTP error returned by the gateway', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'invalid_token',
        }),
        {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    const gateway = new JuntosSeFazPaymentGateway({
      token: 'invalid-token',
      fetchImplementation: fetchMock,
    });

    await expect(gateway.createPayment(paymentInput)).rejects.toMatchObject({
      name: 'PaymentGatewayError',
      code: 'invalid_token',
      statusCode: 401,
    });
  });

  it('maps a network failure to a gateway unavailable error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network unavailable'));

    const gateway = new JuntosSeFazPaymentGateway({
      token: 'test-token',
      fetchImplementation: fetchMock,
    });

    await expect(gateway.createPayment(paymentInput)).rejects.toMatchObject({
      name: 'PaymentGatewayError',
      code: 'gateway_unavailable',
    });
  });

  it('rejects an invalid successful response', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'pending',
        }),
        {
          status: 201,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    const gateway = new JuntosSeFazPaymentGateway({
      token: 'test-token',
      fetchImplementation: fetchMock,
    });

    await expect(gateway.createPayment(paymentInput)).rejects.toMatchObject({
      name: 'PaymentGatewayError',
      code: 'invalid_gateway_response',
      statusCode: 201,
    });
  });

  it('requires an authentication token', () => {
    expect(
      () =>
        new JuntosSeFazPaymentGateway({
          token: '   ',
          fetchImplementation: fetchMock,
        }),
    ).toThrow(PaymentGatewayError);
  });
});
