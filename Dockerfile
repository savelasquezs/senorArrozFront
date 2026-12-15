# Stage 1: Build
FROM node:20-alpine AS build

WORKDIR /app

# Build arguments for environment variables
ARG VITE_API_URL
ARG VITE_SIGNALR_HUB_URL
ARG VITE_WHATSAPP_SIGNALR_HUB_URL
ARG VITE_GOOGLE_MAPS_API_KEY
ARG VITE_GOOGLE_MAPS_MAP_ID

# Set as environment variables for the build
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SIGNALR_HUB_URL=$VITE_SIGNALR_HUB_URL
ENV VITE_WHATSAPP_SIGNALR_HUB_URL=$VITE_WHATSAPP_SIGNALR_HUB_URL
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY
ENV VITE_GOOGLE_MAPS_MAP_ID=$VITE_GOOGLE_MAPS_MAP_ID

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the application (skip type checking for Docker build)
RUN npx vite build
RUN node -e '\
    const fs = require("node:fs"); \
    const api = new URL(process.env.VITE_API_URL); \
    api.pathname = api.pathname.replace(/\/+$/, "") + "/auth/login"; \
    const config = fs.readFileSync("nginx.conf", "utf8"); \
    fs.writeFileSync("/app/nginx.generated.conf", config.replace("STAFF_AUTH_UPSTREAM", () => api.origin + api.pathname));'

# Stage 2: Production
FROM nginx:alpine AS production

RUN apk add --no-cache ca-certificates wget

# Copy built assets from build stage
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY --from=build /app/nginx.generated.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost/ || exit 1

# Start nginx
CMD ["nginx", "-g", "daemon off;"]

