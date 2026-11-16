#!/bin/sh
# Point d'entrée de l'image : api (défaut) démarre le serveur, migrate applique les migrations en attente (un dossier
# vide n'est pas une erreur), cli <commande> lance la CLI d'administration. L'API n'applique jamais de migration seule.
set -eu

command="${1:-api}"
if [ "$#" -gt 0 ]; then
  shift
fi

case "$command" in
  api)
    exec node dist/main.js
    ;;
  migrate)
    cd /migrate
    exec node_modules/.bin/prisma migrate deploy
    ;;
  cli)
    exec node dist/cli.js "$@"
    ;;
  *)
    echo "Usage : entrypoint.sh api | migrate | cli <commande>" >&2
    exit 2
    ;;
esac
