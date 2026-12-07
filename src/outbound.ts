/**
 * k9o-resend — outbound Resend REST operations behind the credential seam.
 *
 * No code in this file reads, stores, decrypts or forwards a vendor
 * credential. Every request is handed to an injected `AuthenticatedSender`
 * which mirrors the platform oracle verb `authenticated_send(role, request)`:
 * the extension builds the canonical request (method, path, headers, body);
 * the platform attaches the credential inside its own boundary, sends the
 * request to the destination the install's descriptor binds (never one the
 * extension names), and returns only the downstream response.
 *
 * That verb is not extension-callable yet, so the production default
 * (`refusingSender`) refuses every call with
 * RESEND_CREDENTIAL_BROKER_UNAVAILABLE. It performs no network I/O.
 *
 * Operations: send_email (POST /emails).
 */

import { ExtensionError, ResendErrorCode } from "./error.ts";

// ---------------------------------------------------------------------------
// Seam
// ---------------------------------------------------------------------------

/** Credential role name the install descriptor binds for Resend API calls. */
export const RESEND_API_ROLE = "resend-api";

export type SenderRequest = {
  method: string;
  /**
   * Path-relative request target (e.g. `/emails`). The destination host is
   * bound by the operator (an `operator-endpoint` origin); the route sender
   * sends it as the request `path` and refuses a target that names a host.
   */
  url: string;
  headers?: Record<string, string>;
  body?: string;
};

export type SenderResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

/** Mirrors the oracle verb `authenticated_send(role, request)`. */
export interface AuthenticatedSender {
  send(role: string, request: SenderRequest): Promise<SenderResponse>;
}

/** Production default: refuses until the platform verb exists. */
export const refusingSender: AuthenticatedSender = {
  async send(): Promise<SenderResponse> {
    throw new ExtensionError(
      ResendErrorCode.CREDENTIAL_BROKER_UNAVAILABLE,
      "Resend calls require the platform's authenticated-send verb, which is not available yet. " +
        "No request was made.",
    );
  },
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/** Default sender identity (non-secret), unchanged from the pre-seam code. */
export const DEFAULT_FROM = "noreply@notifications.kilimanjaro.dev";

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const MAX_ERROR_BODY = 500;

function invalid(message: string): ExtensionError {
  return new ExtensionError(ResendErrorCode.VALIDATION_ERROR, message);
}

function nonEmptyString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw invalid(`${name} must be a non-empty string.`);
  }
  return value;
}

function address(value: unknown, name: string): string {
  const v = nonEmptyString(value, name);
  if (CONTROL_CHARS.test(v)) throw invalid(`${name} contains control characters.`);
  return v;
}

// ---------------------------------------------------------------------------
// Request helper with centralised error mapping
// ---------------------------------------------------------------------------

function truncate(text: string): string {
  return text.length > MAX_ERROR_BODY ? `${text.slice(0, MAX_ERROR_BODY)}...` : text;
}

function header(headers: Record<string, string> | undefined, name: string): string | undefined {
  const want = name.toLowerCase();
  for (const [k, v] of Object.entries(headers ?? {})) {
    if (k.toLowerCase() === want) return v;
  }
  return undefined;
}

async function callResend(
  sender: AuthenticatedSender,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<unknown> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const request: SenderRequest = { method, url: path, headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    request.body = JSON.stringify(body);
  }

  const res = await sender.send(RESEND_API_ROLE, request);
  const status = res.status;

  if (status === 429) {
    const retryAfter = header(res.headers, "retry-after");
    throw new ExtensionError(
      ResendErrorCode.RATE_LIMITED,
      `Resend rate limit reached; retry after ${retryAfter ?? "unknown"}`,
      { status, retryAfter: retryAfter ?? null, path },
    );
  }
  if (status === 401 || status === 403) {
    throw new ExtensionError(ResendErrorCode.AUTH_FAILED, `Resend rejected the request (${status}).`, {
      status,
      path,
    });
  }
  if (status < 200 || status >= 300) {
    const text = truncate(res.body ?? "");
    throw new ExtensionError(
      ResendErrorCode.API_ERROR,
      `Resend API error ${status}: ${text}`,
      { status, path, body: text },
    );
  }

  if (!res.body) return undefined;
  try {
    return JSON.parse(res.body);
  } catch {
    throw new ExtensionError(
      ResendErrorCode.API_ERROR,
      `Resend returned a non-JSON response at ${method} ${path}`,
      { status, path, body: truncate(res.body) },
    );
  }
}

// ---------------------------------------------------------------------------
// send_email
// ---------------------------------------------------------------------------

export type SendEmailOptions = {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
  reply_to?: string;
};

export type EmailResult = {
  id: string;
};

/**
 * sendEmail — send a transactional email via the Resend API.
 *
 * Validates the input, builds POST /emails, and hands it to the sender. The
 * default sender refuses; no credential is held here.
 */
export async function sendEmail(
  opts: SendEmailOptions,
  sender: AuthenticatedSender = refusingSender,
): Promise<EmailResult> {
  const recipients = Array.isArray(opts.to) ? opts.to : [opts.to];
  if (recipients.length === 0) throw invalid("to must contain at least one recipient.");
  const to = recipients.map((r) => address(r, "to"));
  const subject = nonEmptyString(opts.subject, "subject");
  const html = nonEmptyString(opts.html, "html");
  const from = opts.from !== undefined ? address(opts.from, "from") : DEFAULT_FROM;
  const replyTo = opts.reply_to ? address(opts.reply_to, "reply_to") : undefined;

  const raw = await callResend(sender, "POST", "/emails", {
    from,
    to,
    subject,
    html,
    ...(replyTo !== undefined ? { reply_to: replyTo } : {}),
  });

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ExtensionError(ResendErrorCode.API_ERROR, "Resend returned no email result.");
  }
  const id = (raw as Record<string, unknown>)["id"];
  if (typeof id !== "string" || id.length === 0) {
    throw new ExtensionError(ResendErrorCode.API_ERROR, "Resend returned no email id.");
  }
  return { id };
}
