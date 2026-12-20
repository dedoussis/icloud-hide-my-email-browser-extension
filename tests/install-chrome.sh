#!/usr/bin/env bash
# Install Google Chrome Stable privately, without modifying the host browser.
set -euo pipefail
cd "$(dirname "$0")"
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'Use an installed Google Chrome on this platform.' >&2; exit 1; }

work=$(mktemp -d "$PWD/.chrome-install-XXXXXXXX")
trap 'rm -rf "$work"' EXIT
export GNUPGHOME="$work/gnupg"
mkdir -m 700 "$GNUPGHOME"
(
  cd "$work"
  repo=https://dl.google.com/linux/chrome/deb
  curl -fsS https://dl.google.com/linux/linux_signing_key.pub -o key.asc
  gpg --batch --import key.asc
  curl -fsS "$repo/dists/stable/InRelease" -o InRelease
  gpg --batch --status-fd 1 --verify InRelease > status
  # Google Linux Packages Signing Authority primary key
  grep -q '^\[GNUPG:\] VALIDSIG .* EB4C1BFD4F042F6DDDCCEC917721F63BD38B4796$' status
  curl -fsS "$repo/dists/stable/main/binary-amd64/Packages" -o Packages
  awk 'length($1)==64 && $3=="main/binary-amd64/Packages" {print $1," Packages"}' InRelease | sha256sum -c -
  awk -v RS='' '/^Package: google-chrome-stable\n/' Packages > stable
  curl -fsS "$repo/$(awk '/^Filename:/{print $2}' stable)" -o stable.deb
  awk '/^SHA256:/{print $2," stable.deb"}' stable | sha256sum -c -
  dpkg-deb -x stable.deb chrome
  chrome/opt/google/chrome/chrome --version
)
mkdir -p .chrome
cp -R "$work/chrome/opt/google/chrome/." .chrome/
