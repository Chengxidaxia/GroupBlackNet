#!/usr/bin/env bash
# sync-cli-repo.sh — 把主仓库里的 cli/ 目录镜像到独立仓库 BlackNet-Terminal
#
# 为什么这么干：CLI 的源码跟站点一起改、一起测（同一个 PR 里能同时改接口和客户端），
# 但对外要有一个只放 CLI 的仓库，方便别人只看客户端、也让 Release 有地方挂。
# 用 git subtree split 拆出「只有 cli/ 的历史」，推过去就是一条干净的线，不复制文件。
#
# 用法：
#   scripts/sync-cli-repo.sh            # 拆分并推送
#   scripts/sync-cli-repo.sh --dry      # 只拆分，不推送
#
# 注意：推送后独立仓库的 main 会被这次拆分的提交覆盖（单向镜像，不要在那边直接改）。
set -euo pipefail

REMOTE="${REMOTE:-https://github.com/Chengxidaxia/BlackNet-Terminal.git}"
BRANCH="cli-mirror"

cd "$(dirname "$0")/.."

echo "==> 拆出 cli/ 的独立历史"
# -b 遇到同名分支会直接失败（而且错误被吞掉，看起来像卡住）：先清掉上一轮的镜像分支
git branch -D "$BRANCH" >/dev/null 2>&1 || true
sha=$(git subtree split --prefix=cli -b "$BRANCH" 2>/dev/null | tail -1)
echo "    $sha"

if [ "${1:-}" = "--dry" ]; then
  echo "==> --dry：不推送"
  git log --oneline -3 "$BRANCH"
  exit 0
fi

echo "==> 推送到 $REMOTE"
# 这台机器上 git 的凭据助手经常拿不到 token，直接用 gh 的令牌喂给 askpass
GH="$(command -v gh || echo K:/github_cli/bin/gh.exe)"
ASKPASS="$(mktemp)"
printf '#!/bin/sh\necho "$GH_TOKEN"\n' > "$ASKPASS"
chmod +x "$ASKPASS"
GH_TOKEN="$(GH_CONFIG_DIR="${GH_CONFIG_DIR:-K:/github_cli/config}" "$GH" auth token)" \
  GIT_ASKPASS="$ASKPASS" GIT_TERMINAL_PROMPT=0 \
  git -c credential.helper= push "$REMOTE" "$BRANCH:main"
# 临时 askpass 删不掉不算失败（某些环境下 rm 会被拦，返回非 0 会让脚本误报）
rm -f "$ASKPASS" || true

echo
echo "完成。打新版本："
echo "  git tag -a vX.Y.Z -m 'bn X.Y.Z' && git push $REMOTE $BRANCH:main"
echo "  GH_CONFIG_DIR=K:/github_cli/config gh release create vX.Y.Z cli/build/bn.exe -R Chengxidaxia/BlackNet-Terminal"
