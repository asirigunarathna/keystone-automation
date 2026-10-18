# Live test viewer for the control room (#640): Playwright's own browser image with two virtual
# screens, one for desktop browser tests and one for phone-sized tests, each served over noVNC.
# Tests on the host connect with PW_TEST_CONNECT_WS_ENDPOINT, so browsers open headed here while the
# test code stays on the host. The tag must match the host's @playwright/test version.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
RUN apt-get update \
 && apt-get install -y --no-install-recommends x11vnc novnc websockify fluxbox xdotool \
 && npm install -g playwright@1.63.0 \
 && npm cache clean --force && rm -rf /var/lib/apt/lists/*
COPY viewer.sh /viewer.sh
USER pwuser
CMD ["sh", "/viewer.sh"]
