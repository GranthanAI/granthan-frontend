# Ops 1

- CI: `.github/workflows/ci.yml` (push + pull_request, concurrency cancel-in-progress per ref, Node 22, npm ci, typecheck, lint, test, build with `--mode development` and VITE_RELEASE=github.sha). Equivalent commands were run locally and pass (typecheck, lint, 791 tests twice, development build). The workflow itself has not run on GitHub (nothing pushed).
- Image: `granthan-frontend:dev` built once with `--build-arg BUILD_MODE=development`, size 103 MB (not run). Base is `nginxinc/nginx-unprivileged:alpine` (nginx:alpine variant that runs non-root), listens on 8080, HEALTHCHECK via wget. nginx.conf: SPA fallback, 1y immutable cache on /assets/, no-cache on index.html, gzip, security headers (also repeated in the locations that set Cache-Control).
- Build args the owner must set: VITE_API_BASE_URL (gateway URL incl. /api/v1), VITE_GOOGLE_CLIENT_ID, VITE_SENTRY_DSN (optional; empty disables), VITE_SENTRY_ENVIRONMENT, VITE_RELEASE (git sha), VITE_SUPPORT_EMAIL, BUILD_MODE (default production).
- Before a production image: fill the legal placeholders [[...]]; otherwise the production build fails by design (use BUILD_MODE=development meanwhile).
- CI uses placeholder VITE_ values; replace the GitHub env values if deploy builds move into CI.
