#!/usr/bin/env bash
# 作品集網站上線：把 site/ 整個丟到 Cloudflare Pages 專案（Git Bash 執行）
# 第一次會自動建立專案；之後改了網站再跑一次就會更新
set -e
cd "$(dirname "$0")"
PROJECT="${PROJECT:-arte-portfolio}"

if ! npx wrangler pages project list 2>/dev/null | grep -q "\b$PROJECT\b"; then
  echo "建立新的 Pages 專案：$PROJECT"
  npx wrangler pages project create "$PROJECT" --production-branch=main
fi

# --branch=main 不能省，不然會變成預覽版部署
npx wrangler pages deploy site --project-name="$PROJECT" --branch=main
echo "完成：https://$PROJECT.pages.dev"
