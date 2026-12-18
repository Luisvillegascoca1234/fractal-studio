FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core gosu \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY lib ./lib
COPY public ./public
COPY site ./site
COPY server.mjs ./
CMD ["sh", "-ec", "chown node:node /data && exec gosu node node server.mjs"]
