FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY backend/package.json backend/package.json
RUN pnpm install --frozen-lockfile --filter @tulospalvelu/backend...
COPY packages/shared packages/shared
COPY backend backend
RUN pnpm --filter @tulospalvelu/shared build && pnpm --filter @tulospalvelu/backend build
ENV PORT=4780
ENV HOST=0.0.0.0
ENV CACHE_DIR=/app/backend/data/cache
EXPOSE 4780
CMD ["node", "backend/dist/index.js"]
