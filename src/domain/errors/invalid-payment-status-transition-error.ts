import type { PaymentStatus } from '../enums/payment-status';

export class InvalidPaymentStatusTransitionError extends Error {
  constructor(currentStatus: PaymentStatus, nextStatus: PaymentStatus) {
    super(`Cannot transition payment from ${currentStatus} to ${nextStatus}`);

    this.name = 'InvalidPaymentStatusTransitionError';
  }
}
