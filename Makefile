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

# Pile de production essayée en local : compose.prod.yaml + compose.prod.local.yaml (ports sur 127.0.0.1, sans Traefik).
# POSTGRES_PASSWORD vient du .env ; JALON_HOST n'a de sens que pour les labels Traefik, inertes ici.
DC_PROD = JALON_HOST=$${JALON_HOST:-localhost} $(DC) -f compose.prod.yaml -f compose.prod.local.yaml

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

prod-build: ## Construit les images de production (web et API)
	$(DC_PROD) build

prod-up: ## Construit et démarre la pile de production locale (web sur 8090, API sur 8091, 127.0.0.1 seulement)
	$(DC_PROD) up -d --build --wait

prod-down: ## Arrête la pile de production locale (les volumes sont conservés)
	$(DC_PROD) down

# -- Espace de travail (sur l'hôte, pnpm) --

install: ## Installe les dépendances ; crée .env depuis .env.exemple s'il manque
	@test -f .env || { cp .env.exemple .env; echo '.env créé depuis .env.exemple'; }
	$(PNPM) install

dev: ## API, web et paquet partagé en mode veille (les services Docker doivent tourner : make up)
	$(PNPM) --filter @jalon/shared build
	$(PNPM) dev

tsc: ## Typecheck de tous les paquets (le paquet partagé est construit d'abord)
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

e2e: ## Playwright (Chromium) : smoke test du web [navigateur : pnpm --filter @jalon/web exec playwright install chromium]
	$(PNPM) e2e

build: ## Construit le paquet partagé, l'API et le web
	$(PNPM) build

neutral: ## Refuse les termes interdits (NEUTRAL_FORBIDDEN ou .neutral-forbidden) dans les fichiers du dépôt
	bin/dev/check-neutral

# -- Gates (en séquence, tableau de résultats) --

qa: ## Gates en séquence + tableau [E2E=1 : ajoute Playwright] [FAST=1 : arrêt au premier échec]
	bin/dev/gates $(if $(FAST),--fail-fast) \
	  "install::$(PNPM) install --frozen-lockfile" "tsc::$(SUBMAKE) tsc" "eslint::$(SUBMAKE) eslint" \
	  "prettier::$(SUBMAKE) prettier" "vitest::$(SUBMAKE) vitest" "test::$(SUBMAKE) test" \
	  "build::$(SUBMAKE) build" "neutral::$(SUBMAKE) neutral" $(if $(E2E),"e2e::$(SUBMAKE) e2e")
