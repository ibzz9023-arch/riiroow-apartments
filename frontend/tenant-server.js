import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDirectory = path.resolve(__dirname, 'dist');
const port = Number(process.env.PORT || 4173);

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const landingPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#100F0D"><title>Riiroow Tenant Portal</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#100f0d;color:#f5f2ec;font:16px system-ui,sans-serif;padding:24px}main{max-width:420px;text-align:center;border:1px solid #39352f;border-radius:22px;padding:32px 24px;background:#191714}h1{font-size:24px;margin:0 0 12px}p{line-height:1.6;color:#c5bfb5;margin:0}</style></head>
<body><main><h1>Riiroow Tenant Portal</h1><p>Scan the QR code provided for your apartment to open your unit's secure tenant portal.</p></main></body></html>`;

const server = http.createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    return response.end();
  }
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname); }
  catch { response.writeHead(400); return response.end('Bad request'); }

  const unitManifestMatch = pathname.match(/^\/unit-manifest\/([A-Za-z0-9_-]{1,32})\.webmanifest$/i);
  if (unitManifestMatch) {
    const unitNumber = unitManifestMatch[1];
    const unitPath = `/${encodeURIComponent(unitNumber)}`;
    const manifest = {
      id: unitPath,
      name: `Riiroow Apartments — Unit ${unitNumber}`,
      short_name: `Unit ${unitNumber}`,
      description: `Riiroow tenant portal for Unit ${unitNumber}`,
      start_url: unitPath,
      scope: '/',
      display: 'standalone',
      background_color: '#100F0D',
      theme_color: '#100F0D',
      icons: [{ src: '/riiroow-favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
    };
    response.writeHead(200, {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    return response.end(request.method === 'HEAD' ? undefined : JSON.stringify(manifest));
  }

  if (pathname === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return response.end(request.method === 'HEAD' ? undefined : landingPage);
  }

  const requestedPath = path.resolve(distDirectory, '.' + pathname);
  if (requestedPath !== distDirectory && !requestedPath.startsWith(distDirectory + path.sep)) {
    response.writeHead(404);
    return response.end('Not found');
  }

  const serveFile = (filePath, isFallback = false) => {
    fs.readFile(filePath, (error, data) => {
      if (error) {
        if (!isFallback) return serveFile(path.join(distDirectory, 'index.html'), true);
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return response.end('Not found');
      }

      const extension = path.extname(filePath).toLowerCase();
      let responseData = data;

      // Supply unit-specific install metadata in the initial HTML response.
      // Safari can inspect the manifest before React has time to update the DOM.
      const unitPageMatch = isFallback ? pathname.match(/^\/([A-Za-z0-9_-]{1,32})\/?$/) : null;
      if (extension === '.html' && unitPageMatch) {
        const unitNumber = unitPageMatch[1];
        const unitTitle = `Riiroow Unit ${unitNumber}`;
        const manifestHref = `/unit-manifest/${encodeURIComponent(unitNumber)}.webmanifest`;
        let html = data.toString('utf8');
        html = html.replace(
          /<link\s+rel=["']manifest["'][^>]*>/i,
          `<link rel="manifest" href="${manifestHref}">`,
        );
        html = html.replace(
          /<meta\s+name=["']apple-mobile-web-app-title["'][^>]*>/i,
          `<meta name="apple-mobile-web-app-title" content="${unitTitle}">`,
        );
        html = html.replace(/<title>[^<]*<\/title>/i, `<title>${unitTitle}</title>`);
        responseData = Buffer.from(html, 'utf8');
      }

      response.writeHead(200, {
        'Content-Type': contentTypes[extension] || 'application/octet-stream',
        'Cache-Control': extension === '.html' ? 'no-store' : 'public, max-age=31536000, immutable',
      });
      response.end(request.method === 'HEAD' ? undefined : responseData);
    });
  };

  serveFile(requestedPath);
});

server.listen(port, '0.0.0.0', () => console.log(`Riiroow tenant portal is listening on port ${port}`));
