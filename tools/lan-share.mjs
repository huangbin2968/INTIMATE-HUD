/**
 * 局域网共享：把 dist/ 目录用 HTTP 暴露出来，手机浏览器直接下载 zip / 角色卡。
 * 用法：node tools/lan-share.mjs [目录] [端口]
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { networkInterfaces } from 'node:os';

const root = process.argv[2] || join(process.cwd(), 'dist');
const port = Number(process.argv[3]) || 8090;

const TYPES = {
  '.zip': 'application/zip',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

createServer(async (request, response) => {
  try {
    const url = decodeURIComponent((request.url || '/').split('?')[0]);
    const target = normalize(join(root, url));
    if (!target.startsWith(normalize(root))) {
      response.writeHead(403).end('forbidden');
      return;
    }

    const info = await stat(target).catch(() => null);
    if (!info) {
      response.writeHead(404).end('not found');
      return;
    }

    if (info.isDirectory()) {
      const { readdir } = await import('node:fs/promises');
      const entries = await readdir(target);
      const rows = entries.map((name) => {
        const href = `${url === '/' ? '' : url}/${encodeURIComponent(name)}`;
        return `<li><a href="${escapeHtml(href)}">${escapeHtml(name)}</a></li>`;
      }).join('');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><meta charset="utf-8"><title>动态状态栏 · 文件</title>
        <style>body{font:15px/1.6 system-ui,"Microsoft YaHei";margin:32px;background:#f6f3ee;color:#3b3128}
        a{color:#a9742f}li{margin:6px 0}</style><h2>📋动态状态栏 · 下载</h2><ul>${rows}</ul>`);
      return;
    }

    const body = await readFile(target);
    response.writeHead(200, {
      'Content-Type': TYPES[extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
    });
    response.end(body);
  } catch (error) {
    response.writeHead(500).end(String(error?.message || error));
  }
}).listen(port, '0.0.0.0', () => {
  const addresses = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) addresses.push(item.address);
    }
  }
  console.log(`serving ${root}`);
  console.log(`local: http://127.0.0.1:${port}/`);
  for (const address of addresses) console.log(`lan:   http://${address}:${port}/`);
});
