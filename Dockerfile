# Google Chrome here is an amd64 package. On arm64, build with a Chromium
# base image and set CHROME_PATH to that binary.
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    CHROME_PATH=/usr/bin/google-chrome-stable \
    CASTLE_SOLVER_NO_SANDBOX=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl gnupg \
    && install -d -m 0755 /etc/apt/keyrings \
    && curl -fsSL https://dl.google.com/linux/linux_signing_key.pub \
       | gpg --dearmor -o /etc/apt/keyrings/google-chrome.gpg \
    && echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main" \
       > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends google-chrome-stable \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY tsconfig.json tsup.config.ts ./
COPY src ./src
COPY proto ./proto
RUN npm run build && npm prune --omit=dev

EXPOSE 50051
ENTRYPOINT ["node", "dist/cli.js"]
CMD ["serve", "--listen", "0.0.0.0:50051", "--workers", "1"]
