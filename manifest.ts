/**
 * k9o-resend — Resend email delivery connector.
 *
 * Pattern A: Simple API connector (outbound-only; no project data access).
 *
 * This package holds NO vendor credential. It
 * declares the `resend-api` bearer credential it needs under `requires`; the
 * platform binds and attaches it. Outbound calls (sendEmail, src/outbound.ts)
 * build a canonical request and hand it to an injected AuthenticatedSender,
 * and refuse with RESEND_CREDENTIAL_BROKER_UNAVAILABLE until the platform's
 * authenticated-send verb is extension-callable. Install handling is retired.
 *
 * No `hooks` declared: the validator refuses hooks without
 * surfaces.runtime_api.function, which this package does not have (same
 * launch scope as k9o-gitlab / k9o-bitbucket). The enable/purge handlers it
 * used to name had no implementation in src/.
 *
 * Manifest type from @k9o/extension-manifest.
 */

import type { Manifest } from "@k9o/extension-manifest";
import { MANIFEST_VERSION_V2_LAUNCH } from "@k9o/extension-manifest";

type ListingExtension = {
  listing: {
    tagline: string;
    summary: string;
    description: string;
    appIconUrl?: string;
    bannerUrl?: string;
    previewUrls?: readonly string[];
    categories_secondary: readonly string[];
    keywords: readonly string[];
    // appIconUrl, bannerUrl and previewUrls are not declared: the validator requires an https:// URL and the
    // `/brand/extensions/resend/...` paths are not one. Declare them with the real asset host once it exists.
  };
};

export const manifest: Manifest & ListingExtension = {
  manifest_version: MANIFEST_VERSION_V2_LAUNCH,
  slug: "resend",
  name: "Resend",
  version: "1.0.2",
  publisher: {
    name: "Kilimanjaro",
    url: "https://kilimanjaro.dev"
  },
  description:
    "Send transactional emails via Resend. Triggered from Pathmaker Workflows — welcome emails, notifications, receipts.",
  permissions: [{ domain: "egress", action: "authenticated_send", qualifier: ["resend-api"] }],
  requires: [{ role: "resend-api", issuer: "operator-endpoint", shape: "bearer", purpose: "Sends transactional email through the Resend API (api.resend.com). The operator binds that origin and the API key." }],
  surfaces: {
    console: null,
    runtime_api: null,
    background_logic: {
      runtime_tier: "wasm",
      functions: [
        {
          name: "send_email",
          runtime: "bun",
          tier: "sandbox",
          entry_point: "src/background.ts",
          description: "Sends one transactional email through Resend with the credential the platform binds to the resend-api role.",
        },
      ],
    },
  },
  attribution: {
    built_by: "Kilimanjaro",
    function_category: "notification-messaging",
  },
  listing: {
    tagline: "Workflow-triggered email delivery.",
    documentation_url: "https://github.com/k9o-community/k9o-resend/docs/",
    summary: "Resend email delivery — workflow-triggered.",
    description: [
      "**Send transactional email through Resend.**",
    ].join("\n"),

    categories_secondary: ["email", "notifications", "developer-tools"],
    keywords: ["resend", "email", "transactional", "notifications", "smtp"],
  },
};
