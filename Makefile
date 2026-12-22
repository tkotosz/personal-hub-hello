# hello's tasks. They need only Docker.
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
TEST := docker compose -f compose.test.yaml

.PHONY: test lint image

test: ## PHPUnit, with a PostgreSQL of its own
	$(TEST) build -q hello-test
	$(TEST) run --rm --no-TTY hello-test sh -ec 'composer install -q --no-progress; bin/console doctrine:migrations:migrate -q --no-interaction --allow-no-migration; vendor/bin/phpunit'; \
	status=$$?; $(TEST) down -v >/dev/null 2>&1; exit $$status

lint: ## PHPStan
	$(TEST) build -q hello-test
	$(TEST) run --rm --no-TTY --no-deps hello-test sh -ec 'composer install -q --no-progress; vendor/bin/phpstan analyse --no-progress --memory-limit=512M'

image: ## Build the production image, as a release does
	docker build --target prod -t tkotosz/personal-hub-hello:dev .
