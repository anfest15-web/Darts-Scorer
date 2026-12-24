#!/bin/sh
# Updates the Darts scorer app on Home Assistant from GitHub, keeping your players and stats.
# In the Home Assistant Terminal, run:
#   curl -fsSL https://raw.githubusercontent.com/anfest15-web/Darts-Scorer/main/update-ha.sh | sh
set -e
URL="https://github.com/anfest15-web/Darts-Scorer/archive/refs/heads/main.tar.gz"
D=/local_apps; [ -d "$D/darts_scorer" ] || D=/addons
mkdir -p "$D/darts_scorer"
T=$(mktemp -d)
echo "Downloading the latest Darts scorer..."
if ! (curl -fsSL "$URL" 2>/dev/null || wget -qO- "$URL" 2>/dev/null) | tar xz -C "$T" 2>/dev/null; then echo "DOWNLOAD FAILED - nothing was changed. Check the internet connection and try again."; rm -rf "$T"; exit 1; fi
SRC=$(ls -d "$T"/*/darts_scorer 2>/dev/null | head -1)
if [ ! -f "$SRC/index.html" ] || [ ! -f "$SRC/server.js" ] || [ ! -f "$SRC/config.yaml" ]; then echo "DOWNLOAD FAILED - nothing was changed. Try again in a minute."; rm -rf "$T"; exit 1; fi
cp -r "$SRC"/* "$D/darts_scorer/"
rm -rf "$T"
echo "Files updated. Rebuilding the app, this takes 2-5 minutes..."
ha store reload >/dev/null 2>&1 || true
ha apps info local_darts_scorer >/dev/null 2>&1 && A=apps || A=addons
ha $A update local_darts_scorer >/dev/null 2>&1 || ha $A rebuild local_darts_scorer
sleep 10
ha $A logs local_darts_scorer 2>/dev/null | tail -3 || true
echo "DARTS UPDATE DONE - reload the darts page on your phones."
