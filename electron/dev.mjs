/** Lance Vite puis Electron, une seule commande. */
import { spawn } from 'node:child_process';
import electron from 'electron';
import { createServer } from 'vite';

const server = await createServer({
  server: { host: true, port: 5173, strictPort: false }
});
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5173/';

const env = { ...process.env, SILO_DEV_URL: url };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electron, ['.', `--silo-url=${url}`], {
  stdio: 'inherit',
  env
});

const shutdown = async () => {
  await server.close();
};

child.on('exit', async (code) => {
  await shutdown();
  process.exit(code ?? 0);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    child.kill(sig);
  });
}
