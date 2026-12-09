import { type ApiErrorBody, errorMessages } from "@preloved/shared";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";
import { zodIssuesToDetails } from "../lib/openapi";
import { captureException } from "../lib/sentry";
import type { AppEnv } from "../types";

function toBody(error: AppError, requestId: string): ApiErrorBody {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
      request_id: requestId,
    },
  };
}

export function handleError(error: Error, c: Context<AppEnv>): Response {
  const requestId = c.get("requestId") ?? "unknown";
  let appError: AppError;
  if (error instanceof AppError) {
    appError = error;
  } else if (error instanceof ZodError) {
    appError = new AppError("VALIDATION_ERROR", 422, { details: zodIssuesToDetails(error) });
  } else if (error instanceof HTTPException) {
    if (error.status === 413) {
      appError = new AppError("FILE_TOO_LARGE", 413);
    } else if (error.status === 401) {
      appError = new AppError("UNAUTHENTICATED", 401);
    } else if (error.status === 415) {
      appError = new AppError("UNSUPPORTED_FILE_TYPE", 415);
    } else if (error.status >= 400 && error.status < 500) {
      appError = new AppError("VALIDATION_ERROR", error.status === 400 ? 400 : 422, {
        message: errorMessages.VALIDATION_ERROR,
      });
    } else {
      appError = new AppError("INTERNAL_ERROR", 500);
    }
  } else {
    logger.error("unhandled_error", {
      request_id: requestId,
      path: c.req.path,
      method: c.req.method,
      error: error.message,
      stack: error.stack,
    });
    captureException(error, { request_id: requestId, path: c.req.path });
    appError = new AppError("INTERNAL_ERROR", 500);
  }
  if (appError.headers) {
    for (const [name, value] of Object.entries(appError.headers)) c.header(name, value);
  }
  c.header("Cache-Control", "private, no-store");
  return c.json(toBody(appError, requestId), appError.status);
}

export function handleNotFound(c: Context<AppEnv>): Response {
  return handleError(new AppError("NOT_FOUND", 404), c);
}
