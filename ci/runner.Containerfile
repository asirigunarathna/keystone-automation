# Keystone's local GitHub Actions runner (#223, #595): the official runner image plus the GitHub CLI,
# which board sync, PR review and release jobs call, and the Docker Compose plugin, which the
# proving ground and client gates need to start their systems under test (#633: the base image
# ships the Docker CLI and buildx only). Built and run in containers; nothing on the host.
FROM ghcr.io/actions/actions-runner:2.338.0
ARG TARGETARCH
ARG COMPOSE_VERSION=v5.6.0
USER root
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/*
# Compose plugin pinned by version and checksum (SUS-004, SEC-004).
RUN case "${TARGETARCH:-$(dpkg --print-architecture)}" in \
      arm64) arch=aarch64; sum=733ec76717ceb59052a9609b9dadfb523b2df8eab57a54212872d10a58078ea2 ;; \
      amd64) arch=x86_64;  sum=40343e21ca777173e69cff5dbafeb37c6f81f3b0d57d9e597f036e95eb63e76a ;; \
      *) echo "unsupported architecture" >&2; exit 1 ;; \
    esac \
 && mkdir -p /usr/local/lib/docker/cli-plugins \
 && curl -fsSL -o /usr/local/lib/docker/cli-plugins/docker-compose \
      "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-${arch}" \
 && echo "${sum}  /usr/local/lib/docker/cli-plugins/docker-compose" | sha256sum -c - \
 && chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
USER runner
