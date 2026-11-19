# Makefile Jalon : raccourcis vers les services Docker (base, Valkey, courrier) et vers le monorepo pnpm, sur l'hôte.
# `make help` liste les cibles ; `make -n <cible>` affiche une recette sans l'exécuter.
# `make qa` enchaîne les gates en séquence (bin/dev/gates) et affiche un tableau de résultats.

SHELL := /bin/bash
.DEFAULT_GOAL := help

DC     ?= docker compose
PNPM   ?= pnpm
# Sous-make des gates, appelé par une variable et non par $(MAKE) dans la recette : GNU make exécute toute ligne
# qui contient $(MAKE) même avec -n, ce qui lancerait bin/dev/gates pendant un simple `make -n qa`.
SUBMAKE = $(MAKE) -s --no-print-directory

# Pile de production essayée en local : l'installeur construit les images depuis le dépôt et installe la pile
# (deploy/compose.yaml, proxy Caddy inclus) dans PROD_DIR, sous un projet Docker distinct du développement.
PROD_DIR        ?= var/prod
PROD_HTTP_PORT  ?= 8090
PROD_HTTPS_PORT ?= 8091
PROD_VERSION     = $$(sed -n 's/^  "version": "\([^"]*\)",$$/\1/p' package.json | head -n 1)

.PHONY: help up down install dev tsc eslint prettier format vitest test e2e build neutral qa prod-build prod-up prod-down

help: ## Liste des cibles
	@grep -hE '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

# -- Services Docker --

up: ## Démarre la base, Valkey et le courrier ; crée la base jalon_test si elle manque
	$(DC) up -d --wait
	@$(DC) exec -T database sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" -tAc "SELECT 1 FROM pg_database WHERE datname = '"'"'jalon_test'"'"'" | grep -q 1 || createdb -U "$$POSTGRES_USER" jalon_test'

down: ## Arrête les services Docker (les volumes sont conservés)
	$(DC) down

# -- Pile de production locale --

prod-build: ## Construit les images de production (jalon-api et jalon-web), étiquetées de la version du dépôt
	docker build -f docker/api/Dockerfile -t jalon-api:$(PROD_VERSION) .
	docker build -f docker/web/Dockerfile -t jalon-web:$(PROD_VERSION) .

prod-up: ## Installe la pile dans var/prod au premier appel (http://localhost:8090), la démarre ensuite
	@test -f $(PROD_DIR)/.env || ./install.sh --from-source --dir $(PROD_DIR) --host localhost \
	  --http-port $(PROD_HTTP_PORT) --https-port $(PROD_HTTPS_PORT) --project-name jalon-prod
	$(PROD_DIR)/jalon start

prod-down: ## Arrête la pile de production locale (les volumes sont conservés)
	$(PROD_DIR)/jalon stop

# -- Espace de travail (sur l'hôte, pnpm) --

install: ## Installe les dépendances ; crée .env depuis .env.exemple s'il manque
	@test -f .env || { cp .env.exemple .env; echo '.env créé depuis .env.exemple'; }
	$(PNPM) install

dev: ## API, web et paquets partagés en mode veille (les services Docker doivent tourner : make up)
	$(PNPM) --filter @jalon/editor... build
	$(PNPM) dev

tsc: ## Typecheck de tous les paquets (les paquets partagés sont construits d'abord)
	$(PNPM) tsc

eslint: ## ESLint sur tout l'espace de travail
	$(PNPM) lint

prettier: ## Prettier en contrôle seul (comme la CI)
	$(PNPM) format:check

format: ## Prettier : reformate les fichiers
	$(PNPM) format

vitest: ## Tests unitaires (paquet partagé, API sans base, web)
	$(PNPM) test

test: up ## Tests de l'API contre la base jalon_test
	$(PNPM) test:api

e2e: ## Playwright (Chromium) sur le build des essais servi par vite preview [navigateur : pnpm --filter @jalon/web exec playwright install chromium]
	$(PNPM) e2e

build: ## Construit le paquet partagé, l'API et le web, puis vérifie que le web ne porte pas la co-édition simulée
	$(PNPM) build
	$(PNPM) --filter @jalon/web check:bundle

neutral: ## Refuse les termes interdits (NEUTRAL_FORBIDDEN ou .neutral-forbidden) dans les fichiers du dépôt
	bin/dev/check-neutral

# -- Gates (en séquence, tableau de résultats) --

qa: ## Gates en séquence + tableau [E2E=1 : ajoute Playwright] [FAST=1 : arrêt au premier échec]
	bin/dev/gates $(if $(FAST),--fail-fast) \
	  "install::$(PNPM) install --frozen-lockfile" "tsc::$(SUBMAKE) tsc" "eslint::$(SUBMAKE) eslint" \
	  "prettier::$(SUBMAKE) prettier" "vitest::$(SUBMAKE) vitest" "test::$(SUBMAKE) test" \
	  "build::$(SUBMAKE) build" "neutral::$(SUBMAKE) neutral" $(if $(E2E),"e2e::$(SUBMAKE) e2e")
