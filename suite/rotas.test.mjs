import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { arquivoDoCodigoBanco, codigoNaBase } from '../produto/src/rotas.ts';

const perfil = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url), 'utf8'));

test('extrai o código somente sob a base e preserva a caixa e a barra terminal', () => {
  for (const base of ['/ensaio/', '/ensaio']) {
    assert.equal(codigoNaBase('/ensaio/Guia/', base, []), 'Guia/');
    assert.equal(codigoNaBase('/ensaio/~Qa', base, []), '~Qa');
    for (const p of ['/ensaiox/Guia', '/ensaio', '/ensaio/', '/ensaio//Guia']) {
      assert.equal(codigoNaBase(p, base, []), null);
    }
  }
  assert.equal(codigoNaBase('/Guia', perfil.basePublica, perfil.prefixosInternos), 'Guia');
});

test('exclui reservas de primeiro nível e grafias que não podem ser códigos', () => {
  for (const p of ['/', '/_i.s/p1', '/INFRAteste', '/a//b', '/guia//', '/a%2Fb', '/a.b', '/a\\b', '/a?x', '/a#x']) {
    assert.equal(codigoNaBase(p, '/', ['_', 'infra']), null);
  }
  assert.equal(codigoNaBase('/a/infra', '/', ['infra']), 'a/infra');
});

test('localiza os códigos emitidos no arquivo previsto pelo RCF', () => {
  for (const [codigo, arquivo] of [
    ['~A', '0/0'], ['~BA', '4/0'], ['~Qa', '1/a'], ['~qa', '9/a'],
    ['~D_', 'f/f'], ['~EA', '0/0'], ['~P__________', 'f/f'],
  ]) {
    assert.equal(arquivoDoCodigoBanco(codigo, perfil.banco), '_i.s/p1l1/' + arquivo + '.json');
  }
  const alternativo = { ...perfil.banco, prefixo: '!', alfabeto: 'ab', maximo: '3' };
  assert.equal(arquivoDoCodigoBanco('!ba', alternativo), '_i.s/p1l1/0/2.json');
});

test('rejeita grafias ambíguas, valores fora do perfil e rotas de pasta no banco', () => {
  for (const codigo of ['', '~', 'BA', 'guia', '~AA', '~~BA', '~BA/', '~B/A', '~QAAAAAAAAAA', '~%41', '~K']) {
    assert.equal(arquivoDoCodigoBanco(codigo, perfil.banco), null);
  }
});
