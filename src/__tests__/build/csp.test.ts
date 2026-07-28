import {
  buildContentSecurityPolicy,
  buildHeadersFile,
  CspConfigError,
  parseScriptOrigins,
} from "../../build/csp";
import { describe, expect, it } from "vitest";

describe("parseScriptOrigins", () => {
  it("returns nothing when the variable is unset or blank", () => {
    expect(parseScriptOrigins(undefined)).toEqual([]);
    expect(parseScriptOrigins("")).toEqual([]);
    expect(parseScriptOrigins("   ")).toEqual([]);
  });

  it("accepts a single origin", () => {
    expect(parseScriptOrigins("https://example.com")).toEqual([
      "https://example.com",
    ]);
  });

  it("splits on commas, whitespace, and both together", () => {
    const expected = ["https://a.example.com", "https://b.example.com"];
    expect(parseScriptOrigins("https://a.example.com,https://b.example.com")).toEqual(expected);
    expect(parseScriptOrigins("https://a.example.com https://b.example.com")).toEqual(expected);
    expect(parseScriptOrigins("https://a.example.com , https://b.example.com")).toEqual(expected);
  });

  it("accepts subdomain wildcards, ports, and bare schemes", () => {
    expect(parseScriptOrigins("*.example.com")).toEqual(["*.example.com"]);
    expect(parseScriptOrigins("https://example.com:8443")).toEqual([
      "https://example.com:8443",
    ]);
    expect(parseScriptOrigins("https:")).toEqual(["https:"]);
  });

  it("accepts the CSP keywords a host loader may require", () => {
    expect(parseScriptOrigins("'unsafe-inline'")).toEqual(["'unsafe-inline'"]);
    expect(parseScriptOrigins("'strict-dynamic'")).toEqual(["'strict-dynamic'"]);
    expect(parseScriptOrigins("'sha256-abc123+/='")).toEqual([
      "'sha256-abc123+/='",
    ]);
  });

  it("collapses duplicates", () => {
    expect(
      parseScriptOrigins("https://example.com, https://example.com"),
    ).toEqual(["https://example.com"]);
  });

  it("drops sources the base policy already grants", () => {
    expect(parseScriptOrigins("'self' 'wasm-unsafe-eval'")).toEqual([]);
  });

  /**
   * The value is interpolated into a response header, so a token carrying a semicolon
   * could append directives of its own. This is the case that makes validation
   * load-bearing rather than cosmetic.
   */
  it("rejects a token that would inject another directive", () => {
    expect(() =>
      parseScriptOrigins("https://example.com;connect-src *"),
    ).toThrow(CspConfigError);
  });

  it("rejects a token that would terminate the header", () => {
    expect(() => parseScriptOrigins("https://example.com\r\nX-Evil: 1")).toThrow(
      CspConfigError,
    );
  });

  it("rejects unquoted keywords, which CSP would ignore silently", () => {
    expect(() => parseScriptOrigins("unsafe-inline")).toThrow(CspConfigError);
  });

  it("names the offending token so a failing build is diagnosable", () => {
    expect(() => parseScriptOrigins("https://ok.example.com, !!bad!!")).toThrow(
      /!!bad!!/,
    );
  });

  it("fails the build rather than skipping a bad token among good ones", () => {
    expect(() =>
      parseScriptOrigins("https://ok.example.com, has space:;"),
    ).toThrow(CspConfigError);
  });
});

describe("buildContentSecurityPolicy", () => {
  it("defaults to a script-src of self plus the wasm compile permission", () => {
    expect(buildContentSecurityPolicy()).toContain(
      "script-src 'self' 'wasm-unsafe-eval'",
    );
  });

  it("appends extra sources to script-src in order", () => {
    const csp = buildContentSecurityPolicy([
      "https://a.example.com",
      "'unsafe-inline'",
    ]);
    expect(csp).toContain(
      "script-src 'self' 'wasm-unsafe-eval' https://a.example.com 'unsafe-inline'",
    );
  });

  /**
   * The extension point is for scripts only. `connect-src` is what makes "your files are
   * never uploaded" enforceable, so widening it must never be a side effect of allowing a
   * host's analytics script.
   */
  it("never widens connect-src when script sources are added", () => {
    const csp = buildContentSecurityPolicy(["https://a.example.com"]);
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain("connect-src 'self' https://a.example.com");
  });

  it("keeps the remaining directives fixed regardless of extra sources", () => {
    for (const csp of [
      buildContentSecurityPolicy(),
      buildContentSecurityPolicy(["https://a.example.com"]),
    ]) {
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'none'");
      expect(csp).toContain("worker-src 'self' blob:");
    }
  });

  it("emits directives separated by semicolons and no trailing one", () => {
    const csp = buildContentSecurityPolicy();
    expect(csp.endsWith(";")).toBe(false);
    expect(csp.split("; ").length).toBe(11);
  });
});

describe("buildHeadersFile", () => {
  it("embeds the policy it is given", () => {
    const csp = buildContentSecurityPolicy(["https://a.example.com"]);
    expect(buildHeadersFile(csp)).toContain(
      `Content-Security-Policy: ${csp}`,
    );
  });

  it("carries the isolation headers the engine depends on", () => {
    const file = buildHeadersFile(buildContentSecurityPolicy());
    expect(file).toContain("Cross-Origin-Embedder-Policy: require-corp");
    expect(file).toContain("Cross-Origin-Opener-Policy: same-origin");
  });

  it("keeps the service worker uncached and the hashed assets immutable", () => {
    const file = buildHeadersFile(buildContentSecurityPolicy());
    expect(file).toContain("/service-worker.js");
    expect(file).toContain("no-cache, no-store, must-revalidate");
    expect(file).toContain("/assets/*");
    expect(file).toContain("public, max-age=31536000, immutable");
  });

  it("warns in the output that the file is generated", () => {
    expect(buildHeadersFile(buildContentSecurityPolicy())).toContain(
      "Generated at build time",
    );
  });
});
