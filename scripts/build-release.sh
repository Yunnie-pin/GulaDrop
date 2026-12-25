#!/bin/sh
# Builds the frontend and one self-contained program per platform into release/.
set -eu
cd "$(dirname "$0")/.."

npm --prefix web ci
npm --prefix web run build

rm -rf release
mkdir release
for target in linux/amd64 linux/arm64 darwin/amd64 darwin/arm64 windows/amd64 windows/arm64; do
  os=${target%/*}
  arch=${target#*/}
  extension=
  if [ "$os" = windows ]; then extension=.exe; fi
  CGO_ENABLED=0 GOOS=$os GOARCH=$arch \
    go build -trimpath -ldflags="-s -w" -o "release/guladrop-$os-$arch$extension" .
done

cd release
sha256sum guladrop-* > SHA256SUMS
