# Deployment Requirements

This app is a static bundle, but it is not header-agnostic. Two of its headers are
load-bearing, and the `_headers` file only works on some hosts. This document exists so
a future deployment does not silently lose them.

> **`_headers` is generated, not committed.** It is emitted into `dist/` at build time
> from `src/build/csp.ts`. There is no `public/_headers` to edit. This is what keeps the
> deployed policy and the one `bun run preview` applies from drifting apart, and it is
> what lets the CSP pick up build-time configuration — see "Allowing host-injected
> scripts" below.

## The two headers that must be present

### `Cross-Origin-Embedder-Policy: require-corp` (with `Cross-Origin-Opener-Policy: same-origin`)

The WASM engine runs cross-origin-isolated. The dev and preview servers set these in
`vite.config.ts`; production must set them too.

### `Content-Security-Policy`

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'
```

This is the default. Two directives are weaker than the surrounding policy and are
required:

- **`'wasm-unsafe-eval'`** — compiling WebAssembly needs it. Without it the engine never
  initializes and every conversion fails. It permits WASM compilation only; it does not
  re-enable `eval()` for JavaScript.
- **`'unsafe-inline'` in `style-src`** — Tailwind injects styles at runtime. This does not
  affect script execution, and `index.html` contains no inline script.

`script-src` stays `'self'`, so the CSP still blocks injected script, which is the
attack this app would actually care about.

The policy is verified, not assumed: an end-to-end conversion was run against
`bun run preview` with these exact headers applied, completing with zero
`securitypolicyviolation` events. The preview server and the generated `_headers` are
rendered from the same `buildContentSecurityPolicy()` call in `vite.config.ts`, so a
policy change that would break production breaks locally first.

`SOURCE_PATTERN` in `src/build/csp.ts` defines what may be added to `script-src` or
`connect-src` through the build-time variables described below: quoted
CSP keywords (`'self'`, `'unsafe-inline'`, `'strict-dynamic'`, …), `sha256/384/512-` hashes
and `nonce-` values, scheme-host forms such as `https://example.com` or
`*.example.com:8443`, bare schemes such as `https:` or `data:`, and `*`. Everything else
is rejected, because the value reaches a response header verbatim and a token carrying
`;` could append directives of its own.

> Both the emitted `_headers` and the preview server render this from the same builder,
> so they cannot disagree. After changing `src/build/csp.ts`, re-run `bun run preview`
> and convert a real image before trusting the result.

## Allowing host-injected scripts

Some hosting platforms inject their own scripts into the served HTML — analytics,
monitoring, or optimisation shims — that the app neither ships nor requires. A
`script-src 'self'` policy blocks them. The app keeps working, because those scripts are
not part of it, but the browser console fills with violation reports and whatever
platform feature they power does not run.

Rather than weaken the default for every deployment, extra sources are supplied at build
time through two environment variables. Both are empty by default, so a plain
`bun run build` always produces the locked-down policy.

| Variable | Directive | Default |
|---|---|---|
| `CSP_SCRIPT_ORIGINS` | `script-src` | `'self' 'wasm-unsafe-eval'` |
| `CSP_CONNECT_ORIGINS` | `connect-src` | `'self'` |

```bash
# One script origin
CSP_SCRIPT_ORIGINS=https://example-analytics.com bun run build

# Several, comma or whitespace separated
CSP_SCRIPT_ORIGINS="https://a.example.com, https://b.example.com" bun run build

# Platforms that also inject an inline loader alongside their external script
CSP_SCRIPT_ORIGINS="https://example-analytics.com 'unsafe-inline'" bun run build

# A script that also sends beacons back to its own domain
CSP_SCRIPT_ORIGINS=https://example-analytics.com \
CSP_CONNECT_ORIGINS=https://example-analytics.com bun run build
```

Set them in your platform's build environment settings, or in a `.env.production` file.
`.env.example` documents both; every other `.env*` file is gitignored.

Four properties are worth knowing, and each is covered by a test in
`src/__tests__/build/csp.test.ts`:

- **The two lists do not cross.** Script origins widen `script-src` only, connect origins
  widen `connect-src` only. Allowing a platform's script is never by itself permission to
  send anything anywhere.
- **`CSP_CONNECT_ORIGINS` is the one that deserves hesitation.** `connect-src 'self'` is
  what makes "your files are never uploaded" enforceable by the browser rather than merely
  true by inspection. This app never needs the variable — it has no upload API and talks to
  no third party — so set it only for a host-injected script you already allowed above, and
  list that script's own origin rather than a scheme or wildcard. `CSP_CONNECT_ORIGINS=*`
  or `https:` removes the guarantee entirely for every visitor.
- **An invalid value fails the build.** The value is interpolated into a response header,
  so a token containing `;` could append directives of its own. Bad input stops the build
  with the offending token and the variable that carried it named, instead of emitting a
  policy nobody intended.
- **Prefer origins over hashes.** If a platform injects an inline script, `'unsafe-inline'`
  is the durable option and a hash is not: platforms rotate those, and a hash pinned by
  hand fails closed months later with no obvious cause. Use a hash only if the platform
  documents a stable one.

After setting either variable, confirm what actually shipped:

```bash
grep -i 'content-security-policy' dist/_headers
```

## When a platform overrides these headers

Setting a header in `_headers` does not guarantee it is the one served. Some platforms
apply their own security headers from a dashboard or zone-level setting, and those take
precedence over the file. The result is a deployment whose live headers differ from the
repository's, with nothing in the build to indicate it.

The overriding values are usually still safe, just not the ones configured here — for
example a shorter `Strict-Transport-Security` max-age, `X-Frame-Options: SAMEORIGIN`
instead of `DENY`, or a different `Referrer-Policy`. Some platforms additionally attach a
`Content-Security-Policy-Report-Only` header of their own for monitoring; violations from
that policy appear in the console alongside real ones but are logged, not enforced. When
reading console output, check which policy a message names before treating it as a
failure.

Treat the live response as the source of truth, not the file:

```bash
curl -sI https://your-host/ | grep -iE 'content-security-policy|x-frame-options|referrer-policy|strict-transport'
```

If a value differs from the generated `_headers` and you need the stricter one, change it
in the platform's own settings — the file cannot win that conflict.

## Host support

| Host | `_headers` support | What to do |
|---|---|---|
| Netlify | Yes | Nothing; the file works as-is. |
| Cloudflare Pages | Yes | Nothing; the file works as-is. |
| Vercel | **No** | Translate to `headers` in `vercel.json`. |
| GitHub Pages | **No — cannot set headers at all** | Not suitable. Without COOP/COEP the engine may fail to initialize, and no CSP or HSTS can be served. Put a CDN in front or choose another host. |
| S3 (static website hosting) | **No** | Serve through CloudFront and attach a response-headers policy. |
| nginx / Apache / Caddy | **No** | Use the config below. |

`_headers` is ignored silently by every host that does not support it. There is no
build-time error and no runtime warning — the app just ships unprotected. Verify with
`curl -I https://your-host/` after any deployment or host migration.

## nginx

```nginx
location / {
  add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'" always;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header Referrer-Policy "no-referrer" always;
  add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  add_header Cross-Origin-Opener-Policy "same-origin" always;
  add_header Cross-Origin-Embedder-Policy "require-corp" always;
  add_header Cross-Origin-Resource-Policy "same-origin" always;
}

location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable" always; }
location /icon/   { add_header Cache-Control "public, max-age=31536000, immutable" always; }
location = /service-worker.js { add_header Cache-Control "no-cache, no-store, must-revalidate" always; }
```

`nginx` drops inherited `add_header` directives as soon as a block declares its own, so
the security headers must be repeated in each `location` that sets `Cache-Control`, or
moved to the `server` block with `always`.

## Apache

```apache
<IfModule mod_headers.c>
  Header always set Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'"
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
  Header always set Referrer-Policy "no-referrer"
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"
  Header always set Cross-Origin-Opener-Policy "same-origin"
  Header always set Cross-Origin-Embedder-Policy "require-corp"
  Header always set Cross-Origin-Resource-Policy "same-origin"
</IfModule>
```

## Caddy

```caddy
header {
  Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'"
  Strict-Transport-Security "max-age=31536000; includeSubDomains"
  Referrer-Policy "no-referrer"
  X-Content-Type-Options "nosniff"
  X-Frame-Options "DENY"
  Cross-Origin-Opener-Policy "same-origin"
  Cross-Origin-Embedder-Policy "require-corp"
  Cross-Origin-Resource-Policy "same-origin"
}
```

## MIME types

The host must serve `.wasm` as `application/wasm`. Most do; older nginx builds do not,
and streaming compilation fails without it.

```nginx
types { application/wasm wasm; }
```

## Post-deploy check

```bash
curl -sI https://your-host/ | grep -iE 'content-security-policy|cross-origin-(opener|embedder)|strict-transport'
```

All four must be present. Then load the app and convert one image: if the engine toast
reports "will load on demand" and conversions fail, the CSP or COEP headers did not
arrive.

## Rebuilding from the archive

Dependencies are pinned to exact versions and `bun.lock` is committed, so a rebuild
resolves the same tree the release was verified against. Do not run `bun update` on an
archived checkout without re-running the full verification sequence in
`docs/developer-guide.md`.

Install **Node 24 LTS** and **Bun 1.4.5** once. Run `bun run production` to install dependencies from the frozen lockfile and build `dist/` with TypeScript 7.0.2.
