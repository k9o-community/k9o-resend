/**
 * ExtensionError — typed error envelope per broadcast-011 Rule 2 cement.
 *
 * Extension-emitted errors carry a typed `<SLUG_SCREAMING>_*` code via the
 * envelope shape declared in openapi.yaml K9oErrorEnvelope component.
 * Tests using `.rejects.toThrow("<message>")` continue to pass because
 * ExtensionError extends Error and preserves the original message.
 *
 *
 *  - Extension errors use `<SLUG_SCREAMING_CASE>_*` prefix in code field
 *  - Gateway-substrate errors use `K9O_*` prefix (extension correctly doesn't emit those)
 */

export class ExtensionError extends Error {
  constructor(
    public readonly code: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? code);
    this.name = "ExtensionError";
  }
}

/**
 * RESEND_* codes emitted by the outbound operations (src/outbound.ts).
 * VALIDATION_ERROR keeps the value the install path used before the
 * credential seam; RATE_LIMITED is already declared in openapi.yaml.
 */
export const ResendErrorCode = {
  VALIDATION_ERROR: "RESEND_VALIDATION_ERROR",
  AUTH_FAILED: "RESEND_AUTH_FAILED",
  RATE_LIMITED: "RESEND_RATE_LIMITED",
  API_ERROR: "RESEND_API_ERROR",
  CREDENTIAL_BROKER_UNAVAILABLE: "RESEND_CREDENTIAL_BROKER_UNAVAILABLE",
} as const;
