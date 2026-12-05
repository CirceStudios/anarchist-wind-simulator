#!/usr/bin/env bash
# Launch the Anarchist Wind simulator: installs packages if needed, then opens it in the browser.
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:$PATH"
[ -d node_modules ] || npm install
npm run dev
