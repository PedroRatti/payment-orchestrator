import pino from 'pino';

const DEFAULT_LOG_LEVEL = process.env.NODE_ENV === 'test' ? 'silent' : 'info';

export const logger = pino({
  name: 'payment-orchestrator',
  level: process.env.LOG_LEVEL ?? DEFAULT_LOG_LEVEL,
  redact: {
    paths: [
      'authorization',
      'cookie',
      'idempotencyKey',
      'headers.authorization',
      'headers.cookie',
      'headers["idempotency-key"]',
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["idempotency-key"]',
    ],
    censor: '[REDACTED]',
  },
});
