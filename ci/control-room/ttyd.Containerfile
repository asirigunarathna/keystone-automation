# Read-only web terminal for the control room (#640): ttyd plus curl and jq for the live feeds.
FROM tsl0922/ttyd:1.7.8-alpine
RUN apk add --no-cache curl jq
