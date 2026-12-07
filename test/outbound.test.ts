import { describe, expect, test } from "bun:test";
import {
  sendEmail,
  refusingSender,
  RESEND_API_ROLE,
  DEFAULT_FROM,
  type AuthenticatedSender,
  type SenderRequest,
  type SenderResponse,
} from "../src/outbound.ts";
import { ExtensionError } from "../src/error.ts";

type Call = { role: string; request: SenderRequest };

function fakeSender(
  res: Partial<SenderResponse> | ((r: SenderRequest) => Partial<SenderResponse>),
): { sender: AuthenticatedSender; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    sender: {
      async send(role, request) {
        calls.push({ role, request });
        const r = typeof res === "function" ? res(request) : res;
        return { status: 200, headers: {}, body: "", ...r };
      },
    },
  };
}

async function code(p: Promise<unknown>): Promise<ExtensionError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ExtensionError);
    return e as ExtensionError;
  }
  throw new Error("expected rejection");
}

const OK = { status: 200, body: JSON.stringify({ id: "email_001" }) };
const BASE = { to: "user@example.com", subject: "Hello", html: "<p>Hi</p>" };

describe("sendEmail request shape", () => {
  test("POST /emails with default from, no credential header", async () => {
    const { sender, calls } = fakeSender(OK);
    const out = await sendEmail(BASE, sender);
    expect(out).toEqual({ id: "email_001" });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.role).toBe(RESEND_API_ROLE);
    expect(RESEND_API_ROLE).toBe("resend-api");
    const r = calls[0]!.request;
    expect(r.method).toBe("POST");
    expect(r.url).toBe("/emails");
    expect(r.url.includes("://")).toBe(false);
    expect(r.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json" });
    const names = Object.keys(r.headers!).map((h) => h.toLowerCase());
    expect(names).not.toContain("authorization");
    expect(names.some((n) => n.includes("api-key"))).toBe(false);
    expect(JSON.parse(r.body!)).toEqual({
      from: DEFAULT_FROM,
      to: ["user@example.com"],
      subject: "Hello",
      html: "<p>Hi</p>",
    });
  });

  test("array recipients, explicit from and reply_to pass through", async () => {
    const { sender, calls } = fakeSender(OK);
    await sendEmail(
      { ...BASE, to: ["a@x.io", "b@x.io"], from: "me@x.io", reply_to: "help@x.io" },
      sender,
    );
    expect(JSON.parse(calls[0]!.request.body!)).toEqual({
      from: "me@x.io",
      to: ["a@x.io", "b@x.io"],
      subject: "Hello",
      html: "<p>Hi</p>",
      reply_to: "help@x.io",
    });
  });
});

describe("sendEmail validation (no call made)", () => {
  test("rejects bad input", async () => {
    const { sender, calls } = fakeSender(OK);
    const bad = [
      { ...BASE, to: "" },
      { ...BASE, to: [] },
      { ...BASE, to: ["ok@x.io", "  "] },
      { ...BASE, to: "a@x.io\r\nBcc: z@x.io" },
      { ...BASE, subject: "" },
      { ...BASE, html: "   " },
      { ...BASE, from: "" },
      { ...BASE, from: "a@x.io\nX: y" },
      { ...BASE, reply_to: "a@x.io\n" },
      { ...BASE, subject: 5 as unknown as string },
    ];
    for (const b of bad) {
      expect((await code(sendEmail(b, sender))).code).toBe("RESEND_VALIDATION_ERROR");
    }
    expect(calls).toHaveLength(0);
  });
});

describe("sendEmail response and error mapping", () => {
  const run = (res: Partial<SenderResponse>) => sendEmail(BASE, fakeSender(res).sender);

  test("401 and 403 -> auth failed with status", async () => {
    for (const status of [401, 403]) {
      const e = await code(run({ status, body: "{}" }));
      expect(e.code).toBe("RESEND_AUTH_FAILED");
      expect(e.details?.["status"]).toBe(status);
    }
  });

  test("429 -> rate limited with retry-after (case-insensitive)", async () => {
    const e = await code(run({ status: 429, headers: { "Retry-After": "12" } }));
    expect(e.code).toBe("RESEND_RATE_LIMITED");
    expect(e.details?.["retryAfter"]).toBe("12");
  });

  test("422 -> api error keeping the legacy message shape and truncated body", async () => {
    const e = await code(run({ status: 422, body: "x".repeat(5000) }));
    expect(e.code).toBe("RESEND_API_ERROR");
    expect(e.message.startsWith("Resend API error 422: ")).toBe(true);
    expect(e.details?.["status"]).toBe(422);
    expect(String(e.details?.["body"]).length).toBeLessThan(600);
  });

  test("500 -> api error", async () => {
    expect((await code(run({ status: 500, body: "boom" }))).code).toBe("RESEND_API_ERROR");
  });

  test("non-JSON 2xx, empty 2xx and id-less 2xx -> api error", async () => {
    expect((await code(run({ status: 200, body: "<html>" }))).code).toBe("RESEND_API_ERROR");
    expect((await code(run({ status: 200, body: "" }))).code).toBe("RESEND_API_ERROR");
    expect((await code(run({ status: 200, body: "{}" }))).code).toBe("RESEND_API_ERROR");
    expect((await code(run({ status: 200, body: "[1]" }))).code).toBe("RESEND_API_ERROR");
  });
});

describe("refusingSender (production default)", () => {
  test("rejects with RESEND_CREDENTIAL_BROKER_UNAVAILABLE and makes no fetch", async () => {
    const realFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response("{}");
    }) as unknown as typeof fetch;
    try {
      const direct = await code(refusingSender.send(RESEND_API_ROLE, { method: "POST", url: "/emails" }));
      expect(direct.code).toBe("RESEND_CREDENTIAL_BROKER_UNAVAILABLE");
      expect(direct.message).toContain("authenticated-send");

      expect((await code(sendEmail(BASE, refusingSender))).code).toBe(
        "RESEND_CREDENTIAL_BROKER_UNAVAILABLE",
      );
      // Default argument is the refusing sender too.
      expect((await code(sendEmail(BASE))).code).toBe("RESEND_CREDENTIAL_BROKER_UNAVAILABLE");
      expect(fetchCalls).toBe(0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
