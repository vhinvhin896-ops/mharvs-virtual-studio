import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const certs = resolve(here, '../certs');
const https = {
  key: readFileSync(resolve(certs, 'server.key')),
  cert: readFileSync(resolve(certs, 'server.pem')),
};

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    https,
  },
  preview: {
    host: true,
    port: 5173,
    allowedHosts: true,
    https,
  },
});
