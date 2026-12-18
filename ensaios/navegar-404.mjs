import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import { deflate } from 'pako';

const navegador = process.argv[2];
if (!navegador) throw new Error('Informe o executável do Chrome, Edge ou Firefox.');
const firefox = /^firefox(?:\.exe)?$/i.test(basename(navegador));
const html = await readFile(process.argv[3] ?? new URL('../../dist/produto/404.html', import.meta.url));
const executar = promisify(execFile);
const dados = new Map();
const ensaioStreams = await readFile(new URL('streams.html', import.meta.url));
dados.set('/legado.zlib', deflate('Caminus · ação'));
const pedidos = [];
// O dump do DOM aguarda o evento load. Mantenha a imagem da página de ensaio
// pendente até o JavaScript terminar de verificar os streams assíncronos.
const streamsConcluidos = Promise.withResolvers();
let resultadoStreams;
let destinoRecebido;
const servidor = createServer((req, res) => {
  pedidos.push([req.method, req.url]);
  if (dados.has(req.url)) res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(dados.get(req.url));
  else if (req.url === '/ensaio-banco' || req.url === '/ensaio-manual') {
    const rota = req.url === '/ensaio-banco' ? '/~A' : '/guia/inicio/';
    res.writeHead(200, { 'Content-Type': 'text/html' })
      .end('<iframe src="' + rota + '"></iframe><img hidden src="/aguardar-destino">');
  }
  else if (req.url === '/aguardar-destino') destinoRecebido.promise.then(() => res.writeHead(204).end());
  else if (req.url === '/streams.html') res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(ensaioStreams);
  else if (req.url === '/aguardar-streams') streamsConcluidos.promise.then(() => res.writeHead(204).end());
  else if (req.url === '/streams-concluido' && req.method === 'POST') {
    let corpo = '';
    req.setEncoding('utf8');
    req.on('data', parte => { corpo += parte; });
    req.on('end', () => {
      resultadoStreams = corpo;
      res.writeHead(204).end();
      streamsConcluidos.resolve();
    });
  }
  else if (req.url.startsWith('/destino.html?')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<p>Destino confirmado</p>');
    destinoRecebido.resolve();
  } else res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
});
servidor.listen(0, '127.0.0.1');
await once(servidor, 'listening');
const origem = 'http://127.0.0.1:' + servidor.address().port;
const perfil = await mkdtemp(join(tmpdir(), 'caminus-navegador-'));
try {
  async function abrir(rota) {
    const argumentos = firefox ? [
      '--headless', '--no-remote', '--profile', perfil, '--screenshot', join(perfil, 'ensaio.png'), origem + rota,
    ] : [
      '--headless', '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
      '--user-data-dir=' + perfil, '--dump-dom', '--virtual-time-budget=3000', origem + rota,
    ];
    const { stdout } = await executar(navegador, argumentos, { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024 });
    return stdout;
  }
  for (const [codigo, rota, arquivo] of [
    ['~A', '/~A', '/_i.s/p1l1/0/0.json'],
    ['guia/inicio', '/guia/inicio/', '/guia/inicio/data.json'],
  ]) {
    const alvo = '/destino.html?origem=' + encodeURIComponent(codigo);
    const json = JSON.stringify(codigo === '~A' ? [[codigo, origem + alvo]] : ['to.jcem', 1, 1, [[codigo, origem + alvo]]]);
    dados.set(arquivo, codigo === '~A' ? deflateSync(json) : Buffer.from(json));
    pedidos.length = 0;
    destinoRecebido = Promise.withResolvers();
    const paginaDeEnsaio = codigo === '~A' ? '/ensaio-banco' : '/ensaio-manual';
    const stdout = await abrir(firefox ? paginaDeEnsaio : rota);
    if (!firefox) assert.ok(stdout.includes('<p>Destino confirmado</p>'), rota);
    assert.deepEqual(pedidos.filter(([, url]) => ![paginaDeEnsaio, '/aguardar-destino', '/favicon.ico'].includes(url)), [
      ['GET', rota], ['GET', arquivo], ['GET', alvo],
    ]);
    console.log(rota + ' → ' + alvo + ' (um GET de dados)');
  }
  await abrir('/streams.html');
  assert.equal(resultadoStreams, 'Validado');
  console.log('Compression Streams: zlib nativo e legado, integridade, entradas vazias e limite verificados.');
} finally {
  servidor.close();
  servidor.closeAllConnections();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
