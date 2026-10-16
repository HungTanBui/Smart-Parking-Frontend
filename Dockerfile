# ── Stage 1: Build ──────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app

# Cache node_modules layer riêng
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build        # vite build → dist/

# ── Stage 2: Serve bằng Nginx ───────────────────────────────────
FROM nginx:1.27-alpine AS runtime

# Xoá config mặc định, thay bằng SPA config
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
