#!/usr/bin/env node
import {startCli} from '../server/cli.mjs';

const result = await startCli(process.argv.slice(2));
if (result.code !== 0) {
  process.exitCode = result.code;
}
if (result.server) {
  const shutdown = () => {
    result.server.close(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
