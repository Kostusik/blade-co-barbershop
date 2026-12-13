import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';

const server = createApp().listen(env.PORT, (err?: Error) => {
  // Express 5 reports listen errors, such as a busy port, through this same callback.
  if (err) {
    console.error(`Could not start the API: ${err.message}`);
    process.exit(1);
  }
  console.log(`API is running on http://localhost:${env.PORT}/api (mail: ${env.MAIL_MODE})`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => void pool.end().then(() => process.exit(0)));
  });
}
