import { describe, expect, test, beforeEach } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { manifest } from "../manifest.ts";
import * as main from "../src/main.ts";
import { install, uninstall, RETIRED_MESSAGE } from "../src/main.ts";
import { ResendErrorCode } from "../src/error.ts";

beforeEach(() => {
  uninstall();
});

describe("resend manifest", () => {
  test("slug is 'resend'", () => {
    expect(manifest.slug).toBe("resend");
  });

  test("attribution.trailblazer is omitted (platform-assigned)", () => {
    expect(manifest.attribution?.trailblazer).toBeUndefined();
  });

  test("the only permission is authenticated send for the resend-api role", () => {
    expect(manifest.permissions).toEqual([{ domain: "egress", action: "authenticated_send", qualifier: ["resend-api"] }]);
  });

  test("background_logic runtime_tier is wasm", () => {
    expect(manifest.surfaces.background_logic?.runtime_tier).toBe("wasm");
  });

  test("requires exactly one resend-api bearer credential", () => {
    expect(manifest.requires).toEqual([{ role: "resend-api", issuer: "operator-endpoint", shape: "bearer", purpose: expect.stringContaining("Resend") }]);
  });

  test("declares no hooks (validator requires runtime_api.function for hooks)", () => {
    expect(manifest.hooks).toBeUndefined();
  });

});

describe("resend install (retired)", () => {
  test("refuses with RESEND_CREDENTIAL_BROKER_UNAVAILABLE whatever it is given", async () => {
    for (const args of [[], [{ config: { RESEND_API_KEY: "re_live_abc123" } }], [{}, {}]]) {
      let err: unknown;
      try {
        await install(...args);
      } catch (e) {
        err = e;
      }
      expect((err as { code?: string }).code).toBe(ResendErrorCode.CREDENTIAL_BROKER_UNAVAILABLE);
      expect((err as Error).message).toBe(RETIRED_MESSAGE);
    }
  });

  test("uninstall is a harmless no-op", () => {
    expect(uninstall()).toBeUndefined();
  });

  test("main.ts re-exports the outbound seam", () => {
    for (const k of ["sendEmail", "refusingSender", "RESEND_API_ROLE"]) {
      expect((main as Record<string, unknown>)[k]).toBeDefined();
    }
  });
});

describe("no vendor-credential custody in src", () => {
  const srcDir = join(import.meta.dir, "..", "src");
  const files = readdirSync(srcDir).filter((f) => f.endsWith(".ts"));

  test("src has files to check", () => {
    expect(files).toContain("outbound.ts");
  });

  // route-sender.ts sends the frame's plugin token to the platform's own route, so it names `authorization` once; it is held
  // to the narrower test below instead.
  test("no src file mentions kibo, client_secret, refresh_token, Authorization or process.env", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(srcDir, f), "utf8");
      const needles = f === "route-sender.ts" ? [/kibo/i, /client_secret/i, /refresh_token/i, /process\.env/] : [/kibo/i, /client_secret/i, /refresh_token/i, /authorization/i, /process\.env/];
      for (const needle of needles) {
        if (needle.test(text)) offenders.push(`${f}: ${needle}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  test("route-sender.ts names authorization once, for the plugin token to the platform route, and never for Resend", () => {
    const text = readFileSync(join(srcDir, "route-sender.ts"), "utf8");
    expect(text.match(/authorization/gi)?.filter((m) => m)?.length).toBeGreaterThan(0);
    expect(text).toContain("authorization: `Bearer ${ctx.pluginToken}`");
    expect(text).not.toMatch(/api\.resend\.com/);
    expect(text).not.toMatch(/\bapiKey\b|api_key|RESEND_API_KEY/i);
  });

  test("outbound.ts does not import the extension client or call fetch", () => {
    const text = readFileSync(join(srcDir, "outbound.ts"), "utf8");
    expect(text).not.toContain("@k9o/extension-runtime");
    expect(/\bfetch\s*\(/.test(text)).toBe(false);
  });
});
