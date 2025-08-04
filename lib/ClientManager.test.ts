import { test, describe } from 'node:test';
import assert from 'node:assert';
import net from 'net';

import ClientManager from './ClientManager.ts';

describe('ClientManager', () => {
  test('should construct with no tunnels', () => {
    const manager = new ClientManager({});
    assert.equal(manager.stats.tunnels, 0);
  });

  test('should create a new client with random id', async () => {
    const manager = new ClientManager({});
    const client = await manager.newClient('random-id');
    assert(manager.hasClient(client.id));
    manager.removeClient(client.id);
  });

  test('should create a new client with id', async () => {
    const manager = new ClientManager({});
    const client = await manager.newClient('foobar');
    assert(manager.hasClient('foobar'));
    manager.removeClient('foobar');
  });

  test('should create a new client with random id if previous exists', async () => {
    const manager = new ClientManager({});
    const clientA = await manager.newClient('foobar');
    const clientB = await manager.newClient('foobar');
    assert(clientA.id, 'foobar');
    assert(manager.hasClient(clientB.id));
    assert(clientB.id != clientA.id);
    manager.removeClient(clientB.id);
    manager.removeClient('foobar');
  });

  test(
    'should remove client once it goes offline',
    { timeout: 5000 },
    async () => {
      const manager = new ClientManager({});
      const client = await manager.newClient('foobar');

      const socket = await new Promise((resolve) => {
        const netClient = net.createConnection({ port: client.port }, () => {
          resolve(netClient);
        });
      });
      const closePromise = new Promise((resolve) =>
        (socket as any).once('close', resolve),
      );
      (socket as any).end();
      await closePromise;

      // should still have client - grace period has not expired
      assert(manager.hasClient('foobar'));

      // wait past grace period (1s)
      await new Promise((resolve) => setTimeout(resolve, 1500));
      assert(!manager.hasClient('foobar'));
    },
  );

  test(
    'should remove correct client once it goes offline',
    { timeout: 5000 },
    async () => {
      const manager = new ClientManager({});
      const clientFoo = await manager.newClient('foo');
      const clientBar = await manager.newClient('bar');

      const socket = await new Promise((resolve) => {
        const netClient = net.createConnection({ port: clientFoo.port }, () => {
          resolve(netClient);
        });
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));

      // foo should still be ok
      assert(manager.hasClient('foo'));

      // clientBar shound be removed - nothing connected to it
      assert(!manager.hasClient('bar'));

      manager.removeClient('foo');
      (socket as any).end();
    },
  );

  test(
    'should remove clients if they do not connect within 5 seconds',
    { timeout: 5000 },
    async () => {
      const manager = new ClientManager({});
      const clientFoo = await manager.newClient('foo');
      assert(manager.hasClient('foo'));

      // wait past grace period (1s)
      await new Promise((resolve) => setTimeout(resolve, 1500));
      assert(!manager.hasClient('foo'));
    },
  );
});
