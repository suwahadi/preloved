import type { ClientResponse } from "hono/client";
import { copy } from "../copy";

export type ApiErrorDetail = { field: string; message: string };

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: ApiErrorDetail[];
  readonly requestId: string | null;

  constructor(input: {
    code: string;
    status: number;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string | null;
  }) {
    super(input.message);
    this.code = input.code;
    this.status = input.status;
    this.details = input.details ?? [];
    this.requestId = input.requestId ?? null;
  }

  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const detail of this.details) {
      if (!(detail.field in result)) result[detail.field] = detail.message;
    }
    return result;
  }
}

type ErrorEnvelope = {
  error?: { code?: string; message?: string; details?: ApiErrorDetail[]; request_id?: string };
};

export async function errorFromResponse(response: Response): Promise<ApiError> {
  let body: ErrorEnvelope = {};
  try {
    body = (await response.json()) as ErrorEnvelope;
  } catch {
    body = {};
  }
  return new ApiError({
    code: body.error?.code ?? (response.status >= 500 ? "INTERNAL_ERROR" : "UNKNOWN_ERROR"),
    status: response.status,
    message: body.error?.message ?? copy.common.unexpectedError,
    details: body.error?.details ?? [],
    requestId: body.error?.request_id ?? response.headers.get("x-request-id"),
  });
}

export function networkError(): ApiError {
  return new ApiError({ code: "NETWORK_ERROR", status: 0, message: copy.common.networkError });
}

type SuccessStatus = 200 | 201;

export type SuccessBody<R> =
  R extends ClientResponse<infer T, infer S, infer _F> ? (S extends SuccessStatus ? T : never) : never;

export async function unwrap<R extends ClientResponse<unknown, number, string>>(
  request: Promise<R>,
): Promise<SuccessBody<R>> {
  let response: R;
  try {
    response = await request;
  } catch {
    throw networkError();
  }
  if (!response.ok) throw await errorFromResponse(response as unknown as Response);
  return (await response.json()) as SuccessBody<R>;
}

export async function expectOk(request: Promise<ClientResponse<unknown, number, string>>): Promise<true> {
  let response: ClientResponse<unknown, number, string>;
  try {
    response = await request;
  } catch {
    throw networkError();
  }
  if (!response.ok) throw await errorFromResponse(response as unknown as Response);
  return true;
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
