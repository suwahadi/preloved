"use client";

import { useCallback, useState } from "react";
import { ApiError, isApiError } from "../api/errors";
import { copy } from "../copy";

type ActionState = {
  pending: boolean;
  error: string | null;
  errorCode: string | null;
  fieldErrors: Record<string, string>;
};

const idle: ActionState = { pending: false, error: null, errorCode: null, fieldErrors: {} };

export function useAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>,
  options: { onError?: (error: ApiError) => void } = {},
) {
  const [state, setState] = useState<ActionState>(idle);
  const { onError } = options;

  const run = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      setState({ ...idle, pending: true });
      try {
        const result = await action(...args);
        setState(idle);
        return result;
      } catch (error) {
        const apiError = isApiError(error)
          ? error
          : new ApiError({ code: "UNKNOWN_ERROR", status: 0, message: copy.common.unexpectedError });
        setState({
          pending: false,
          error: apiError.message,
          errorCode: apiError.code,
          fieldErrors: apiError.fieldErrors(),
        });
        onError?.(apiError);
        return undefined;
      }
    },
    [action, onError],
  );

  const reset = useCallback(() => setState(idle), []);

  return { ...state, run, reset };
}
