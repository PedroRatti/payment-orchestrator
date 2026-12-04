import { InvalidPaymentHistoryQueryError } from '../errors/invalid-payment-history-query-error';
import type {
  FindPaymentsInput,
  PaymentHistoryRepository,
} from '../ports/payment-history-repository';
import type { Payment } from '../../domain/entities/payment';
import { PaymentMethod } from '../../domain/enums/payment-method';
import { PaymentStatus } from '../../domain/enums/payment-status';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export interface ListPaymentsInput {
  page?: number;
  limit?: number;
  status?: PaymentStatus;
  reference?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

export interface ListPaymentItem {
  id: string;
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

export interface ListPaymentsOutput {
  data: ListPaymentItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class ListPaymentsUseCase {
  constructor(
    private readonly paymentHistoryRepository: PaymentHistoryRepository,
  ) {}

  async execute(input: ListPaymentsInput = {}): Promise<ListPaymentsOutput> {
    const page = input.page ?? DEFAULT_PAGE;
    const limit = input.limit ?? DEFAULT_LIMIT;
    const reference = input.reference?.trim();

    this.validatePage(page);
    this.validateLimit(limit);
    this.validateReference(reference);
    this.validateDate('createdFrom', input.createdFrom);
    this.validateDate('createdTo', input.createdTo);
    this.validatePeriod(input.createdFrom, input.createdTo);

    const repositoryInput: FindPaymentsInput = {
      page,
      limit,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(reference !== undefined ? { reference } : {}),
      ...(input.createdFrom !== undefined
        ? { createdFrom: input.createdFrom }
        : {}),
      ...(input.createdTo !== undefined ? { createdTo: input.createdTo } : {}),
    };

    const result =
      await this.paymentHistoryRepository.findMany(repositoryInput);

    return {
      data: result.payments.map((payment) => this.toItem(payment)),
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    };
  }

  private validatePage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new InvalidPaymentHistoryQueryError(
        'Page must be a positive integer',
      );
    }
  }

  private validateLimit(limit: number): void {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      throw new InvalidPaymentHistoryQueryError(
        `Limit must be an integer between 1 and ${MAX_LIMIT}`,
      );
    }
  }

  private validateReference(reference: string | undefined): void {
    if (reference !== undefined && reference.length === 0) {
      throw new InvalidPaymentHistoryQueryError('Reference cannot be empty');
    }
  }

  private validateDate(name: string, date: Date | undefined): void {
    if (date !== undefined && Number.isNaN(date.getTime())) {
      throw new InvalidPaymentHistoryQueryError(`${name} must be a valid date`);
    }
  }

  private validatePeriod(
    createdFrom: Date | undefined,
    createdTo: Date | undefined,
  ): void {
    if (
      createdFrom !== undefined &&
      createdTo !== undefined &&
      createdFrom.getTime() > createdTo.getTime()
    ) {
      throw new InvalidPaymentHistoryQueryError(
        'createdFrom cannot be later than createdTo',
      );
    }
  }

  private toItem(payment: Payment): ListPaymentItem {
    return {
      id: payment.id,
      amountInCents: payment.amountInCents,
      currency: payment.currency,
      method: payment.method,
      reference: payment.reference,
      status: payment.status,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      ...(payment.providerPaymentId !== undefined
        ? { providerPaymentId: payment.providerPaymentId }
        : {}),
      ...(payment.pixCode !== undefined ? { pixCode: payment.pixCode } : {}),
      ...(payment.failureCode !== undefined
        ? { failureCode: payment.failureCode }
        : {}),
      ...(payment.failureMessage !== undefined
        ? { failureMessage: payment.failureMessage }
        : {}),
    };
  }
}
