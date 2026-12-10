# AGENTS.md

hello is the example service of personal-hub (`tkotosz/personal-hub`): a headless GraphQL
subgraph (Symfony on FrankenPHP) with an outbox for its events. It is the template for real
services: copy it, rename, replace the greetings. personal-hub's `docs/architecture.md` is the
source of truth for the service contract and how a service joins the platform.

## Commands

personal-hub must be running beside this repository (`../personal-hub`, or `PLATFORM_DIR`).

- `make up` — creates `.env` (app secret; database and broker user through personal-hub's
  `bin/add-service`), builds, starts hello on the platform's network, composes the gateways'
  schemas. `make down` stops it (its data stays in the platform's database).
- `make test` — PHPUnit (hello's tests use its database, in transactions that are rolled
  back).
- `make lint` — PHPStan.
- `make e2e` — through the platform: create and publish a greeting with the private API, read
  it with the public API, its events on the broker, one trace.
- `make deploy` — deploys the latest `main` commit to the server once GitHub Actions has
  pushed its image (needs personal-hub's `.env.production` and the deploy key).

The greetings screens are in personal-hub's admin app (services have no UI).

## Layout

- The service: `src/`, `config/`, `schema/` (its admin and public GraphQL schema files),
  `migrations/`, `tests/`.
- Shared code comes from three packages: `tkotosz/graphql-federation` (the subgraph),
  `tkotosz/cloudevents-outbox` (events through the outbox, Messenger adapter) and
  `tkotosz/personal-hub-sdk` (paging, purge, correlation id, log fields). `config/services.yaml`
  wires them explicitly. Until they are published, Composer takes them from `/packages/<name>`
  (path repositories): Compose passes `../../php-packages-project/graphql-federation`,
  `../../php-packages-project/cloudevents-outbox` and `../personal-hub-sdk` as build contexts
  and mounts them into hello-dev, so those folders must exist beside this repository.
- `compose.yaml`: hello's containers on the platform's network (`personal-hub_default`), with
  the labels that announce its subgraphs (`personal-hub.subgraph*`) and metrics
  (`personal-hub.metrics`).

## Rules that are easy to break

- No login code: the platform's gateway-admin checks the token.
- Every change others may care about is an event dispatched to the `outbox` transport, in the
  same transaction.
- The broker user may only use the `events` exchange and names starting with `hello.`
  (Messenger's delay exchange is renamed to `hello.delays` for that).
- Configuration comes from environment variables only; secrets never go into git.
- Pin exact image and package versions.
