import { fileURLToPath } from 'node:url';
import { createSiteServer } from './server.mjs';

const port = Number(process.env.PORT ?? 3020);
createSiteServer(fileURLToPath(new URL('../', import.meta.url)))
  .listen(port, '127.0.0.1', () => console.log(`Weekly Beats is running at http://localhost:${port}`));
