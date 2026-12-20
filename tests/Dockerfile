FROM scratch AS chrome
ADD --checksum=sha256:41145cd1d7b45a1e6138cb5dd57af3ceadd500693c011638c9befc8be8cede84 https://dl.google.com/linux/chrome/deb/pool/main/g/google-chrome-stable/google-chrome-stable_159.0.8154.112-1_amd64.deb /chrome.deb

FROM node:18.20.8-bookworm-slim@sha256:f9ab18e354e6855ae56ef2b290dd225c1e51a564f87584b9bd21dd651838830e
RUN --mount=from=chrome,source=/chrome.deb,target=/tmp/chrome.deb \
    apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      /tmp/chrome.deb fonts-liberation=1:1.07.4-11 fonts-dejavu-core=2.37-6 \
      fonts-noto-color-emoji=2.042-0+deb12u1 xdotool=1:3.20160805.1-5 "xvfb=2:21.1.7-*" \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
