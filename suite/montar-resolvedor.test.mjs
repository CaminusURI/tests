import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { montarResolvedorNoEstagio } from '../build/montar-resolvedor.ts';
import { resolverRotaLiteral } from '../produto/src/resolver-rota.ts';

const perfil = JSON.parse(await readFile(new URL('../config/caminus.json', import.meta.url), 'utf8'));
const destino = 'https://example.org/guia?x=1&x=2#fim';

async function cadastrar(raiz, codigo, url) {
  await mkdir(join(raiz, codigo), { recursive: true });
  const bytes = Buffer.from(JSON.stringify(['to.jcem', 1, 1, [[codigo, url]]], null, 2) + '\r\n');
  await writeFile(join(raiz, codigo, 'data.json'), bytes);
  return bytes;
}

test('monta ambas as modalidades a partir de outro cwd e resolve cada rota com um único GET', async t => {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-montagem-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const relativo = 'estágio privado';
  const estagio = join(raiz, relativo);
  await mkdir(estagio);
  const fonte = join(raiz, 'manuais');
  const urlPai = 'https://example.org/manual';
  const urlFilho = 'https://example.org/inicio?x=%2F#';
  const pai = await cadastrar(fonte, 'guia', urlPai);
  const filho = await cadastrar(fonte, 'guia/inicio', urlFilho);
  await writeFile(join(fonte, 'guia', 'notas.txt'), 'interno');
  const anterior = process.cwd();
  try {
    process.chdir(raiz);
    assert.equal(await montarResolvedorNoEstagio(relativo, [['~A', destino]], 'manuais'), 1);
  } finally {
    process.chdir(anterior);
  }
  const html = await readFile(join(estagio, '404.html'));
  assert.ok(html.subarray(0, 1024).includes(Buffer.from(perfil.resolvedor.marcador404)));
  const indice = await readFile(new URL('../produto/src/index.html', import.meta.url));
  assert.deepEqual(await readFile(join(estagio, 'index.html')), indice);
  assert.deepEqual((await readdir(estagio)).sort(), ['404.html', '_i.s', 'guia', 'index.html']);
  assert.deepEqual((await readdir(join(estagio, 'guia'))).sort(), ['data.json', 'inicio']);
  const rotas = [
    ['/~A', '/_i.s/p1/0/0.json', destino],
    ['/guia', '/guia/data.json', urlPai],
    ['/guia/inicio/', '/guia/inicio/data.json', urlFilho],
  ];
  const arquivos = new Map();
  for (const [, caminho] of rotas) arquivos.set(caminho, await readFile(join(estagio, caminho.slice(1))));
  assert.deepEqual(arquivos.get('/guia/data.json'), pai);
  assert.deepEqual(arquivos.get('/guia/inicio/data.json'), filho);
  const pedidos = [];
  const servidor = createServer((req, res) => {
    pedidos.push([req.method, req.url]);
    if (arquivos.has(req.url)) res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(arquivos.get(req.url));
    else res.writeHead(404).end(html);
  });
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  t.after(() => new Promise(resolve => {
    servidor.close(resolve);
    servidor.closeAllConnections();
  }));
  const origem = 'http://127.0.0.1:' + servidor.address().port;
  for (const [rota, caminho, alvo] of rotas) {
    const antes = pedidos.length;
    assert.deepEqual(await resolverRotaLiteral(rota, origem, new AbortController().signal, perfil),
      { estado: 'destino', destino: alvo });
    assert.deepEqual(pedidos.slice(antes), [['GET', caminho]]);
  }
});

test('rejeita duplicação entre modalidades antes de gravar e preserva pasta manual preexistente', async t => {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-colisao-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const fonte = join(raiz, 'fonte');
  const estagio = join(raiz, 'estagio');
  await mkdir(estagio);
  await cadastrar(fonte, 'guia', destino);
  await assert.rejects(montarResolvedorNoEstagio(estagio, [['~A', destino]], fonte), /~A.*guia\/data\.json/);
  await assert.rejects(montarResolvedorNoEstagio(estagio, [], ''));
  assert.deepEqual(await readdir(estagio), []);
  const pasta = join(estagio, 'guia');
  await mkdir(pasta);
  await writeFile(join(pasta, 'anterior'), 'preservado');
  await assert.rejects(montarResolvedorNoEstagio(estagio, [], fonte), { code: 'EEXIST' });
  assert.deepEqual(await readdir(pasta), ['anterior']);
  assert.equal(await readFile(join(pasta, 'anterior'), 'utf8'), 'preservado');
});

test('propaga falhas da compilação e do banco, preservando os arquivos preexistentes', async t => {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-falha-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const protegido = join(raiz, 'protegido');
  await mkdir(protegido);
  await writeFile(join(protegido, '404.html'), 'anterior');
  await assert.rejects(montarResolvedorNoEstagio(protegido, [['~A', destino]]), /EEXIST/);
  assert.deepEqual(await readdir(protegido), ['404.html']);
  assert.equal(await readFile(join(protegido, '404.html'), 'utf8'), 'anterior');

  const incompleto = join(raiz, 'incompleto');
  await mkdir(incompleto);
  await assert.rejects(montarResolvedorNoEstagio(incompleto, [['~A', destino], ['~B', destino]]),
    /Destino repetido/);
  assert.deepEqual(await readdir(incompleto), ['404.html']);
});
