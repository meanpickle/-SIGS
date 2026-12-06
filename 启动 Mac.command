#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
export KANSHAN_ROOT="$PWD"
exec "$PWD/runtime/mac-arm64/kanshan" "$@"

