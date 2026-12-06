export class IdempotencyKeyAlreadyExistsError extends Error {
  constructor(public readonly idempotencyKey: string) {
    super(`Idempotency key already exists: ${idempotencyKey}`);
    this.name = 'IdempotencyKeyAlreadyExistsError';
  }
}
