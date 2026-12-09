"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { ApiError, isApiError } from "../api/errors";
import { copy } from "../copy";

type ActionState = {
  pending: boolean;
  error: string | null;
  errorCode: string | null;
  fieldErrors: Record<string, string>;
};

const idle: ActionState = { pending: false, error: null, errorCode: null, fieldErrors: {} };

type ActionOptions<TResult> = {
  onError?: (error: ApiError) => void;
  successToast?: string | ((result: TResult) => string | null);
  errorToast?: boolean | "unlessFieldErrors";
};

export function useAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>,
  options: ActionOptions<TResult> = {},
) {
  const [state, setState] = useState<ActionState>(idle);
  const toast = useToast();
  const { onError, successToast, errorToast = false } = options;

  const run = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      setState({ ...idle, pending: true });
      try {
        const result = await action(...args);
        setState(idle);
        const message = typeof successToast === "function" ? successToast(result) : successToast;
        if (message) toast.success(message);
        return result;
      } catch (error) {
        const apiError = isApiError(error)
          ? error
          : new ApiError({ code: "UNKNOWN_ERROR", status: 0, message: copy.common.unexpectedError });
        const fieldErrors = apiError.fieldErrors();
        setState({ pending: false, error: apiError.message, errorCode: apiError.code, fieldErrors });
        const hasFieldErrors = Object.keys(fieldErrors).length > 0;
        if (errorToast === true || (errorToast === "unlessFieldErrors" && !hasFieldErrors)) {
          toast.error(apiError.message);
        }
        onError?.(apiError);
        return undefined;
      }
    },
    [action, onError, successToast, errorToast, toast],
  );

  const reset = useCallback(() => setState(idle), []);

  return { ...state, run, reset };
}
