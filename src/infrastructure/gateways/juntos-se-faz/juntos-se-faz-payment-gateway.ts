import { PaymentGatewayError } from '../../../application/errors/payment-gateway-error';
import type {
  CreateGatewayPaymentInput,
  CreateGatewayPaymentOutput,
  PaymentGateway,
} from '../../../application/ports/payment-gateway';
import { PaymentStatus } from '../../../domain/enums/payment-status';

const DEFAULT_BASE_URL = 'https://www.juntosefaz.com.br/gateway/api/v1';

type FetchImplementation = typeof fetch;

export interface JuntosSeFazPaymentGatewayOptions {
  token: string;
  baseUrl?: string;
  fetchImplementation?: FetchImplementation;
}

export class JuntosSeFazPaymentGateway implements PaymentGateway {
  private readonly token: string;
  private readonly baseUrl: string;
  private readonly fetchImplementation: FetchImplementation;

  constructor(options: JuntosSeFazPaymentGatewayOptions) {
    const token = options.token.trim();
    const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL)
      .trim()
      .replace(/\/+$/, '');

    if (token.length === 0) {
      throw new PaymentGatewayError(
        'missing_gateway_token',
        'Juntos Se Faz gateway token is required',
      );
    }

    if (baseUrl.length === 0) {
      throw new PaymentGatewayError(
        'missing_gateway_base_url',
        'Juntos Se Faz gateway base URL is required',
      );
    }

    this.token = token;
    this.baseUrl = baseUrl;
    this.fetchImplementation = options.fetchImplementation ?? fetch;
  }

  async createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<CreateGatewayPaymentOutput> {
    let response: Response;

    try {
      response = await this.fetchImplementation(`${this.baseUrl}/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amountInCents / 100,
          currency: input.currency,
          method: input.method,
          reference: input.reference,
        }),
      });
    } catch {
      throw new PaymentGatewayError(
        'gateway_unavailable',
        'Unable to reach Juntos Se Faz gateway',
      );
    }

    const responseBody = await this.readResponseBody(response);

    if (!response.ok) {
      throw this.createRequestError(response, responseBody);
    }

    return this.toOutput(responseBody, response.status);
  }

  private async readResponseBody(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  private createRequestError(
    response: Response,
    responseBody: unknown,
  ): PaymentGatewayError {
    const code =
      this.isRecord(responseBody) && typeof responseBody.error === 'string'
        ? responseBody.error
        : 'gateway_request_failed';

    return new PaymentGatewayError(
      code,
      `Juntos Se Faz gateway request failed with status ${response.status}`,
      response.status,
    );
  }

  private toOutput(
    responseBody: unknown,
    statusCode: number,
  ): CreateGatewayPaymentOutput {
    if (
      !this.isRecord(responseBody) ||
      typeof responseBody.id !== 'string' ||
      responseBody.id.trim().length === 0 ||
      typeof responseBody.status !== 'string'
    ) {
      throw new PaymentGatewayError(
        'invalid_gateway_response',
        'Juntos Se Faz gateway returned an invalid response',
        statusCode,
      );
    }

    const output: CreateGatewayPaymentOutput = {
      providerPaymentId: responseBody.id,
      status: this.toPaymentStatus(responseBody.status, statusCode),
    };

    if (typeof responseBody.pix_code === 'string') {
      return {
        ...output,
        pixCode: responseBody.pix_code,
      };
    }

    return output;
  }

  private toPaymentStatus(status: string, statusCode: number): PaymentStatus {
    switch (status) {
      case PaymentStatus.PENDING:
        return PaymentStatus.PENDING;
      case PaymentStatus.APPROVED:
        return PaymentStatus.APPROVED;
      case PaymentStatus.DECLINED:
        return PaymentStatus.DECLINED;
      case PaymentStatus.FAILED:
        return PaymentStatus.FAILED;
      default:
        throw new PaymentGatewayError(
          'invalid_gateway_response',
          `Unsupported payment status returned by gateway: ${status}`,
          statusCode,
        );
    }
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
