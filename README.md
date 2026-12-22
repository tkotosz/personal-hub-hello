# personal-hub-hello

The example service of [personal-hub](https://github.com/tkotosz/personal-hub): greetings
with drafts, publishing, soft delete and restore, as a headless GraphQL subgraph (Symfony on
FrankenPHP) that announces changes as CloudEvents through an outbox. It is the template for
real services.

It is a headless service: it runs anywhere with a PostgreSQL and a RabbitMQ. personal-hub is where it runs
now, and decides which version and how.

## Work on it

```sh
make test    # PHPUnit, with a PostgreSQL of its own
make lint    # PHPStan
```

To run a checkout on a local personal-hub: `make dev service=hello` there.

The greetings screens are in the admin app (`personal-hub-admin`); the tools for agents are in
`mcp-tools/`.

## The image

`tkotosz/personal-hub-hello:X.Y.Z`, published by the release `vX.Y.Z`. HTTP on port 8080: `/graphql/admin`,
`/graphql/public`, `/mcp-tools/<variant>.graphql`, `/health`, `/metrics`.

| Setting | What it is |
|---|---|
| `APP_SECRET` | Symfony's secret, any random string |
| `DATABASE_URL` | PostgreSQL, `postgresql://user:password@host:5432/database` |
| `MESSAGE_BROKER_DSN` | RabbitMQ with the events exchange, `amqp://user:password@host:5672/%2f/events` |
| `MESSAGE_BROKER_HOST` | The broker's host name |
| `OTEL_*` | OpenTelemetry's own settings; off without `OTEL_PHP_AUTOLOAD_ENABLED=true` |

| Command | When |
|---|---|
| (the image's own) | The HTTP server |
| `sh -c 'bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration && bin/console messenger:setup-transports events'` | Once before each new version starts: migrations, the exchange |
| `bin/console messenger:consume outbox scheduler_default --no-interaction` | Always running: sends the events, runs the scheduled jobs |

It writes only to `/tmp`.
