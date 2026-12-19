# Entry point for development commands. Node / pnpm exist only inside the container (docker/compose.yaml):
# the host goes through docker compose, and a container terminal calls pnpm directly.

.DEFAULT_GOAL := help

COMPOSE := docker compose -f docker/compose.yaml

ifdef IN_CONTAINER
PNPM := pnpm --dir $(CURDIR)
else
PNPM := $(COMPOSE) run --rm workspace pnpm
endif

# Targets that operate docker are host only (there is no docker inside the container)
define host_only
	@if [ -n "$$IN_CONTAINER" ]; then echo "run make $@ on the host" >&2; exit 1; fi
endef

.PHONY: help
help: ## Show the list of targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "} {printf "  make %-12s %s\n", $$1, $$2}'

.PHONY: setup
setup: ## Build the image and install dependencies (first time, and when the Dockerfile changes)
	$(host_only)
	@# workspace and dev share the same image, so build only one
	$(COMPOSE) build workspace
	$(MAKE) install

.PHONY: install
install: ## pnpm install (when package.json / lockfile change)
	$(PNPM) install

.PHONY: up
up: ## Start the dev server in the background (http://localhost:5175)
	$(host_only)
	$(COMPOSE) up -d --wait dev

.PHONY: down
down: ## Stop the containers
	$(host_only)
	$(COMPOSE) down

.PHONY: logs
logs: ## Follow the dev server logs
	$(host_only)
	$(COMPOSE) logs -f dev

.PHONY: build
build: ## Build the client and the Worker (.cloudflare/output/)
	$(PNPM) run build

.PHONY: test
test: ## Run the Worker tests in workerd. FILE= runs a single file
ifdef FILE
	$(PNPM) exec vitest run $(FILE)
else
	$(PNPM) run test
endif

.PHONY: e2e
e2e: ## Run the Playwright flow against the dev server with local D1 and R2. ARGS= passes options
	$(PNPM) run e2e $(ARGS)

.PHONY: typecheck
typecheck: ## Generate the Worker types and typecheck
	$(PNPM) run typecheck

.PHONY: lint
lint: ## Check with Biome
	$(PNPM) run lint

.PHONY: fix
fix: ## Auto-fix with Biome
	$(PNPM) run lint:fix

.PHONY: check
check: ## What CI's verify job runs but the migration check (typecheck / lint / test / build / deploy dry run)
	$(PNPM) run check

.PHONY: db-generate
db-generate: ## Generate a migration from drizzle/schema.ts (drizzle/migrations/). NAME= names the file
	$(PNPM) run db:generate $(if $(NAME),--name $(NAME))

.PHONY: db-migrate
db-migrate: ## Apply the migrations to the local D1 database
	$(PNPM) run db:migrate:local

.PHONY: pnpm
pnpm: ## Any pnpm command (example: make pnpm ARGS="add -D foo")
	$(PNPM) $(ARGS)

.PHONY: sh
sh: ## Open a shell in the container
	$(host_only)
	$(COMPOSE) run --rm workspace bash

.PHONY: clean
clean: ## Remove the containers and volumes (node_modules and pnpm store)
	$(host_only)
	$(COMPOSE) down -v
