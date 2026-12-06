import { createHash, timingSafeEqual } from 'node:crypto';

import type { NextFunction, Request, RequestHandler, Response } from 'express';

const MIN_API_KEY_LENGTH = 32;
const BEARER_TOKEN_PATTERN = /^Bearer ([^\s]+)$/i;

export function createApiKeyAuth(apiKey: string): RequestHandler {
  if (apiKey.length < MIN_API_KEY_LENGTH) {
    throw new Error(
      `API key must contain at least ${MIN_API_KEY_LENGTH} characters`,
    );
  }

  const expectedApiKeyHash = hashApiKey(apiKey);

  return function apiKeyAuth(
    request: Request,
    response: Response,
    next: NextFunction,
  ): Response | void {
    const providedApiKey = extractBearerToken(request.header('authorization'));

    if (
      providedApiKey === null ||
      !timingSafeEqual(hashApiKey(providedApiKey), expectedApiKeyHash)
    ) {
      response.setHeader(
        'WWW-Authenticate',
        'Bearer realm="payment-orchestrator"',
      );

      return response.status(401).json({
        error: 'unauthorized',
        message: 'Authentication required',
      });
    }

    next();
  };
}

function extractBearerToken(
  authorizationHeader: string | undefined,
): string | null {
  if (authorizationHeader === undefined) {
    return null;
  }

  const match = BEARER_TOKEN_PATTERN.exec(authorizationHeader);

  return match?.[1] ?? null;
}

function hashApiKey(apiKey: string): Buffer {
  return createHash('sha256').update(apiKey).digest();
}
