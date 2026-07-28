const BASE_SCRIPT_SRC = ["'self'", "'wasm-unsafe-eval'"];
const BASE_CONNECT_SRC = ["'self'"];

// One script-src source: quoted keyword, hash, nonce, scheme-host, bare scheme, or
// wildcard host. Rejecting anything else is what stops a token from injecting its own
// directive into the header. See "Content-Security-Policy" in docs/deployment.md.
const SOURCE_PATTERN =
  /^(?:'(?:self|none|unsafe-inline|unsafe-eval|wasm-unsafe-eval|strict-dynamic|report-sample|(?:sha256|sha384|sha512)-[A-Za-z0-9+/=]+|nonce-[A-Za-z0-9+/=_-]+)'|(?:https?|wss?|data|blob|filesystem|mediastream):(?:\/\/[A-Za-z0-9._*-]+(?::(?:\d+|\*))?(?:\/[^\s;,]*)?)?|\*|[A-Za-z0-9._*-]+\.[A-Za-z]{2,}(?::(?:\d+|\*))?(?:\/[^\s;,]*)?)$/;

export class CspConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CspConfigError";
    Object.setPrototypeOf(this, CspConfigError.prototype);
  }
}

function parseOrigins(
  raw: string | undefined,
  variable: string,
  baseSources: readonly string[],
): string[] {
  if (!raw) return [];
  const tokens = raw
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const seen = new Set(baseSources);
  const origins: string[] = [];
  for (const token of tokens) {
    if (!SOURCE_PATTERN.test(token)) {
      throw new CspConfigError(
        `${variable} contains an invalid source: ${JSON.stringify(token)}. ` +
          `Use an origin such as https://example.com, a scheme such as https:, ` +
          `or a quoted keyword such as 'unsafe-inline'.`,
      );
    }
    if (seen.has(token)) continue;
    seen.add(token);
    origins.push(token);
  }
  return origins;
}

export function parseScriptOrigins(raw: string | undefined): string[] {
  return parseOrigins(raw, "CSP_SCRIPT_ORIGINS", BASE_SCRIPT_SRC);
}

export function parseConnectOrigins(raw: string | undefined): string[] {
  return parseOrigins(raw, "CSP_CONNECT_ORIGINS", BASE_CONNECT_SRC);
}

export interface CspOptions {
  scriptOrigins?: readonly string[];
  connectOrigins?: readonly string[];
}

export function buildContentSecurityPolicy(options: CspOptions = {}): string {
  const scriptSrc = [...BASE_SCRIPT_SRC, ...(options.scriptOrigins ?? [])].join(
    " ",
  );
  const connectSrc = [
    ...BASE_CONNECT_SRC,
    ...(options.connectOrigins ?? []),
  ].join(" ");
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src ${connectSrc}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ");
}

export function buildHeadersFile(csp: string): string {
  return `# Generated at build time by vite.config.ts. Do not edit in the build output.
# Source of truth: src/build/csp.ts. Extra sources come from CSP_SCRIPT_ORIGINS and
# CSP_CONNECT_ORIGINS; unset, this is the strict default policy.
#
# This syntax is host-specific and is ignored silently by hosts that do not support it,
# which leaves the deployment with no security headers at all. Some platforms also
# override individual headers with their own dashboard settings, so the values served
# may differ from the values below. See docs/deployment.md for equivalents and for how
# to verify what is actually being served.

/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/icon/*
  Cache-Control: public, max-age=31536000, immutable

/service-worker.js
  Cache-Control: no-cache, no-store, must-revalidate
`;
}
