import type { Request, Response } from 'express';

import { InvalidPaymentHistoryQueryError } from '../../../application/errors/invalid-payment-history-query-error';
import type {
  ListPaymentsInput,
  ListPaymentsOutput,
} from '../../../application/use-cases/list-payments';
import { PaymentStatus } from '../../../domain/enums/payment-status';

export interface ListPaymentsExecutor {
  execute(input?: ListPaymentsInput): Promise<ListPaymentsOutput>;
}

export class ListPaymentsController {
  constructor(private readonly listPaymentsUseCase: ListPaymentsExecutor) {}

  handle = async (request: Request, response: Response): Promise<Response> => {
    const page = this.parseOptionalNumber(request.query.page, 'page');
    const limit = this.parseOptionalNumber(request.query.limit, 'limit');
    const status = this.parseOptionalStatus(request.query.status);
    const reference = this.parseOptionalString(
      request.query.reference,
      'reference',
    );
    const createdFrom = this.parseOptionalDate(
      request.query.createdFrom,
      'createdFrom',
    );
    const createdTo = this.parseOptionalDate(
      request.query.createdTo,
      'createdTo',
    );

    const input: ListPaymentsInput = {
      ...(page !== undefined ? { page } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(reference !== undefined ? { reference } : {}),
      ...(createdFrom !== undefined ? { createdFrom } : {}),
      ...(createdTo !== undefined ? { createdTo } : {}),
    };

    const result = await this.listPaymentsUseCase.execute(input);

    return response.status(200).json(result);
  };

  private parseOptionalNumber(
    value: unknown,
    name: string,
  ): number | undefined {
    const stringValue = this.parseOptionalString(value, name);

    if (stringValue === undefined) {
      return undefined;
    }

    const numberValue = Number(stringValue);

    if (!Number.isFinite(numberValue)) {
      throw new InvalidPaymentHistoryQueryError(
        `${name} must be a valid number`,
      );
    }

    return numberValue;
  }

  private parseOptionalStatus(value: unknown): PaymentStatus | undefined {
    const stringValue = this.parseOptionalString(value, 'status');

    if (stringValue === undefined) {
      return undefined;
    }

    switch (stringValue) {
      case PaymentStatus.PENDING:
        return PaymentStatus.PENDING;
      case PaymentStatus.APPROVED:
        return PaymentStatus.APPROVED;
      case PaymentStatus.DECLINED:
        return PaymentStatus.DECLINED;
      case PaymentStatus.FAILED:
        return PaymentStatus.FAILED;
      default:
        throw new InvalidPaymentHistoryQueryError(
          'Status must be one of: pending, approved, declined, failed',
        );
    }
  }

  private parseOptionalDate(value: unknown, name: string): Date | undefined {
    const stringValue = this.parseOptionalString(value, name);

    if (stringValue === undefined) {
      return undefined;
    }

    return new Date(stringValue);
  }

  private parseOptionalString(
    value: unknown,
    name: string,
  ): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (typeof value !== 'string') {
      throw new InvalidPaymentHistoryQueryError(
        `${name} must be provided only once`,
      );
    }

    return value;
  }
}
