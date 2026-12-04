#!/bin/sh
# 启动抖音多账号管理台，并用浏览器打开（macOS 用 open，Linux 用 xdg-open）
cd "$(dirname "$0")"
url="http://127.0.0.1:${HUB_PORT:-8790}/"
( sleep 1; (command -v open >/dev/null && open "$url") || (command -v xdg-open >/dev/null && xdg-open "$url") || echo "打开 $url" ) &
exec python3 server.py
