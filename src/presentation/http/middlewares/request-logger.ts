import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

import type { NextFunction, Request, Response } from 'express';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface HttpLogger {
  child(bindings: Record<string, unknown>): HttpLogger;
  info(bindings: Record<string, unknown>, message: string): void;
  error(bindings: Record<string, unknown>, message: string): void;
}

export function createRequestLogger(logger: HttpLogger) {
  return function requestLogger(
    request: Request,
    response: Response,
    next: NextFunction,
  ): void {
    const requestId = resolveRequestId(request.header('x-request-id'));
    const requestLogger = logger.child({ requestId });
    const startedAt = performance.now();

    response.setHeader('X-Request-Id', requestId);
    response.locals.logger = requestLogger;

    response.once('finish', () => {
      requestLogger.info(
        {
          http: {
            request: {
              method: request.method,
              path: getRequestPath(request),
            },
            response: {
              statusCode: response.statusCode,
            },
          },
          responseTimeMs: getElapsedMilliseconds(startedAt),
        },
        'HTTP request completed',
      );
    });

    next();
  };
}

function resolveRequestId(headerValue: string | undefined): string {
  if (headerValue !== undefined && UUID_PATTERN.test(headerValue)) {
    return headerValue;
  }

  return randomUUID();
}

function getRequestPath(request: Request): string {
  const [path] = request.originalUrl.split('?');

  return path ?? request.path;
}

function getElapsedMilliseconds(startedAt: number): number {
  return Math.round((performance.now() - startedAt) * 100) / 100;
}
