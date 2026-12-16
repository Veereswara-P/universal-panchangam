# Build context is this directory (apps/web-client), e.g.:
#   docker build --build-arg NEXT_PUBLIC_PANCHANG_API=https://panchang-service-xxxx.a.run.app \
#     -t web-client .

FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Baked into the client bundle at build time (Next.js NEXT_PUBLIC_* convention).
ARG NEXT_PUBLIC_PANCHANG_API
ENV NEXT_PUBLIC_PANCHANG_API=$NEXT_PUBLIC_PANCHANG_API

RUN npm run build

FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 8080
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]
