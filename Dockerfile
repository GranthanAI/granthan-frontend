# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# "production" fails while the legal placeholders [[...]] remain; use --build-arg BUILD_MODE=development until filled.
ARG BUILD_MODE=production
ARG VITE_API_BASE_URL
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_SENTRY_DSN
ARG VITE_SENTRY_ENVIRONMENT
ARG VITE_RELEASE
ARG VITE_SUPPORT_EMAIL
ARG VITE_PASTE_AS_FILE_CHARS
ARG VITE_ENABLE_YOUTUBE
ARG VITE_SITE_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID \
    VITE_SENTRY_DSN=$VITE_SENTRY_DSN \
    VITE_SENTRY_ENVIRONMENT=$VITE_SENTRY_ENVIRONMENT \
    VITE_RELEASE=$VITE_RELEASE \
    VITE_SUPPORT_EMAIL=$VITE_SUPPORT_EMAIL \
    VITE_PASTE_AS_FILE_CHARS=$VITE_PASTE_AS_FILE_CHARS \
    VITE_ENABLE_YOUTUBE=$VITE_ENABLE_YOUTUBE \
    VITE_SITE_URL=$VITE_SITE_URL
RUN npx tsc -b && npx vite build --mode "$BUILD_MODE"

FROM nginxinc/nginx-unprivileged:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
