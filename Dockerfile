# App Next.js (salida standalone). Construir con: docker compose build app
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S orlis && adduser -S orlis -G orlis
COPY --from=builder /app/public ./public
COPY --from=builder --chown=orlis:orlis /app/.next/standalone ./
COPY --from=builder --chown=orlis:orlis /app/.next/static ./.next/static
USER orlis
EXPOSE 3000
CMD ["node", "server.js"]
