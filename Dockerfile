FROM node:18.20.8-bookworm-slim

ARG CHROME_VERSION=159.0.8154.112
ADD https://dl.google.com/linux/chrome/deb/pool/main/g/google-chrome-stable/google-chrome-stable_${CHROME_VERSION}-1_amd64.deb /tmp/chrome.deb

RUN apt-get update && apt-get install -y --no-install-recommends \
    /tmp/chrome.deb fonts-dejavu-core fonts-noto-color-emoji xvfb xdotool \
    && rm -rf /tmp/chrome.deb /var/lib/apt/lists/*

ENV HOME=/tmp
WORKDIR /repo
