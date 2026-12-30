import { APICallError } from "ai";

/** What went wrong at the gateway, found on the error itself or on what caused it. */
export function refusal(error: unknown): number | undefined {
  for (let e = error, i = 0; e && i < 4; e = (e as Error).cause, i++) {
    if (APICallError.isInstance(e)) return e.statusCode;
    const { statusCode } = e as { statusCode?: unknown };
    if (typeof statusCode === "number") return statusCode;
  }
}
