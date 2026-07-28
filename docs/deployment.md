# Deployment Requirements

This app is a static bundle, but it is not header-agnostic. Two of its headers are
load-bearing, and `public/_headers` only works on some hosts. This document exists so a
future deployment does not silently lose them.

## The two headers that must be present

### `Cross-Origin-Embedder-Policy: require-corp` (with `Cross-Origin-Opener-Policy: same-origin`)

The WASM engine runs cross-origin-isolated. The dev and preview servers set these in
`vite.config.ts`; production must set them too.

### `Content-Security-Policy`

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'
```

Two directives are weaker than the default and are required:

- **`'wasm-unsafe-eval'`** — compiling WebAssembly needs it. Without it the engine never
  initializes and every conversion fails. It permits WASM compilation only; it does not
  re-enable `eval()` for JavaScript.
- **`'unsafe-inline'` in `style-src`** — Tailwind injects styles at runtime. This does not
  affect script execution, and `index.html` contains no inline script.

`script-src` stays `'self'`, so the CSP still blocks injected script, which is the
attack this app would actually care about.

The policy is verified, not assumed: an end-to-end conversion was run against
`bun run preview` with these exact headers applied, completing with zero
`securitypolicyviolation` events. The preview server carries the same CSP
(`PRODUCTION_CSP` in `vite.config.ts`) so a policy change that would break production
breaks locally first.

> Keep the CSP in `vite.config.ts` and `public/_headers` identical. If you change one,
> change the other and re-run `bun run preview` with a real conversion.

## Host support

| Host | `public/_headers` | What to do |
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

Verified toolchain: **Node 24.14.0**, **Bun 1.3.14**, **TypeScript 6.0.3**.
