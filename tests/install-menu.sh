#!/usr/bin/env bash
# Private Debian 13 installation for Codex Cloud, without changing system packages.
set -euo pipefail
cd "$(dirname "$0")"
source /etc/os-release
if [[ $ID != debian || $VERSION_CODENAME != trixie || $(uname -m) != x86_64 ]]; then
  echo 'Install Xvfb and xdotool with your Linux package manager.' >&2
  exit 1
fi
mkdir -p .menu/{bin,lib}
work=$(mktemp -d "$PWD/.menu/download-XXXXXXXX")
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir -p lists/partial
echo 'deb [signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] https://deb.debian.org/debian trixie main' > sources.list
# APT authenticates the release and checks package hashes before extraction.
# Keep host apt hooks (including system cache cleanup) out of the private install.
export APT_CONFIG="$work/apt.conf"
mkdir apt.conf.d
echo "Dir::Etc::parts \"$work/apt.conf.d\";" > "$APT_CONFIG"
opts=(-o Dir::Etc::sourcelist="$work/sources.list" -o Dir::Etc::sourceparts=-
      -o Dir::State::Lists="$work/lists" -o Dir::Cache="$work" -o Acquire::Languages=none)
apt-get "${opts[@]}" update
apt-get "${opts[@]}" download xvfb xdotool libxdo3
for package in *.deb; do dpkg-deb -x "$package" .; done
install usr/bin/{Xvfb,xdotool} ../bin/
install -m 644 usr/lib/x86_64-linux-gnu/libxdo.so.3 ../lib/
