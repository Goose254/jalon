#!/bin/sh
# Applique les migrations en attente, puis lance l'API. Un dossier de migrations vide n'est pas une erreur.
set -eu

(cd /migrate && node_modules/.bin/prisma migrate deploy)
exec node dist/main.js
