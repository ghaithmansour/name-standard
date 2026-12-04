import type { CertificateState } from "@/engine/certificate";

/** Plain-language wording for each verification state, shared by the registry and the public page. */
export const STATE_COPY: Record<CertificateState, { label: string; headline: string; body: string; tone: "good" | "muted" | "alert" }> = {
  valid: {
    label: "Valid",
    headline: "Valid certificate",
    body: "This certificate is active, within its validity period, and its record matches the fingerprint sealed when it was issued.",
    tone: "good",
  },
  expired: {
    label: "Expired",
    headline: "Expired certificate",
    body: "This certificate was genuine, but its validity period has ended. Ask the supplier for a current certificate.",
    tone: "muted",
  },
  revoked: {
    label: "Revoked",
    headline: "Revoked certificate",
    body: "This certificate has been withdrawn and must not be relied on. The reason is shown in its history below.",
    tone: "alert",
  },
  superseded: {
    label: "Superseded",
    headline: "Superseded certificate",
    body: "A newer certificate or a change of grade has replaced this one. It no longer describes the device's current standing.",
    tone: "muted",
  },
  tampered: {
    label: "Tampered",
    headline: "Record does not match its seal",
    body: "The stored record no longer matches the fingerprint sealed when it was issued, so its contents cannot be trusted. Do not rely on this certificate.",
    tone: "alert",
  },
  not_found: {
    label: "Not found",
    headline: "No certificate with this code",
    body: "Check the code printed on the certificate and try again. Letters can be typed in either case.",
    tone: "alert",
  },
};
