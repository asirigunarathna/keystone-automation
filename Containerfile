# Keystone runner image (ADR 0010): the same browser and Node in local container runs and CI.
# Chromium headless shell only (1.25 GB measured); cross-browser runs use the official all-browser
# Playwright image instead.
# Source is mounted at run time, so code changes never rebuild the image; it is tagged by a hash of
# package-lock.json and rebuilt only when dependencies change (warm), or with --fresh (cold).
FROM node:20-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    CI=true \
    NODE_OPTIONS=--no-deprecation

WORKDIR /work
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund \
 && node node_modules/@playwright/test/cli.js install --with-deps --only-shell chromium \
 && npm cache clean --force \
 && rm -rf /var/lib/apt/lists/*
# Tests run as the unprivileged node user (#602); the installed files stay root-owned and read-only.
USER node
