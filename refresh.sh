#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
case "${1:---local}" in
  --local|--remote) ;;
  *) exit 2 ;;
esac
python3 pipeline.py
python3 import_feed.py "${@:2}" > feed.local.sql
node_modules/.bin/wrangler d1 execute cycling "${1:---local}" --file feed.local.sql --yes
