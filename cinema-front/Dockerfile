# syntax=docker/dockerfile:1

# ---- Build stage: Node + Angular production build ----
FROM node:22-alpine AS build
WORKDIR /app

# Install dependencies first so this layer is cached until the lockfile changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npx ng build --configuration production

# ---- Runtime stage: nginx serving the static build ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/cinema-front/browser /usr/share/nginx/html
EXPOSE 80
