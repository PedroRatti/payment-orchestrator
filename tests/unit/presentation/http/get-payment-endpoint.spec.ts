import type { Server } from 'node:http';

import type { Express } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentNotFoundError } from '../../../../src/application/errors/payment-not-found-error';
import { PaymentMethod } from '../../../../src/domain/enums/payment-method';
import { PaymentStatus } from '../../../../src/domain/enums/payment-status';
import { createApp } from '../../../../src/main/app';
import type { CreatePaymentExecutor } from '../../../../src/presentation/http/controllers/create-payment.controller';
import type { GetPaymentExecutor } from '../../../../src/presentation/http/controllers/get-payment.controller';

interface HttpResult {
    status: number;
    body: unknown;
}

describe('GET /payments/:id', () => {
    let createPaymentUseCase: CreatePaymentExecutor;
    let getPaymentUseCase: GetPaymentExecutor;
    let app: Express;

    beforeEach(() => {
        createPaymentUseCase = {
            execute: vi.fn(),
        };

        getPaymentUseCase = {
            execute: vi.fn(),
        };

        app = createApp({
            createPaymentUseCase,
            getPaymentUseCase,
        });
    });

    it('returns an existing payment', async () => {
        const paymentId = '74dd5f87-b96c-4e4b-8793-b8d67947f044';

        vi.mocked(getPaymentUseCase.execute).mockResolvedValue({
            id: paymentId,
            amountInCents: 3990,
            currency: 'BRL',
            method: PaymentMethod.PIX,
            reference: 'order-123',
            status: PaymentStatus.APPROVED,
            providerPaymentId: 'payments_123',
            pixCode: 'pix-code-123',
            createdAt: new Date('2026-12-03T20:00:00.000Z'),
            updatedAt: new Date('2026-12-03T20:00:01.000Z'),
        });

        const result = await getJson(app, `/payments/${paymentId}`);

        expect(result.status).toBe(200);

        expect(getPaymentUseCase.execute).toHaveBeenCalledWith({
            id: paymentId,
        });

        expect(result.body).toEqual({
            id: paymentId,
            amountInCents: 3990,
            currency: 'BRL',
            method: 'pix',
            reference: 'order-123',
            status: 'approved',
            providerPaymentId: 'payments_123',
            pixCode: 'pix-code-123',
            createdAt: '2026-12-03T20:00:00.000Z',
            updatedAt: '2026-12-03T20:00:01.000Z',
        });
    });

    it('rejects an invalid payment id', async () => {
        const result = await getJson(app, '/payments/invalid-id');

        expect(result.status).toBe(400);
        expect(result.body).toEqual({
            error: 'invalid_payment_id',
            message: 'Payment id must be a valid UUID',
        });

        expect(getPaymentUseCase.execute).not.toHaveBeenCalled();
    });

    it('returns HTTP 404 when the payment does not exist', async () => {
        const paymentId = '74dd5f87-b96c-4e4b-8793-b8d67947f044';

        vi.mocked(getPaymentUseCase.execute).mockRejectedValue(
            new PaymentNotFoundError(paymentId),
        );

        const result = await getJson(app, `/payments/${paymentId}`);

        expect(result.status).toBe(404);
        expect(result.body).toEqual({
            error: 'payment_not_found',
            message: `Payment not found: ${paymentId}`,
        });
    });

    it('maps an unexpected error to HTTP 500', async () => {
        const paymentId = '74dd5f87-b96c-4e4b-8793-b8d67947f044';

        vi.mocked(getPaymentUseCase.execute).mockRejectedValue(
            new Error('Database unavailable'),
        );

        const result = await getJson(app, `/payments/${paymentId}`);

        expect(result.status).toBe(500);
        expect(result.body).toEqual({
            error: 'internal_server_error',
            message: 'An unexpected error occurred',
        });
    });
});

async function getJson(app: Express, path: string): Promise<HttpResult> {
    const server = await startServer(app);

    try {
        const address = server.address();

        if (address === null || typeof address === 'string') {
            throw new Error('Unable to determine HTTP server address');
        }

        const response = await fetch(`http://127.0.0.1:${address.port}${path}`);

        return {
            status: response.status,
            body: await response.json(),
        };
    } finally {
        await closeServer(server);
    }
}

async function startServer(app: Express): Promise<Server> {
    return await new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1');

        server.once('listening', () => {
            resolve(server);
        });

        server.once('error', reject);
    });
}

async function closeServer(server: Server): Promise<void> {
    await new Promise<void>((resolve, reject) => {
        server.close((error) => {
            if (error !== undefined) {
                reject(error);
                return;
            }

            resolve();
        });
    });
}
