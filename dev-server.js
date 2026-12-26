import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const contentTypes = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  png: 'image/png',
};
const port = Number(process.env.GW2_PORT ?? 8000);

createServer(async (request, response) => {
  const path = (request.url ?? '/').split('?')[0];
  const file = ['/', '/index.html'].includes(path) ? '/index.html' : path;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  if (!/^\/(?:index\.html|css\/[\w-]+\.css|js\/(?:[\w-]+\/)*[\w-]+\.js|assets\/img\/(?:gold|silver|copper)-coin\.png)$/.test(file)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(`.${file}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': contentTypes[file.split('.').at(-1)] });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    const missing = error.code === 'ENOENT';
    if (!missing) console.error(error);
    response.writeHead(missing ? 404 : 500).end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${port}`);
});
