export class IdempotencyConflictError extends Error {
  constructor(public readonly idempotencyKey: string) {
    super('Idempotency key was already used with different payment data');
    this.name = 'IdempotencyConflictError';
  }
}
