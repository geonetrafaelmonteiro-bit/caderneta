/* Servidor local simples: node servidor.js  →  http://localhost:5180 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const porta = Number(process.env.PORT) || 5180;
http.createServer((req, res) => {
  const caminho = new URL(req.url, 'http://localhost').pathname;
  const arquivo = path.join(__dirname, path.normalize(caminho === '/' ? 'index.html' : caminho));
  const tipo = TIPOS[path.extname(arquivo)];
  if (!arquivo.startsWith(__dirname + path.sep) || !tipo) { res.writeHead(404); return res.end(); }
  fs.readFile(arquivo, (erro, dados) => {
    if (erro) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    res.end(dados);
  });
}).listen(porta, '127.0.0.1', () => console.log(`Monteiro Finanças em http://localhost:${porta}`));
