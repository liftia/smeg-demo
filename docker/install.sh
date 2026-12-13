#!/bin/sh
# Installe les dépendances de l'API, de la caisse et de l'écran cuisine dans les
# volumes Docker. Ne relance npm ci que si un package-lock.json a changé.
set -e
for dir in . pos kitchen; do
  lock="$dir/package-lock.json"
  stamp="$dir/node_modules/.docker-lock"
  sum=$(sha256sum "$lock" | cut -d' ' -f1)
  if [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$sum" ]; then
    echo "✔ $dir : dépendances à jour"
  else
    echo "… $dir : npm ci"
    npm ci --prefix "$dir" --no-audit --no-fund
    echo "$sum" > "$stamp"
  fi
done
