# Portfólio de Carreira: imagem única (ADR 0001). Node 24 roda .ts direto.
# --ignore-scripts: o better-sqlite3 já traz o binário pronto (prebuilds/linux-x64.node),
# então nada precisa ser compilado e a imagem não precisa de Python nem de compilador.
# Também pula o script prepare (gancho do git, que não existe na imagem).

# 1) Compila a tela (Vite) com todas as dependências.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY vite.config.ts tsconfig.json ./
COPY docs/design/tokens.css docs/design/tokens.css
COPY src/web src/web
RUN npm run build

# 2) Imagem final: só dependências de produção, o código e a tela compilada.
FROM node:24-bookworm-slim
# TZ: nome das pastas de backup e "ano atual" em hora de Brasília; o compose pode trocar.
ENV NODE_ENV=production \
    TZ=America/Sao_Paulo \
    DATA_DIR=/data \
    BACKUP_DIR=/backups \
    LISTEN_PORT=3000 \
    LISTEN_HOST=0.0.0.0
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force \
 && node -e "const D=require('better-sqlite3');console.log('SQLite',new D(':memory:').prepare('select sqlite_version() v').get().v)"
COPY src/core src/core
COPY src/server src/server
COPY src/cli src/cli
COPY src/mcp src/mcp
COPY --from=build /app/dist/web dist/web
RUN mkdir -p /data /backups && chown -R node:node /data /backups
USER node
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "src/server/main.ts"]
