import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import perfil from '../config/caminus.json' with { type: 'json' };
import estrutura from '../config/estrutura.json' with { type: 'json' };
import { validarArvorePublica, validarNamespaces, validarRaizRepositorio } from '../build/blindagem.ts';
import { classificarRota } from '../produto/src/rotas.ts';

async function raizTemporaria(t) {
  const raiz = await mkdtemp(join(tmpdir(), 'caminus-raiz-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  return raiz;
}

test('o ponto segrega recursos internos e preserva sublinhados nos códigos', () => {
  validarNamespaces();
  for (const path of ['/_i.s', '/_I.S/p1/0/0.json', '/_i.caminus/build', '/_i.docs', '/guia/_i.docs']) {
    assert.equal(classificarRota(path, perfil), null);
  }
  for (const path of ['/meu_guia', '/meu_guia/parte_2/']) assert.equal(classificarRota(path, perfil).modalidade, 'manual');
  assert.equal(classificarRota('/~D_', perfil).arquivo, '/_i.s/p1/f/f.json');
  assert.throws(() => validarNamespaces({ ...perfil, prefixosInternos: ['_'] }));
  assert.throws(() => validarNamespaces({ ...perfil, manual: { ...perfil.manual, adicionais: '_-.' } }));
  assert.throws(() => validarNamespaces({ ...perfil, banco: { ...perfil.banco, alfabeto: perfil.banco.alfabeto + '.' } }));
  assert.throws(() => validarNamespaces({ ...perfil, banco: { ...perfil.banco, shard: { ...perfil.banco.shard, raiz: 'db' } } }));
});

test('a fonte dos cadastros ocupa uma raiz exclusiva e separa as modalidades', () => {
  for (const raiz of ['dados', '_I.CAMINUS', estrutura.site.montagem, perfil.banco.shard.raiz]) {
    assert.throws(() => validarNamespaces(perfil, { ...estrutura, acervo: { ...estrutura.acervo, raiz } }));
  }
  for (const banco of ['../outro.json', estrutura.acervo.manual + '/registros.json']) {
    assert.throws(() => validarNamespaces(perfil, { ...estrutura, acervo: { ...estrutura.acervo, banco } }));
  }
});

test('novos recursos de checkout exigem posição reservada', async t => {
  const raiz = await raizTemporaria(t);
  await mkdir(join(raiz, '_i.caminus', 'assets'), { recursive: true });
  await writeFile(join(raiz, 'README.md'), '');
  await validarRaizRepositorio(raiz);
  for (const nome of ['assets', 'Produto', '~D_', 'novo.html']) {
    const arquivo = join(raiz, nome);
    await writeFile(arquivo, 'recurso interno');
    await assert.rejects(validarRaizRepositorio(raiz), /estrutura reservada/);
    await rm(arquivo);
  }
  await mkdir(join(raiz, 'guia'));
  await assert.rejects(validarRaizRepositorio(raiz), /guia/);
});

test('valida inclusões e ausências inclusive dentro da pasta manual e dos shards', async t => {
  const raiz = await raizTemporaria(t);
  const lista = ['404.html', 'index.html', 'guia/inicio/data.json', '_i.s/p1/0/0.json'];
  for (const caminho of lista) {
    const partes = caminho.split('/');
    await mkdir(join(raiz, ...partes.slice(0, -1)), { recursive: true });
    await writeFile(join(raiz, caminho), '');
  }
  await validarArvorePublica(raiz, lista);
  for (const caminho of ['guia/index.html', '_i.s/fonte.ts', 'LICENSE', '~BA', '.gitignore']) {
    await writeFile(join(raiz, caminho), '');
    await assert.rejects(validarArvorePublica(raiz, lista), /imprevisto/);
    await rm(join(raiz, caminho));
  }
  await assert.rejects(validarArvorePublica(raiz, [...lista, '_i.caminus/build.js']), /namespaces públicos/);
  await assert.rejects(validarArvorePublica(raiz, [...lista, '_i.s/interno.json']), /layout/);
  await rm(join(raiz, 'index.html'));
  await assert.rejects(validarArvorePublica(raiz, lista), /ausente/);
});
