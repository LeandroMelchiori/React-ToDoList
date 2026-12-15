FROM node:24-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY src/shared/calendar/todoModel.ts src/shared/calendar/todoModel.ts
COPY saas/review/agenda.ts saas/review/style.css saas/review/
WORKDIR /src/saas/personal
COPY saas/personal/package.json saas/personal/index.html saas/personal/app.js ./
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY saas/personal/package.json saas/personal/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /src/saas/personal/dist ./dist
COPY --from=build /src/saas/personal/dist-domain ./dist-domain
COPY saas/personal/server.mjs saas/personal/oidc.mjs saas/personal/identity.mjs saas/personal/ingress.mjs saas/personal/store.mjs saas/personal/backup.mjs ./
USER node
CMD ["node","server.mjs"]
