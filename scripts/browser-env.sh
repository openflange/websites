# Source this before running Playwright on a machine without Chromium's system libraries and without sudo:
#   . scripts/browser-env.sh
# It downloads the missing shared libraries as .deb files (no root needed), unpacks them under
# ~/.cache/openflange-browser-libs and puts them on LD_LIBRARY_PATH. Debian/Ubuntu only. CI does not need it
# (the workflow uses `playwright install --with-deps`).
_of_libs="$HOME/.cache/openflange-browser-libs"
if [ ! -d "$_of_libs/usr/lib/x86_64-linux-gnu" ]; then
  mkdir -p "$_of_libs/debs"
  ( cd "$_of_libs/debs" && apt-get download libatk1.0-0t64 libatk-bridge2.0-0t64 libatspi2.0-0t64 libxcomposite1 libxdamage1 \
      libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libxrender1 libdrm2 libxi6 >/dev/null \
    && for f in *.deb; do dpkg-deb -x "$f" "$_of_libs"; done )
fi
export LD_LIBRARY_PATH="$_of_libs/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
