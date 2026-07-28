/**
 * Build-time construction of the production Content-Security-Policy.
 *
 * This module is imported by `vite.config.ts`, never by the app, so it must stay free of
 * project aliases and browser APIs. It exists as its own file rather than inline in the
 * config because it parses untrusted input and is worth testing directly.
 *
 * The policy has one deliberate extension point. Some hosting platforms inject their own
 * scripts into the served HTML — analytics, monitoring, optimisation shims — which a
 * `script-src 'self'` policy blocks. Rather than weaken the default for everyone, the
 * extra sources are supplied at build time through `CSP_SCRIPT_ORIGINS`. With the
 * variable unset the policy stays at its strict default, so a plain `bun run build`
 * always produces the locked-down version.
 */

/** Sources always present in `script-src`. `wasm-unsafe-eval` compiles the engine. */
const BASE_SCRIPT_SRC = ["'self'", "'wasm-unsafe-eval'"];

/**
 * A single `script-src` source expression. Covers scheme-host forms
 * (`https://example.com`, `*.example.com:8443`), bare schemes (`https:`, `data:`), and
 * the quoted keywords and hash/nonce forms CSP defines.
 *
 * Anything else is rejected. The value reaches a response header verbatim, so a token
 * carrying `;` could append directives of its own — validation here is what stops a
 * misconfigured environment from silently producing a weaker policy than intended.
 */
const SOURCE_PATTERN =
  /^(?:'(?:self|none|unsafe-inline|unsafe-eval|wasm-unsafe-eval|strict-dynamic|report-sample|(?:sha256|sha384|sha512)-[A-Za-z0-9+/=]+|nonce-[A-Za-z0-9+/=_-]+)'|(?:https?|wss?|data|blob|filesystem|mediastream):(?:\/\/[A-Za-z0-9._*-]+(?::(?:\d+|\*))?(?:\/[^\s;,]*)?)?|\*|[A-Za-z0-9._*-]+\.[A-Za-z]{2,}(?::(?:\d+|\*))?(?:\/[^\s;,]*)?)$/;

export class CspConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CspConfigError";
    Object.setPrototypeOf(this, CspConfigError.prototype);
  }
}

/**
 * Splits `CSP_SCRIPT_ORIGINS` into validated source expressions.
 *
 * Accepts comma or whitespace separation so the variable reads naturally whether it is
 * set in a shell, a `.env` file, or a CI settings pane. Duplicates are collapsed and
 * sources already in the base policy are dropped, so the emitted directive cannot list
 * the same origin twice.
 *
 * Throws rather than skipping a bad token: a build that quietly drops an origin would
 * ship a policy the operator did not ask for and would only be noticed as a blocked
 * script in production.
 */
export function parseScriptOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const tokens = raw
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const seen = new Set(BASE_SCRIPT_SRC);
  const origins: string[] = [];
  for (const token of tokens) {
    if (!SOURCE_PATTERN.test(token)) {
      throw new CspConfigError(
        `CSP_SCRIPT_ORIGINS contains an invalid source: ${JSON.stringify(token)}. ` +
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

/**
 * Builds the full policy. `style-src` carries `unsafe-inline` because Tailwind injects
 * styles at runtime; that does not affect script execution.
 *
 * `connect-src 'self'` is the directive doing the most work here: it is what makes "your
 * files are never uploaded" enforceable by the browser rather than only true by
 * inspection. Extra script origins never widen it.
 */
export function buildContentSecurityPolicy(
  extraScriptOrigins: readonly string[] = [],
): string {
  const scriptSrc = [...BASE_SCRIPT_SRC, ...extraScriptOrigins].join(" ");
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * Renders the static `_headers` file emitted into the build output.
 *
 * This is generated rather than committed so the CSP cannot drift from the one the
 * preview server applies — both read the same builder. The syntax is understood by some
 * static hosts and ignored by others; `docs/deployment.md` carries the equivalents.
 */
export function buildHeadersFile(csp: string): string {
  return `# Generated at build time by vite.config.ts. Do not edit in the build output.
# Source of truth: src/build/csp.ts. Extra script sources come from CSP_SCRIPT_ORIGINS.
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
