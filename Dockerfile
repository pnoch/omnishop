# Production image for the API server + web SPA. The server scrapes via a
# headed Chromium (Cloudflare's gate keys on headed-ness), so the image ships
# Xvfb and the patchright browser, and starts under a virtual display.
FROM node:22-bookworm-slim

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
# Install/run Chromium outside root's home so the non-root runtime user can
# read it.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Xvfb + xauth provide the virtual display; patchright's --with-deps installs
# the Chromium shared libraries.
RUN apt-get update \
  && apt-get install -y --no-install-recommends xvfb xauth ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

WORKDIR /app

# Install dependencies first so the layer caches across source edits.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY patches ./patches
# preinstall runs before the source copy, so the guard must exist already.
COPY scripts/check-node.mjs ./scripts/check-node.mjs
COPY desktop/package.json ./desktop/package.json
# Install with dev dependencies: the build (esbuild + Expo web export) needs
# them. NODE_ENV=production is set only after the build, because pnpm treats it
# as --prod and would skip them.
RUN pnpm install --frozen-lockfile

# patchright has no postinstall; install the headed Chromium explicitly.
RUN npx patchright install --with-deps chromium

COPY . .
RUN pnpm build

# Run as the image's non-root `node` user: Chromium launches with --no-sandbox,
# cookies live under $HOME/.cache (set below), and Xvfb only needs /tmp.
ENV NODE_ENV=production
ENV HOME=/home/node
RUN mkdir -p /tmp/.X11-unix /home/node/.cache \
  && chmod 1777 /tmp/.X11-unix \
  && chown -R node:node /app /ms-playwright /home/node/.cache
USER node
EXPOSE 3000
CMD ["bash", "scripts/start-production.sh"]
