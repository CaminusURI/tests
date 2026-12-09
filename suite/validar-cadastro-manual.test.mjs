import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { validarCadastroManual } from '../build/validar-cadastro-manual.ts';

const perfil = JSON.parse(await readFile(new URL('../config/caminus.json', import.meta.url)));
const codigo = 'guia/inicio';
const destino = 'https://example.org/a%2Fb?x=1&x=2#';
const envelope = ['to.jcem', 1, 1, [[codigo, destino]]];
const bytes = Buffer.from(JSON.stringify(envelope, null, 2));
const arquivo = codigo + '/data.json';

test('preserva o destino literal e identifica a pasta desde a raiz manual em outra montagem', () => {
  const alternativo = { ...perfil, basePublica: '/projeto/', manual: { ...perfil.manual, arquivo: 'rota.json' } };
  assert.deepEqual(validarCadastroManual(codigo + '/rota.json', bytes, alternativo), [codigo, destino]);
  assert.throws(() => validarCadastroManual(arquivo, bytes, alternativo), TypeError);
});

test('só aceita a grafia física exata da rota manual', () => {
  for (const caminho of ['data.json', '/data.json', '/' + arquivo, 'Guia/inicio/data.json',
    'guia//inicio/data.json', 'guia/inicio//data.json', '~A/data.json', '_i.s/data.json',
    'guia/../inicio/data.json', 'guia%2Finicio/data.json', 'guia\\inicio/data.json']) {
    assert.throws(() => validarCadastroManual(caminho, bytes, perfil), /arquivo inválido|Caminho de cadastro/i);
  }
});

test('conta todos os bytes do arquivo antes de tentar interpretar o envelope', () => {
  const comTeto = limiteBuildBytes => ({ ...perfil, dados: { ...perfil.dados, limiteBuildBytes } });
  assert.deepEqual(validarCadastroManual(arquivo, bytes, comTeto(bytes.length)), [codigo, destino]);
  assert.throws(() => validarCadastroManual(arquivo, bytes, comTeto(bytes.length - 1)), RangeError);
  assert.throws(() => validarCadastroManual(arquivo, Uint8Array.of(255, 255), comTeto(1)), RangeError);
  for (const teto of [0, -1, 1.5, Infinity, 2 ** 53]) {
    assert.throws(() => validarCadastroManual(arquivo, bytes, comTeto(teto)), RangeError);
  }
});

test('rejeita divergência com a pasta, metadados extras, aliases e corpo inválido', () => {
  for (const tupla of [['outro', destino], [codigo, destino, 'titular'], [codigo, '0example.org/']]) {
    const corpo = Buffer.from(JSON.stringify(['to.jcem', 1, 1, [tupla]]));
    assert.throws(() => validarCadastroManual(arquivo, corpo, perfil), TypeError);
  }
  for (const corpo of [Buffer.from('['), Uint8Array.of(255), Buffer.from(JSON.stringify(['to.jcem', 2, 1, [[codigo, destino]]]))]) {
    assert.throws(() => validarCadastroManual(arquivo, corpo, perfil), TypeError);
  }
});
