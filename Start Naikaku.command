#!/bin/zsh
# macOS developer preview launcher. No administrator privileges are required.
cd -- "$(dirname -- "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
  printf '%s\n' 'Naikaku requires Node.js 22+ / Node.js 22 以上が必要です。' 'https://nodejs.org/'
  printf '%s' 'Press Enter to close / Enter で閉じる: '
  read -r
  exit 1
fi

if [[ ! -x node_modules/.bin/tsx || ! -x node_modules/.bin/vite ]]; then
  printf '%s\n' 'Installing local dependencies / 依存関係を準備しています…'
  npm ci || { printf '%s' 'Installation failed. Press Enter: '; read -r; exit 1; }
fi

printf '%s\n' 'Naikaku AI Workbench'
exec npm run dev -- --open
