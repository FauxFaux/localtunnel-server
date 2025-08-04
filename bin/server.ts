#!/usr/bin/env node

import arg from 'arg';

import Debug from 'debug';

import CreateServer from '../server.ts';

const debug = Debug('localtunnel');

const argv = arg(
  {
    '--secure': Boolean,
    '--port': String,
    '--address': String,
    '--domain': String,
    '--max-sockets': Number,
    '--help': Boolean,

    // Aliases
    '-p': '--port',
    '-h': '--help',
  },
  {
    permissive: true,
  },
);

if (argv['--help']) {
  console.log(`
Usage: server [options]

Options:
  --secure                use this flag to indicate proxy over https
  --port, -p [num]        listen on this port for outside requests (default: 80)
  --address [address]     IP address to bind to (default: 0.0.0.0)
  --domain [domain]       Specify the base domain name. Optional if hosting from 
                          regular domain. Required if hosting from subdomain.
  --max-sockets [num]     maximum number of tcp sockets each client is allowed 
                          to establish at one time (default: 10)
  --help, -h              show help
`);
  process.exit();
}

const server = CreateServer({
  max_tcp_sockets: argv['--max-sockets'] || 10,
  secure: argv['--secure'] || false,
  domain: argv['--domain'],
});

const port = argv['--port'] || '80';
const address = argv['--address'] || '0.0.0.0';

server.listen(parseInt(port), address, () => {
  debug('server listening on port: %d', (server.address() as any).port);
});

process.on('SIGINT', () => {
  process.exit();
});

process.on('SIGTERM', () => {
  process.exit();
});

process.on('uncaughtException', (err) => {
  console.error(err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error(reason);
});

// vim: ft=javascript
