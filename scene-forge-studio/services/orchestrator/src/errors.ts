/** An answer to the person who asked: its status and words are shown as they are. */
export class HttpError extends Error {
  constructor(readonly statusCode: number, readonly code: string, message: string, readonly more: Record<string, unknown> = {}) { super(message); }
}
/** Why a job's stage stopped. Only `retryable` ones are tried again. The message is shown to the person: no paths, no keys. */
export class StageError extends Error {
  constructor(readonly code: string, message: string, readonly retryable = false, options?: ErrorOptions) { super(message, options); }
}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
