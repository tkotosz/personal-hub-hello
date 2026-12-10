# hello's tasks. Needs personal-hub running beside it (../personal-hub, or PLATFORM_DIR).
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
PLATFORM_DIR ?= ../personal-hub
RUN := docker compose run --rm --no-TTY
# The shared PHP code is tested in the hello-dev image (same PHP and extensions).
SDK := docker run --rm -u $(HOST_UID):$(HOST_GID) -e COMPOSER_HOME=/tmp/composer -v $(CURDIR)/sdk/php:/sdk -w /sdk personal-hub/hello-dev sh -c

.PHONY: setup up down logs test lint e2e deploy

setup: ## Create .env, hello's database and broker user (in the running platform)
	PLATFORM_DIR=$(PLATFORM_DIR) bin/setup

up: setup ## Build and start hello next to the platform, then compose the gateways' schemas
	docker compose up -d --build --wait hello hello-migrate hello-worker
	$(MAKE) -C $(PLATFORM_DIR) compose-schema

down: ## Stop hello (its data stays in the platform's database)
	docker compose down

logs:
	docker compose logs -f

test: ## PHPUnit for the shared PHP code and hello (hello's tests use its database)
	docker compose build -q hello-dev
	$(SDK) 'composer install -q --no-progress && vendor/bin/phpunit'
	$(RUN) hello-dev sh -c 'composer install -q --no-progress && vendor/bin/phpunit'

lint: ## PHPStan
	docker compose build -q hello-dev
	$(SDK) 'composer install -q --no-progress && vendor/bin/phpstan analyse --no-progress --memory-limit=512M'
	$(RUN) hello-dev sh -c 'composer install -q --no-progress && vendor/bin/phpstan analyse --no-progress --memory-limit=512M'

e2e: ## Through the platform: create, publish, public query, events, one trace
	$(RUN) --build e2e

deploy: ## Deploy the latest main commit to the server once its image is on Docker Hub
	PLATFORM_DIR=$(PLATFORM_DIR) bin/deploy
