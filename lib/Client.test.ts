import { test, describe } from 'node:test';
import assert from 'node:assert';
import http from 'http';
import { Duplex } from 'stream';
import WebSocket from 'ws';
import net from 'net';

import Client from './Client.ts';

class DummySocket extends Duplex {
  constructor(options?: any) {
    super(options);
  }

  _write(chunk: any, encoding: any, callback: any) {
    callback();
  }

  _read(size?: any) {
    this.push('HTTP/1.1 304 Not Modified\r\nX-Powered-By: dummy\r\n\r\n\r\n');
    this.push(null);
  }
}

class DummyWebsocket extends Duplex {
  sentHeader: boolean;

  constructor(options?: any) {
    super(options);
    this.sentHeader = false;
  }

  _write(chunk: any, encoding: any, callback: any) {
    const str = chunk.toString();
    // if chunk contains `GET / HTTP/1.1` -> queue headers
    // otherwise echo back received data
    if (str.indexOf('GET / HTTP/1.1') === 0) {
      const arr = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
      ];
      this.push(arr.join('\r\n'));
      this.push('\r\n\r\n');
    } else {
      this.push(str);
    }
    callback();
  }

  _read(size?: any) {
    // nothing to implement
  }
}

class DummyAgent extends http.Agent {
  constructor() {
    super();
  }

  createConnection(options: any, cb?: any): Duplex {
    const socket = new DummySocket();
    if (cb) cb(null, socket);
    return socket;
  }
}

describe('Client', () => {
  test('should handle request', async () => {
    const agent = new DummyAgent();
    const client = new Client({ agent, id: 'test' });

    const server = http.createServer((req, res) => {
      client.handleRequest(req, res);
    });

    await new Promise((resolve) => server.listen(resolve));

    const address = server.address();
    const opt = {
      host: 'localhost',
      port: (address as any).port,
      path: '/',
    };

    const res = await new Promise((resolve) => {
      const req = http.get(opt, (res) => {
        resolve(res);
      });
      req.end();
    });
    assert.equal((res as any).headers['x-powered-by'], 'dummy');
    server.close();
  });

  test('should handle upgrade', async () => {
    // need a websocket server and a socket for it
    class DummyWebsocketAgent extends http.Agent {
      constructor() {
        super();
      }

      createConnection(options: any, cb?: any): Duplex {
        const socket = new DummyWebsocket();
        if (cb) cb(null, socket);
        return socket;
      }
    }

    const agent = new DummyWebsocketAgent();
    const client = new Client({ agent, id: 'test-websocket' });

    const server = http.createServer();
    server.on('upgrade', (req, socket, head) => {
      client.handleUpgrade(req, socket);
    });

    await new Promise((resolve) => server.listen(resolve));

    const address = server.address();

    const netClient = await new Promise((resolve) => {
      const newClient = net.createConnection(
        { port: (address as any).port },
        () => {
          resolve(newClient);
        },
      );
    });

    const out = ['GET / HTTP/1.1', 'Connection: Upgrade', 'Upgrade: websocket'];

    (netClient as any).write(out.join('\r\n') + '\r\n\r\n');

    {
      const data = await new Promise((resolve) => {
        (netClient as any).once('data', (chunk: any) => {
          resolve(chunk.toString());
        });
      });
      const exp = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
      ];
      assert.equal(exp.join('\r\n') + '\r\n\r\n', data);
    }

    {
      (netClient as any).write('foobar');
      const data = await new Promise((resolve) => {
        (netClient as any).once('data', (chunk: any) => {
          resolve(chunk.toString());
        });
      });
      assert.equal('foobar', data);
    }

    (netClient as any).destroy();
    server.close();
  });
});
