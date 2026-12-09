import { type ApiErrorDetail, type ErrorCode, errorMessages } from "@preloved/shared";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: ContentfulStatusCode;
  readonly details?: ApiErrorDetail[];
  readonly headers?: Record<string, string>;

  constructor(
    code: ErrorCode,
    status: ContentfulStatusCode,
    options: { message?: string; details?: ApiErrorDetail[]; headers?: Record<string, string> } = {},
  ) {
    super(options.message ?? errorMessages[code]);
    this.code = code;
    this.status = status;
    if (options.details) this.details = options.details;
    if (options.headers) this.headers = options.headers;
  }
}

export const badRequest = (code: ErrorCode, message?: string) =>
  new AppError(code, 400, message ? { message } : {});
export const unauthenticated = () => new AppError("UNAUTHENTICATED", 401);
export const forbidden = (code: ErrorCode = "FORBIDDEN", message?: string) =>
  new AppError(code, 403, message ? { message } : {});
export const notFound = (message?: string) => new AppError("NOT_FOUND", 404, message ? { message } : {});
export const conflict = (code: ErrorCode, message?: string) =>
  new AppError(code, 409, message ? { message } : {});
export const unprocessable = (code: ErrorCode, message?: string, details?: ApiErrorDetail[]) =>
  new AppError(code, 422, { ...(message ? { message } : {}), ...(details ? { details } : {}) });
export const validationError = (details: ApiErrorDetail[]) =>
  new AppError("VALIDATION_ERROR", 422, { details });
export const fieldError = (field: string, message: string) => validationError([{ field, message }]);
export const tooManyRequests = (retryAfterSeconds: number, code: ErrorCode = "RATE_LIMITED") =>
  new AppError(code, 429, { headers: { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) } });
export const invalidTransition = () => new AppError("INVALID_STATE_TRANSITION", 409);
