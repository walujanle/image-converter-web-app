import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  buildHeadersFile,
  CspConfigError,
  parseConnectOrigins,
  parseScriptOrigins,
} from "@/build/csp";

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
    expect(
      parseScriptOrigins("https://a.example.com,https://b.example.com"),
    ).toEqual(expected);
    expect(
      parseScriptOrigins("https://a.example.com https://b.example.com"),
    ).toEqual(expected);
    expect(
      parseScriptOrigins("https://a.example.com , https://b.example.com"),
    ).toEqual(expected);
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
    expect(parseScriptOrigins("'strict-dynamic'")).toEqual([
      "'strict-dynamic'",
    ]);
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

  it("rejects a token that would inject another directive", () => {
    expect(() =>
      parseScriptOrigins("https://example.com;connect-src *"),
    ).toThrow(CspConfigError);
  });

  it("rejects a token that would terminate the header", () => {
    expect(() =>
      parseScriptOrigins("https://example.com\r\nX-Evil: 1"),
    ).toThrow(CspConfigError);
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

describe("parseConnectOrigins", () => {
  it("returns nothing when the variable is unset or blank", () => {
    expect(parseConnectOrigins(undefined)).toEqual([]);
    expect(parseConnectOrigins("")).toEqual([]);
    expect(parseConnectOrigins("   ")).toEqual([]);
  });

  it("accepts origins and collapses duplicates", () => {
    expect(
      parseConnectOrigins(
        "https://beacon.example.com, https://beacon.example.com",
      ),
    ).toEqual(["https://beacon.example.com"]);
  });

  it("drops the source the base policy already grants", () => {
    expect(parseConnectOrigins("'self'")).toEqual([]);
  });

  it("applies the same validation as the script list", () => {
    expect(() => parseConnectOrigins("https://example.com;img-src *")).toThrow(
      CspConfigError,
    );
  });

  it("names its own variable in the error, not the script one", () => {
    expect(() => parseConnectOrigins("!!bad!!")).toThrow(/CSP_CONNECT_ORIGINS/);
    expect(() => parseScriptOrigins("!!bad!!")).toThrow(/CSP_SCRIPT_ORIGINS/);
  });
});

describe("buildContentSecurityPolicy", () => {
  it("defaults to a script-src of self plus the wasm compile permission", () => {
    expect(buildContentSecurityPolicy()).toContain(
      "script-src 'self' 'wasm-unsafe-eval'",
    );
  });

  it("defaults to a connect-src of self", () => {
    expect(buildContentSecurityPolicy()).toContain("connect-src 'self'");
  });

  it("appends extra sources to script-src in order", () => {
    const csp = buildContentSecurityPolicy({
      scriptOrigins: ["https://a.example.com", "'unsafe-inline'"],
    });
    expect(csp).toContain(
      "script-src 'self' 'wasm-unsafe-eval' https://a.example.com 'unsafe-inline'",
    );
  });

  it("appends extra sources to connect-src in order", () => {
    const csp = buildContentSecurityPolicy({
      connectOrigins: ["https://a.example.com", "https://b.example.com"],
    });
    expect(csp).toContain(
      "connect-src 'self' https://a.example.com https://b.example.com",
    );
  });

  it("never widens connect-src when only script sources are added", () => {
    const csp = buildContentSecurityPolicy({
      scriptOrigins: ["https://a.example.com"],
    });
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toContain("connect-src 'self' https://a.example.com");
  });

  it("never widens script-src when only connect sources are added", () => {
    const csp = buildContentSecurityPolicy({
      connectOrigins: ["https://a.example.com"],
    });
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(csp).not.toContain("'wasm-unsafe-eval' https://a.example.com");
  });

  it("keeps each list in its own directive when both are set", () => {
    const csp = buildContentSecurityPolicy({
      scriptOrigins: ["https://script.example.com"],
      connectOrigins: ["https://beacon.example.com"],
    });
    expect(csp).toContain(
      "script-src 'self' 'wasm-unsafe-eval' https://script.example.com;",
    );
    expect(csp).toContain("connect-src 'self' https://beacon.example.com;");
  });

  it("keeps the remaining directives fixed regardless of extra sources", () => {
    for (const csp of [
      buildContentSecurityPolicy(),
      buildContentSecurityPolicy({
        scriptOrigins: ["https://a.example.com"],
        connectOrigins: ["https://b.example.com"],
      }),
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
    const csp = buildContentSecurityPolicy({
      scriptOrigins: ["https://a.example.com"],
    });
    expect(buildHeadersFile(csp)).toContain(`Content-Security-Policy: ${csp}`);
  });

  it("keeps single-threaded WASM available without enforcing cross-origin isolation", () => {
    const file = buildHeadersFile(buildContentSecurityPolicy());
    expect(file).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(file).not.toContain("Cross-Origin-Embedder-Policy");
    expect(file).not.toContain("Cross-Origin-Opener-Policy");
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
