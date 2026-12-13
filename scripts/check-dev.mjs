// Runs before "npm run dev" and explains a busy port instead of letting the servers crash.
import { portOpen } from './port-open.mjs';

const API = 3100;
const WEB = 4500;
const [api, web] = await Promise.all([portOpen(API), portOpen(WEB)]);

if (api || web) {
  const healthy = await fetch(`http://localhost:${WEB}/api/health`)
    .then(async (res) => res.ok && (await res.json()).ok === true)
    .catch(() => false);
  if (healthy) {
    console.error(`\nThe app is already running: http://localhost:${WEB}\nNo need to start it again.\n`);
  } else {
    const busy = [api && API, web && WEB].filter(Boolean).join(' and ');
    console.error(`\nPort ${busy} is used by another process. Stop it and run "npm run dev" again.\n`);
  }
  process.exit(1);
}

if (!(await portOpen(3317))) {
  console.warn('\nNothing listens on port 3317. Unless server/.env uses another database, run "npm run db" first.\n');
}
