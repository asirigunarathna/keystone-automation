/** Single error type for framework failures; `code` is stable and safe to assert on. */
export class FrameworkError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = 'FrameworkError';
  }
}
