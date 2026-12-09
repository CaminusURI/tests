import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse, serializeOuter } from 'parse5';
import './compactar-fragmento.test.mjs';

const ler = nome => readFileSync(new URL(nome, import.meta.url), 'utf8');
const html = ler('../../dist/produto/404.html');
const perfil = JSON.parse(ler('../../config/caminus.json'));
const compilador = fileURLToPath(new URL('compilar.mjs', import.meta.url));
test('o documento de produção ocupa uma linha sem comentários HTML', () => {
  assert.doesNotMatch(html, /[\r\n\t]|<!--/u);
});
const compilar = (cwd, ...args) => execFileSync(process.execPath, [compilador, ...args], {
  cwd, stdio: 'pipe', encoding: 'utf8',
});

test('o compilador aceita estágios existentes, preserva os bytes e exige uma saída nova', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'caminus-404-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bytes = Buffer.from(html, 'utf8');
  for (const pasta of ['relativo com espaços', join(dir, 'absoluto com espaços')]) {
    const destino = resolve(dir, pasta);
    await mkdir(destino);
    compilar(dir, '--produto', '--estagio', pasta);
    assert.deepEqual(await readdir(destino), ['404.html']);
    assert.deepEqual(readFileSync(join(destino, '404.html')), bytes);
  }
  const existente = join(dir, 'relativo com espaços');
  assert.throws(() => compilar(dir, '--produto', '--estagio', existente), /EEXIST/);
  assert.deepEqual(readFileSync(join(existente, '404.html')), bytes);
  assert.throws(() => compilar(dir, '--produto', '--estagio', 'ausente'), /ENOENT/);
  await assert.rejects(stat(join(dir, 'ausente')), { code: 'ENOENT' });
});

test('argumentos incompletos, fora de ordem ou extras não iniciam a compilação', () => {
  for (const args of [
    ['--estagio', '.'], ['--produto', '--estagio'], ['--produto', '--estagio', '--produto'],
    ['--produto', '--outra'], ['--produto', '--produto'], ['--produto', '--estagio', '.', 'extra'],
    ['avulso'],
  ]) assert.throws(() => compilar(undefined, ...args), /Uso: node compilar\.mjs/);
});
const atributo = (no, nome) => no.attrs?.find(a => a.name === nome)?.value;
function elementos(no) {
  return [no, ...(no.content?.childNodes ?? no.childNodes ?? []).flatMap(elementos)];
}
function unico(lista, predicado) {
  const encontrados = lista.filter(predicado);
  assert.equal(encontrados.length, 1);
  return encontrados[0];
}

test('o bundle tem um documento, um modelo e recursos inline, com o marcador no prefixo', () => {
  const nos = elementos(parse(html, { scriptingEnabled: false }));
  for (const tag of ['html', 'head', 'body', 'template', 'noscript', 'style', 'script']) {
    unico(nos, no => no.tagName === tag);
  }
  assert.ok(Buffer.from(html).subarray(0, 1024).includes(Buffer.from(perfil.resolvedor.marcador404)));
  assert.ok(html.includes('<script data-cfasync="false">'));
  const ids = nos.map(no => atributo(no, 'id')).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.includes('scenario'), false);
  for (const no of nos) {
    assert.equal(atributo(no, 'src'), undefined);
    const href = atributo(no, 'href');
    if (href !== undefined) assert.ok(href === 'data:,' || href.startsWith('#'));
  }
});

test('incorpora no documento os avisos do leitor zlib', () => {
  const nos = elementos(parse(html, { scriptingEnabled: false }));
  const licenca = unico(nos, no => no.tagName === 'meta' && atributo(no, 'name') === 'license');
  const fontes = ['../../produto/node_modules/pako/LICENSE', '../../produto/licencas/pako-zlib.txt'];
  assert.equal(atributo(licenca, 'content'), fontes.map(f => ler(f).trim().replace(/\s+/gu, ' ')).join(' '));
  const script = unico(nos, no => no.tagName === 'script').childNodes[0].value;
  assert.doesNotMatch(script, /\/\*!|[\r\n\t]/u);
  assert.ok(html.endsWith('</script></body></html>'));
});

test('preserva os textos e controles nativos do NOSCRIPT editável e as duas artes aprovadas', () => {
  const nos = elementos(parse(html, { scriptingEnabled: false }));
  const ns = elementos(unico(nos, no => no.tagName === 'noscript'));
  const original = elementos(parse(ler('noscript.html')));
  const originalNs = elementos(unico(original, no => atributo(no, 'data-interface') === 'noscript'));
  for (const tag of ['h1', 'p', 'details']) {
    const conteudo = lista => lista.filter(no => no.tagName === tag).map(serializeOuter);
    assert.deepEqual(conteudo(ns), conteudo(originalNs));
  }
  for (const [arquivo, cena] of [['404.model.html', 'erro'], ['processamento.html', 'processamento']]) {
    const modelo = elementos(parse(ler(arquivo)));
    const matriz = unico(modelo, no => atributo(no, 'class') === 'matrix');
    const final = unico(nos, no => atributo(no, 'class') === 'matrix' && atributo(no, 'data-cena') === cena);
    const pontos = no => no.childNodes.filter(filho => filho.tagName === 'i').map(filho => filho.attrs);
    assert.deepEqual(pontos(final), pontos(matriz));
  }
});
