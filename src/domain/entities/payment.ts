import { randomUUID } from 'node:crypto';

import { PaymentMethod } from '../enums/payment-method';
import { PaymentStatus } from '../enums/payment-status';
import { InvalidPaymentError } from '../errors/invalid-payment-error';
import { InvalidPaymentStatusTransitionError } from '../errors/invalid-payment-status-transition-error';

const MAX_REFERENCE_LENGTH = 255;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CreatePaymentProps {
  idempotencyKey: string;
  amountInCents: number;
  reference: string;
}

export interface PaymentProps {
  id: string;
  idempotencyKey: string;
  amountInCents: number;
  currency: 'BRL';
  method: PaymentMethod;
  reference: string;
  status: PaymentStatus;
  providerPaymentId?: string;
  pixCode?: string;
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

    Payment.validateIdempotencyKey(idempotencyKey);
    Payment.validateAmount(input.amountInCents);
    Payment.validateReference(reference);

    const now = new Date();

    return new Payment({
      id: randomUUID(),
      idempotencyKey,
      amountInCents: input.amountInCents,
      currency: 'BRL',
      method: PaymentMethod.PIX,
      reference,
      status: PaymentStatus.PENDING,
      createdAt: now,
      updatedAt: now,
    });
  }

  static restore(props: PaymentProps): Payment {
    Payment.validateIdempotencyKey(props.idempotencyKey);
    Payment.validateAmount(props.amountInCents);
    Payment.validateReference(props.reference);

    return new Payment({
      ...props,
      createdAt: new Date(props.createdAt),
      updatedAt: new Date(props.updatedAt),
    });
  }

  attachProviderDetails(providerPaymentId: string, pixCode?: string): void {
    this.validateProviderPaymentId(providerPaymentId);

    this.props.providerPaymentId = providerPaymentId;

    if (pixCode !== undefined) {
      this.props.pixCode = pixCode;
    }

    this.touch();
  }

  markAsApproved(providerPaymentId: string, pixCode?: string): void {
    this.ensureCanTransitionTo(PaymentStatus.APPROVED);
    this.assignProviderDetails(providerPaymentId, pixCode);
    this.changeStatus(PaymentStatus.APPROVED);
  }

  markAsDeclined(providerPaymentId: string): void {
    this.ensureCanTransitionTo(PaymentStatus.DECLINED);
    this.assignProviderDetails(providerPaymentId);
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
      this.assignProviderDetails(providerPaymentId);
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

  get providerPaymentId(): string | undefined {
    return this.props.providerPaymentId;
  }

  get pixCode(): string | undefined {
    return this.props.pixCode;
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

  private validateProviderPaymentId(providerPaymentId: string): void {
    if (providerPaymentId.trim().length === 0) {
      throw new InvalidPaymentError('Provider payment id cannot be empty');
    }
  }

  private assignProviderDetails(
    providerPaymentId: string,
    pixCode?: string,
  ): void {
    this.validateProviderPaymentId(providerPaymentId);
    this.props.providerPaymentId = providerPaymentId;

    if (pixCode !== undefined) {
      this.props.pixCode = pixCode;
    }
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
