#!/bin/sh
# 카드 파티 소스를 원래 작업 경로(/home/claude/...)로 배치하고 에셋을 받는다.
set -e
H=/home/claude; D=$(cd "$(dirname "$0")" && pwd)
mkdir -p $H/build/src $H/build/assets $H/build/keys $H/tools $H/tests $H/dl/npm
cp -r "$D/src/." $H/build/src/; cp -r "$D/tools/." $H/tools/; cp -r "$D/tests/." $H/tests/; cp "$D/assets/"* $H/build/assets/
cd $H/dl/npm && npm pack @lobehub/fluent-emoji-3d@1.1.0 >/dev/null && mkdir -p lobehub-fluent-emoji-3d-1.1.0 && tar xzf lobehub-fluent-emoji-3d-1.1.0.tgz -C lobehub-fluent-emoji-3d-1.1.0
pip install --break-system-packages -q fonttools brotli pillow cryptography playwright androguard apksigtool 2>/dev/null || true
echo "준비 완료: python3 $H/tools/build.py → $H/build/dist/index.html"
