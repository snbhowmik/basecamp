# BaseCamp production image.
#   app:   the standalone Next.js server (default target)
#   tools: the full repo, for migrations and one-off scripts
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS tools
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# placeholder: pages load the db module while building but never query it
RUN mkdir -p public && DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build

FROM node:24-slim AS app
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 UPLOAD_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown node:node /data/uploads
COPY --from=tools --chown=node:node /app/.next/standalone ./
COPY --from=tools --chown=node:node /app/.next/static ./.next/static
COPY --from=tools --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
