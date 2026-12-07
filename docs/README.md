# Resend

Sends transactional email through the Resend API.

## Contents

1. [Quick start](#1-quick-start)
2. [What it does and does not do](#2-what-it-does-and-does-not-do)
3. [Requirements](#3-requirements)
4. [Install and configure](#4-install-and-configure)
5. [Troubleshooting](#5-troubleshooting)
6. [What it stores and where it sends data](#6-what-it-stores-and-where-it-sends-data)
7. [Limits](#7-limits)
8. [Placeholders](#8-placeholders)
9. [Where to go next](#9-where-to-go-next)

## 1. Quick start

Install the extension and bind its credential ([Install and configure](#4-install-and-configure)), then call it from server code.

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: "<gateway-url>",
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const result = await k9o.extensions.get("resend").functions.sendEmail({
  from: "<sender-address>",
  to: "<recipient-address>",
  subject: "Hello",
  html: "<p>Sent through Resend.</p>",
});
console.log(result);
```

Backend functions are called with the server SDK only. Values in angle brackets are listed in [Placeholders](#8-placeholders).

Each function has a Platform SDK sample (`.ts`) and a curl sample (`.sh`) in [snippets/illustrative/](snippets/illustrative/).

## 2. What it does and does not do

The extension builds a canonical email request (`POST /emails`) and sends it through the platform's authenticated-send route. The platform attaches your API key as a bearer credential. The extension never holds or sees the key.

| Function | What it does |
|---|---|
| `send_email` | Sends one transactional email through Resend with the credential bound to `resend-api`. |

Input fields are `to` (one address or a list), `subject`, `html`, and optionally `from` and `reply_to`. `from` defaults to `noreply@notifications.kilimanjaro.dev`; set it to your own sender. The result is `{ id }`.

It does not:

- Send a plain-text body or attachments.
- Receive delivery events.

## 3. Requirements

- A credential role named `resend-api` (shape `bearer`). You bind the origin `api.resend.com` and your Resend API key.
- A sender address on a domain verified in Resend.

## 4. Install and configure

1. Install the extension in your project.
2. Bind the `resend-api` role to the origin `api.resend.com` and your API key.

Settings: none.

Permissions: `egress authenticated_send` on the `resend-api` role only.

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `RESEND_VALIDATION_ERROR` | A field is empty, or an address holds control characters. | Correct the field named in the message. |
| `RESEND_AUTH_FAILED` | Resend answered 401 or 403. | Check the API key and the sender domain. |
| `RESEND_RATE_LIMITED` | Resend answered 429. The details carry `retryAfter`. | Wait, then call again. |
| `RESEND_API_ERROR` | Resend answered with another error status, or without an email id. | Read the status in the details. |
| `RESEND_CREDENTIAL_BROKER_UNAVAILABLE` | The platform's authenticated send did not complete, and no Resend response was received. The error details carry `platformStatus` and `platformCode`. | Check that the role is bound and that the request's host and path are inside the binding. |

## 6. What it stores and where it sends data

The extension declares no tables.

It sends the message fields to `api.resend.com`, the one vendor host it calls.

## 7. Limits

- One email request per call, with at least one recipient.
- The Resend error body in an error is cut at 500 characters.
- Rate and size limits are those of your Resend account.

## 8. Placeholders

| Placeholder | Stands for | Where to find it |
|---|---|---|
| <gateway-url> | Base URL of your platform API, scheme and host only | From the operator of your deployment |
| <org-slug> | Your organization's slug | Your organization settings |
| <project-slug> | The project the extension is installed in | Your project settings |
| <sender-address> | A sender on a domain verified in Resend | Resend, domains |
| <recipient-address> | The address to send to | Your application |
| `$K9O_BASE_URL` | Base URL of your platform API (curl samples) | From the operator of your deployment |
| `$K9O_PROJECT` | The slug of your project (curl samples) | Your project settings |
| `$K9O_API_KEY` | Your project API key, read from the environment | Your project settings |

## 9. Where to go next

- [Extension manifest](../manifest.ts): the functions, permissions and credential roles.
- [License](../LICENSE)
