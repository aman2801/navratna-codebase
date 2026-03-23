/**
 * Structured application error with HTTP status code and error code.
 * Throw this anywhere in route handlers — the global error handler will
 * serialize it correctly instead of returning a generic 500.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
