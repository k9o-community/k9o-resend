/**
 * k9o-resend: install is not handled here.
 *
 * No extension holds a vendor credential, at install, at rest or at use. The
 * Resend API key is bound by the platform and attached to outbound calls
 * inside the platform boundary; that authenticated-send verb is not
 * extension-callable yet. Until it is, install refuses rather than store a
 * secret, and the outbound operation in outbound.ts refuses for the same
 * reason.
 */

import { ExtensionError, ResendErrorCode } from "./error.ts";

/** Why every credential-handling entry point refuses. */
export const RETIRED_MESSAGE =
  "Resend install is retired until the platform's credential service is available. An extension may not hold a vendor API key, so the key is bound and attached by the platform, which does not offer authenticated send to extensions yet (ruling 2026-10-10).";

// Outbound operation (behind the authenticated-send seam; refuses by default).
export {
  sendEmail,
  refusingSender,
  RESEND_API_ROLE,
  DEFAULT_FROM,
  type SendEmailOptions,
  type EmailResult,
  type AuthenticatedSender,
  type SenderRequest,
  type SenderResponse,
} from "./outbound.ts";

/** Retired: refuses. See RETIRED_MESSAGE. */
export async function install(..._args: unknown[]): Promise<never> {
  throw new ExtensionError(ResendErrorCode.CREDENTIAL_BROKER_UNAVAILABLE, RETIRED_MESSAGE);
}

/** Retired: nothing is held, so there is nothing to clear. */
export function uninstall(): void {}

export { createRouteSender, type RouteSenderContext } from "./route-sender.ts";
