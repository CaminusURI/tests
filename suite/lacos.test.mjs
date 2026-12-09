import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validarDestinoSemLaco } from '../produto/src/lacos.ts';
import { caminhoDoResolvedor } from '../produto/src/rotas.ts';

const perfil = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url)));
const atual = 'https://principal.example/links/Guia/?origem=1#inicio';
const aliases = ['https://pages.example/projeto/'];
const montagem = { ...perfil, basePublica: '/links/' };
const validar = (url, pagina = atual) => validarDestinoSemLaco(url, pagina, montagem, aliases);

test('o classificador relativo reconhece apenas os recursos previstos no perfil', () => {
  for (const caminho of ['/404.html', '/guia', '/Guia/Inicio/', '/~A', '/_i.s', '/_i.s/p1/0/0.json', '/Guia/data.json']) {
    assert.equal(caminhoDoResolvedor(caminho, montagem), true, caminho);
  }
  for (const caminho of ['/', '/index.html', '/manual.pdf', '/_i.s-outro/nota.pdf', '/data.json', '/~A/data.json']) {
    assert.equal(caminhoDoResolvedor(caminho, montagem), false, caminho);
  }
  const outro = { ...perfil, manual: { ...perfil.manual, arquivo: 'alvo.json' },
    banco: { ...perfil.banco, shard: { ...perfil.banco.shard, raiz: '_dados' } } };
  assert.equal(caminhoDoResolvedor('/guia/alvo.json', outro), true);
  assert.equal(caminhoDoResolvedor('/guia/data.json', outro), false);
  assert.equal(caminhoDoResolvedor('/_dados/a.json', outro), true);
  assert.equal(caminhoDoResolvedor('/_i.s/a.json', outro), false);
});

test('bloqueia laços inclusive pela montagem alternativa e preserva destinos públicos', () => {
  for (const url of ['http://principal.example./links/guia#x', 'https://pages.example/projeto/~A?x',
    'https://pages.example/projeto/_i.s/p1/0/0.json', 'https://pages.example/projeto/Guia/data.json',
    'https://pages.example/projeto/404.html']) assert.throws(() => validar(url), TypeError, url);
  for (const url of ['https://pages.example/projeto/', 'https://principal.example/links/index.html',
    'https://pages.example/projeto/manual.pdf?x=%2F&x=2#', 'https://pages.example/projeto2/guia',
    'https://pages.example:8443/projeto/guia', 'https://outro.example/projeto/guia']) assert.equal(validar(url), url);
  assert.throws(() => validar('https://pages.example/projeto/manual.pdf?outro',
    'https://principal.example/links/manual.pdf#leitura'), TypeError);
  assert.throws(() => validar('HTTPS://EXAMPLE.ORG/a'), TypeError);
});
