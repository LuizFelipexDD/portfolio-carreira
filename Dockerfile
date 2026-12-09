# Portfólio de Carreira: imagem única (ADR 0001). Node 24 roda .ts direto.

# 1) Compila a tela (Vite) com todas as dependências.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# O script prepare configura o gancho do git, que não existe na imagem.
RUN npm pkg delete scripts.prepare && npm ci
COPY vite.config.ts tsconfig.json ./
COPY docs/design/tokens.css docs/design/tokens.css
COPY src/web src/web
RUN npm run build

# 2) Imagem final: só dependências de produção, o código e a tela compilada.
FROM node:24-bookworm-slim
ENV NODE_ENV=production \
    DATA_DIR=/data \
    LISTEN_PORT=3000 \
    LISTEN_HOST=0.0.0.0
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm pkg delete scripts.prepare && npm ci --omit=dev && npm cache clean --force
COPY src/core src/core
COPY src/server src/server
COPY src/cli src/cli
COPY --from=build /app/dist/web dist/web
RUN mkdir -p /data /backups && chown -R node:node /data /backups
USER node
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "src/server/main.ts"]
