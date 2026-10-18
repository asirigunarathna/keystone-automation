# Keystone workbench (#640): a browser desktop over KasmVNC with VS Code (Kasm's image), plus what
# Keystone AI-DLC needs — Node, Bun, AI-DLC, opencode (the fully local harness, on the host's Ollama)
# and, optionally, the Claude Code extension — every one pinned and checksum-verified (SUS-004,
# SEC-004). The owner's local repository is mounted in at run time.
FROM kasmweb/vs-code:1.18.0@sha256:261032613ef5873e6c86bb4dea3eed62fef712098ac2212c051003c8c29b42d1
ARG TARGETARCH
ARG NODE_VERSION=22.23.3
ARG BUN_VERSION=1.4.2
ARG AIDLC_VERSION=2.11.0
ARG CLAUDE_CODE_EXTENSION=anthropic.claude-code@2.1.301
ARG OPENCODE_VERSION=1.18.34
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git unzip xz-utils \
 && rm -rf /var/lib/apt/lists/*
RUN case "${TARGETARCH:-$(dpkg --print-architecture)}" in \
      arm64) node=arm64; nsum=a44aeb94849a299b22df10b9e622ec2f605c2183501bc40590705131de7c740f; \
             bun=aarch64; bsum=54328bbc2d9c8e0c9f892c544d66c57a83b84139e34909e5ee81758f1ac8fda7; \
             oc=arm64; osum=bbdb3f00c2c51e42e315525233151309724226a8776da8e9145e3b0fa3d5310f ;; \
      amd64) node=x64; nsum=df450af89261115ef9f9e3830c3eeb2cc9213b63c720b1af623cb5dcbe2e02de; \
             bun=x64; bsum=36368faef7527875d5ffa52e53cd48021741f2a83eb6208a8dd64068d422a913; \
             oc=x64; osum=0f22479647226d1d2dd99595d20082ee7bda3870b62dc6a90b41efc1a71d7e9a ;; \
      *) echo "unsupported architecture" >&2; exit 1 ;; \
    esac \
 && curl --proto '=https' --tlsv1.2 -fsSLo /tmp/node.tar.xz "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${node}.tar.xz" \
 && echo "${nsum}  /tmp/node.tar.xz" | sha256sum -c - \
 && tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1 \
 && curl --proto '=https' --tlsv1.2 -fsSLo /tmp/bun.zip "https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/bun-linux-${bun}.zip" \
 && echo "${bsum}  /tmp/bun.zip" | sha256sum -c - \
 && unzip -j -o /tmp/bun.zip '*/bun' -d /usr/local/bin \
 && chmod +x /usr/local/bin/bun \
 && curl --proto '=https' --tlsv1.2 -fsSLo /tmp/opencode.tar.gz "https://github.com/sst/opencode/releases/download/v${OPENCODE_VERSION}/opencode-linux-${oc}.tar.gz" \
 && echo "${osum}  /tmp/opencode.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/opencode.tar.gz -C /usr/local/bin opencode \
 && chmod +x /usr/local/bin/opencode \
 && rm /tmp/node.tar.xz /tmp/bun.zip /tmp/opencode.tar.gz
# AI-DLC at a machine-wide root (Kasm rebuilds the user's home at start, so nothing lives there).
# The installer verifies the release's checksums and provenance itself.
RUN mkdir -p /opt/aidlc/bin && chown -R 1000:1000 /opt/aidlc
USER 1000
RUN export HOME=/tmp/aidlc-install && mkdir -p "$HOME" \
 && curl --proto '=https' --tlsv1.2 -fsSLo /tmp/aidlc-install.sh "https://github.com/awslabs/aidlc-workflows/releases/download/v${AIDLC_VERSION}/install.sh" \
 && AIDLC_INSTALL_ROOT=/opt/aidlc AIDLC_BIN_DIR=/opt/aidlc/bin sh /tmp/aidlc-install.sh --version "${AIDLC_VERSION}" --yes --quiet \
 && rm -rf /tmp/aidlc-install.sh "$HOME"
USER root
RUN ln -sf /opt/aidlc/bin/aidlc /usr/local/bin/aidlc \
 && mkdir -p /home/kasm-default-profile/.vscode/extensions \
 && code --no-sandbox --user-data-dir /tmp/vscode-build \
      --extensions-dir /home/kasm-default-profile/.vscode/extensions \
      --install-extension "${CLAUDE_CODE_EXTENSION}" \
 && rm -rf /tmp/vscode-build \
 && chown -R 1000:1000 /home/kasm-default-profile/.vscode
USER 1000
