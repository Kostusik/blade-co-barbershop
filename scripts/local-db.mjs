// Runs the portable MySQL from .local/mysql/server on 127.0.0.1:3317 (no Windows service, no Docker).
// Data lives in .local/mysql/data. Stop it with Ctrl+C.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { portOpen } from './port-open.mjs';

const PORT = 3317;
const root = path.resolve(import.meta.dirname, '../.local/mysql');
const base = path.join(root, 'server');
const data = path.join(root, 'data');
const mysqld = path.join(base, 'bin', process.platform === 'win32' ? 'mysqld.exe' : 'mysqld');

if (!existsSync(mysqld)) {
  console.error(
    `No portable MySQL in ${base}.\n` +
      'Use "docker compose up -d" instead, or unpack the MySQL 8.4 ZIP archive into that folder.',
  );
  process.exit(1);
}

if (await portOpen(PORT)) {
  // Ask the server for its data folder: another project's MySQL may be using the port.
  const client = path.join(base, 'bin', process.platform === 'win32' ? 'mysql.exe' : 'mysql');
  const args = ['-uroot', '-h127.0.0.1', `-P${PORT}`, '--raw', '-Ne', 'SELECT @@datadir'];
  const found = spawnSync(client, args, { encoding: 'utf8' }).stdout?.trim();
  if (found && path.resolve(found) === data) {
    console.log(`The database is already running on port ${PORT}. No need to start it again.`);
    process.exit(0);
  }
  console.error(`Port ${PORT} is used by another program. Stop it and try again.`);
  process.exit(1);
}

const common = [`--basedir=${base}`, `--datadir=${data}`, '--console'];
if (!existsSync(data)) {
  console.log('Preparing the data directory (first run only)...');
  const init = spawnSync(mysqld, [...common, '--initialize-insecure'], { stdio: 'inherit' });
  if (init.status !== 0) process.exit(init.status ?? 1);
}

const server = spawn(mysqld, [...common, `--port=${PORT}`, '--bind-address=127.0.0.1', '--mysqlx=OFF'], {
  stdio: 'inherit',
});
server.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill());
