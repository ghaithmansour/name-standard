/** Errors the API layer maps to HTTP statuses (see src/server/http.ts). */

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotCertifiableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotCertifiableError";
  }
}
