import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caminhosNaPublicacao } from '../produto/src/montagens.ts';

const atual = new URL('https://curto.example/links/Guia/?idioma=pt#inicio');
const aliases = ['https://usuario.example/Caminus/', 'https://local.example:8443/ensaio'];
const caminhos = (url, lista = aliases) => caminhosNaPublicacao(new URL(url), atual, '/links', lista);

test('projeta domínio principal e aliases na mesma raiz lógica', () => {
  for (const url of [
    'http://CURTO.EXAMPLE.:80/links/Guia/?a=1#x',
    'https://usuario.example:443/Caminus/Guia/',
    'https://local.example:8443/ensaio/Guia/',
  ]) assert.deepEqual(caminhos(url), ['/Guia/']);
  assert.deepEqual(caminhos('https://curto.example/links'), ['/']);
  assert.deepEqual(caminhos('https://usuario.example/Caminus/'), ['/']);
});

test('preserva fronteira, caixa e escapes do caminho e separa portas e hosts', () => {
  for (const url of [
    'https://curto.example/links-extra/guia', 'https://curto.example/LINKS/guia',
    'https://outro.example/links/guia', 'https://local.example/ensaio/guia',
    'https://usuario.example/Caminus2/rota', 'https://curto.example:8443/links/rota',
  ]) assert.deepEqual(caminhos(url), []);
  const url = new URL('https://usuario.example/Caminus/a%2Fb//?x=1&x=2#');
  assert.deepEqual(caminhosNaPublicacao(url, atual, '/links/', aliases), ['/a%2Fb//']);
  assert.equal(url.href, 'https://usuario.example/Caminus/a%2Fb//?x=1&x=2#');
});

test('mantém todas as interpretações de bases sobrepostas e elimina repetições', () => {
  assert.deepEqual(caminhos('https://curto.example/links/sub/guia', [
    'https://curto.example/links/', 'http://curto.example./links/sub/',
  ]), ['/sub/guia', '/guia']);
});

test('suporta montagem na raiz e rejeita aliases de configuração inválidos', () => {
  assert.deepEqual(caminhosNaPublicacao(new URL('https://curto.example/'), atual, '/', []), ['/']);
  for (const alias of ['ftp://usuario.example/x', '/relativo', 'https://u@usuario.example/',
    'https://usuario.example/base?', 'https://usuario.example/base#x']) {
    assert.throws(() => caminhos('https://curto.example/links/guia', [alias]), TypeError);
  }
  for (const base of ['//outro.example/', '/rota?x=1', 'relativa']) {
    assert.throws(() => caminhosNaPublicacao(atual, atual, base, []), TypeError);
  }
});
