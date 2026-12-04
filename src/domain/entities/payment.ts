import { randomUUID } from 'node:crypto';

import { PaymentMethod } from '../enums/payment-method';
import { PaymentStatus } from '../enums/payment-status';
import { InvalidPaymentError } from '../errors/invalid-payment-error';
import { InvalidPaymentStatusTransitionError } from '../errors/invalid-payment-status-transition-error';

const MAX_REFERENCE_LENGTH = 255;
const MAX_PAYMENT_METHOD_ID_LENGTH = 255;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STRIPE_PAYMENT_METHOD_ID_PATTERN = /^pm_[a-zA-Z0-9_]+$/;

export interface CreatePaymentProps {
  idempotencyKey: string;
  amountInCents: number;
  reference: string;
  providerPaymentMethodId: string;
}

export interface PaymentProps {
  id: string;
  idempotencyKey: string;
  amountInCents: number;
  currency: 'BRL';
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  providerPaymentMethodId?: string;
  providerPaymentId?: string;
  failureCode?: string;
  failureMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Payment {
  private constructor(private readonly props: PaymentProps) {}

  static create(input: CreatePaymentProps): Payment {
    const idempotencyKey = input.idempotencyKey.trim();
    const reference = input.reference.trim();
    const providerPaymentMethodId = input.providerPaymentMethodId.trim();

    Payment.validateIdempotencyKey(idempotencyKey);
    Payment.validateAmount(input.amountInCents);
    Payment.validateReference(reference);
    Payment.validateProviderPaymentMethodId(providerPaymentMethodId);

    const now = new Date();

    return new Payment({
      id: randomUUID(),
      idempotencyKey,
      amountInCents: input.amountInCents,
      currency: 'BRL',
      method: PaymentMethod.CARD,
      reference,
      status: PaymentStatus.PENDING,
      providerPaymentMethodId,
      createdAt: now,
      updatedAt: now,
    });
  }

  static restore(props: PaymentProps): Payment {
    Payment.validateIdempotencyKey(props.idempotencyKey);
    Payment.validateAmount(props.amountInCents);
    Payment.validateReference(props.reference);

    if (props.providerPaymentMethodId !== undefined) {
      Payment.validateProviderPaymentMethodId(props.providerPaymentMethodId);
    }

    return new Payment({
      ...props,
      createdAt: new Date(props.createdAt),
      updatedAt: new Date(props.updatedAt),
    });
  }

  attachProviderDetails(providerPaymentId: string): void {
    this.validateProviderPaymentId(providerPaymentId);
    this.props.providerPaymentId = providerPaymentId;
    this.touch();
  }

  markAsApproved(providerPaymentId: string): void {
    this.ensureCanTransitionTo(PaymentStatus.APPROVED);
    this.assignProviderPaymentId(providerPaymentId);
    this.changeStatus(PaymentStatus.APPROVED);
  }

  markAsDeclined(providerPaymentId: string): void {
    this.ensureCanTransitionTo(PaymentStatus.DECLINED);
    this.assignProviderPaymentId(providerPaymentId);
    this.changeStatus(PaymentStatus.DECLINED);
  }

  markAsFailed(
    failureCode: string,
    failureMessage: string,
    providerPaymentId?: string,
  ): void {
    this.ensureCanTransitionTo(PaymentStatus.FAILED);

    if (failureCode.trim().length === 0) {
      throw new InvalidPaymentError('Failure code cannot be empty');
    }

    if (providerPaymentId !== undefined) {
      this.assignProviderPaymentId(providerPaymentId);
    }

    this.props.failureCode = failureCode;
    this.props.failureMessage = failureMessage;
    this.changeStatus(PaymentStatus.FAILED);
  }

  get id(): string {
    return this.props.id;
  }

  get idempotencyKey(): string {
    return this.props.idempotencyKey;
  }

  get amountInCents(): number {
    return this.props.amountInCents;
  }

  get currency(): 'BRL' {
    return this.props.currency;
  }

  get method(): PaymentMethod {
    return this.props.method;
  }

  get reference(): string {
    return this.props.reference;
  }

  get status(): PaymentStatus {
    return this.props.status;
  }

  get providerPaymentMethodId(): string | undefined {
    return this.props.providerPaymentMethodId;
  }

  get providerPaymentId(): string | undefined {
    return this.props.providerPaymentId;
  }

  get failureCode(): string | undefined {
    return this.props.failureCode;
  }

  get failureMessage(): string | undefined {
    return this.props.failureMessage;
  }

  get createdAt(): Date {
    return new Date(this.props.createdAt);
  }

  get updatedAt(): Date {
    return new Date(this.props.updatedAt);
  }

  private static validateAmount(amountInCents: number): void {
    if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
      throw new InvalidPaymentError(
        'Payment amount must be a positive integer',
      );
    }
  }

  private static validateIdempotencyKey(idempotencyKey: string): void {
    if (!UUID_PATTERN.test(idempotencyKey)) {
      throw new InvalidPaymentError(
        'Payment idempotency key must be a valid UUID',
      );
    }
  }

  private static validateReference(reference: string): void {
    if (reference.length === 0) {
      throw new InvalidPaymentError('Payment reference cannot be empty');
    }

    if (reference.length > MAX_REFERENCE_LENGTH) {
      throw new InvalidPaymentError(
        `Payment reference cannot exceed ${MAX_REFERENCE_LENGTH} characters`,
      );
    }
  }

  private static validateProviderPaymentMethodId(
    providerPaymentMethodId: string,
  ): void {
    if (
      providerPaymentMethodId.length > MAX_PAYMENT_METHOD_ID_LENGTH ||
      !STRIPE_PAYMENT_METHOD_ID_PATTERN.test(providerPaymentMethodId)
    ) {
      throw new InvalidPaymentError(
        'Provider payment method id must be a valid Stripe PaymentMethod id',
      );
    }
  }

  private validateProviderPaymentId(providerPaymentId: string): void {
    if (providerPaymentId.trim().length === 0) {
      throw new InvalidPaymentError('Provider payment id cannot be empty');
    }
  }

  private assignProviderPaymentId(providerPaymentId: string): void {
    this.validateProviderPaymentId(providerPaymentId);
    this.props.providerPaymentId = providerPaymentId;
  }

  private ensureCanTransitionTo(nextStatus: PaymentStatus): void {
    if (this.props.status !== PaymentStatus.PENDING) {
      throw new InvalidPaymentStatusTransitionError(
        this.props.status,
        nextStatus,
      );
    }
  }

  private changeStatus(status: PaymentStatus): void {
    this.props.status = status;
    this.touch();
  }

  private touch(): void {
    this.props.updatedAt = new Date();
  }
}
