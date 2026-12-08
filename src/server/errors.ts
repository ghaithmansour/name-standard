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

/** A criteria draft already exists; there is at most one at a time. */
export class DraftExistsError extends Error {
  constructor(message = "A draft already exists. Open it or discard it first.") {
    super(message);
    this.name = "DraftExistsError";
  }
}

/** Issuing would replace a certificate from an older framework version; staff must confirm. */
export class ConfirmReplaceError extends Error {
  constructor(
    message: string,
    public details: { code: string; grade: string; framework: string; expiresAt: string },
  ) {
    super(message);
    this.name = "ConfirmReplaceError";
  }
}
