FROM node:22-alpine

WORKDIR /app

# Install dependencies (works cleanly whether package-lock.json is present or not)
COPY package.json ./
RUN npm install --no-audit --no-fund

# Copy application source and compile production frontend bundle
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
ENV VASTBOUND_DATA_DIR=/app/.vastbound-data

EXPOSE 3000
VOLUME ["/app/.vastbound-data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["npm", "start"]
