#!/bin/sh
# 把源码里出现过的字做成子集字体。用法: tools/subset-fonts.sh NotoSansSC.ttf ZCOOLQingKeHuangYou.ttf
# 需要 pip install fonttools brotli。两款字体均为 SIL OFL 许可（Google Fonts）。
set -e
cd "$(dirname "$0")/.."
T=$(mktemp); { cat index.html; find src -name '*.js' -exec cat {} +; printf '%s' 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ×·：！？，。“”…%#@&+-_.'; } > "$T"
W=$(mktemp -u).ttf
fonttools varLib.instancer "$1" wght=900 -o "$W" -q
pyftsubset "$W" --text-file="$T" --flavor=woff2 --output-file=src/fonts/noto.woff2
pyftsubset "$2" --text-file="$T" --flavor=woff2 --output-file=src/fonts/huang.woff2
rm -f "$T" "$W"
