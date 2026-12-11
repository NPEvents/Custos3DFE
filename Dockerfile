
# Custos 3D — frontend
# Build Vite na arquitetura nativa do host
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# Imagem final para a arquitetura de destino (linux/amd64)
FROM --platform=$TARGETPLATFORM nginx:1.27-alpine

ENV BACKEND_URL=http://backend:3001

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
