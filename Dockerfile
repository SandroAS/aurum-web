# syntax=docker/dockerfile:1.7
# Multi-stage build of the Next.js app as a standalone Node server (~150 MB, non-root).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
# Public pages are ISR: at build time they prerender from API_URL when reachable and
# otherwise degrade to empty sections that fill in on the first revalidation at runtime.
ARG API_URL=http://api:4000/api/v1
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_API_MOCKING=false
ENV API_URL=$API_URL NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_API_MOCKING=$NEXT_PUBLIC_API_MOCKING
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN groupadd -r aurum && useradd -r -g aurum aurum
COPY --from=build --chown=aurum:aurum /app/.next/standalone ./
COPY --from=build --chown=aurum:aurum /app/.next/static ./.next/static
COPY --from=build --chown=aurum:aurum /app/public ./public
USER aurum
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD node -e "fetch('http://127.0.0.1:3000/api/auth/session').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
