<?php

declare(strict_types=1);

namespace App\Tests\Events;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\TerminableInterface;

/** The booted application, its real wiring: the events of a request name the client that sent it. */
final class WhoDidItTest extends KernelTestCase
{
    public function testAnEventNamesWhoDidIt(): void
    {
        $kernel = self::bootKernel();
        $db = self::getContainer()->get(Connection::class);
        $db->beginTransaction();
        try {
            foreach (['admin-app', 'claude', null] as $client) {
                $server = ['CONTENT_TYPE' => 'application/json'];
                if ($client !== null) {
                    $server['HTTP_X_HUB_CLIENT'] = $client;
                }
                $request = Request::create('/graphql/admin', 'POST', server: $server, content: (string) json_encode([
                    'query' => 'mutation { createGreeting(input: { message: "Hello" }) { userErrors { code } } }',
                ]));
                $response = $kernel->handle($request);
                self::assertSame(200, $response->getStatusCode());
                self::assertInstanceOf(TerminableInterface::class, $kernel);
                $kernel->terminate($request, $response);
            }

            self::assertSame(['owner', 'claude', null], $db->fetchFirstColumn(
                "SELECT body::jsonb->>'actor' FROM messenger_messages WHERE queue_name = 'outbox'"
                . " AND body::jsonb->>'type' = 'hello.greeting.created' ORDER BY id DESC LIMIT 3",
            ) |> array_reverse(...));
        } finally {
            $db->rollBack();
        }
    }
}
