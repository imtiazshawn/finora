/** Errors safe to show to the user. Anything else is reported as a generic failure. */
export class AppError extends Error {
  constructor(message: string, public code: "NOT_FOUND" | "INVALID" | "DUPLICATE" | "CONFLICT" = "INVALID") {
    super(message);
    this.name = "AppError";
  }
}

export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again.") {
  return e instanceof AppError ? e.message : fallback;
}
