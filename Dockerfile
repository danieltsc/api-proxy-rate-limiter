FROM node:20-alpine AS development

WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

EXPOSE 3000

CMD ["pnpm", "start:dev"]

FROM node:20-alpine AS build

WORKDIR /app
RUN corepack enable
COPY --from=development /app/node_modules ./node_modules
COPY . .
RUN pnpm build
RUN pnpm prune --prod

FROM node:20-alpine AS runner

ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app

RUN addgroup -S nestjs && adduser -S nestjs -G nestjs
COPY --from=build --chown=nestjs:nestjs /app/dist ./dist
COPY --from=build --chown=nestjs:nestjs /app/node_modules ./node_modules
COPY --from=build --chown=nestjs:nestjs /app/package.json ./package.json

USER nestjs
EXPOSE 3000

CMD ["node", "dist/main.js"]
