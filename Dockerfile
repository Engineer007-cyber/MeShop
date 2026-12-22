# ---------- Build the React SPA ----------
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# Logos imported by the SPA (alias @images)
COPY src/image /app/src/image
RUN npm run build

# ---------- API image (serves the SPA in production) ----------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./
# Prototype photos used by the seed script
COPY src/image /app/src/image
COPY --from=frontend /app/frontend/dist /app/frontend/dist
RUN mkdir -p storage/uploads storage/invoices && chown -R node:node /app
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1
CMD ["node", "src/server.js"]
