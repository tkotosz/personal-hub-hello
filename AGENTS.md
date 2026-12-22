# AGENTS.md

hello is the example service of personal-hub (`tkotosz/personal-hub`): a headless GraphQL
subgraph (Symfony on FrankenPHP) with an outbox for its events. It is the template for real
services: copy it, rename, replace the greetings. personal-hub's `docs/architecture.md` is the
source of truth for the service contract.

This repository builds a Docker image and knows nothing of where or how it runs. What the image accepts
is in the README ("The image"): keep it in step with the code. Which version runs, with which
settings, containers and labels, is decided in personal-hub, and so is running this checkout on the
local hub (there: `make dev service=hello`) and its end-to-end check.

## Commands

They need only Docker.

- `make test` — PHPUnit, with a PostgreSQL of its own (`compose.test.yaml`).
- `make lint` — PHPStan.
- **A release:** a GitHub release `vX.Y.Z` on `main` (`gh release create v1.2.3 --generate-notes`). It runs
  the checks and publishes `tkotosz/personal-hub-hello:X.Y.Z`; the tag is the only version. Its notes
  say when a release needs a new setting, container or event label.

The greetings screens are in the admin app (`personal-hub-admin`; services have no UI). Its tools
for Claude are `mcp-tools/admin.graphql` and `mcp-tools/public.graphql`, served at
`GET /mcp-tools/<variant>.graphql` (`McpToolsController`; personal-hub's `contract/mcp-tools.md`).

## Layout

- The service: `src/`, `config/`, `schema/` (its admin and public GraphQL schema files),
  `migrations/`, `tests/`.
- Shared code comes from three packages on Packagist: `tkotosz/graphql-federation` (the
  subgraph), `tkotosz/cloudevents-outbox` (events through the outbox, Messenger adapter) and
  `tkotosz/personal-hub-sdk` (paging, purge, correlation id, log fields). `config/services.yaml`
  wires them explicitly; `src/Events/CorrelationIdExtension.php` puts the correlation id on
  every recorded event.
- `.github/workflows/`: `ci.yml` runs the tests and PHPStan on every pull request (the dev image
  against PostgreSQL); `release.yml` publishes the image of a release.

## Rules that are easy to break

- No login code: the platform's gateway-admin checks the token.
- Every change others may care about is an event dispatched to the `outbox` transport, in the
  same transaction.
- The broker user may only use the `events` exchange and names starting with `hello.`
  (Messenger's delay exchange is renamed to `hello.delays` for that).
- Configuration comes from environment variables only; secrets never go into git.
- Pin exact image and package versions.
