import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lerDestinoManual } from '../produto/src/dados-manual.ts';

const { dados: perfil } = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url), 'utf8'));
const codigo = 'amendoa/plus';
const destino = 'https://example.org/guia%2F?ord=1&ord=2#';
const registro = [codigo, destino];
const envelope = registros => ['to.jcem', 1, 1, registros];

test('preserva o destino literal da pasta e a identidade do perfil', () => {
  const dado = envelope([registro]);
  assert.equal(lerDestinoManual(dado, codigo, perfil), destino);
  assert.equal(lerDestinoManual(['outro', 1, 1, [registro]], codigo, { ...perfil, identificador: 'outro' }), destino);
  assert.throws(() => lerDestinoManual(dado, 'amendoa', perfil), TypeError);
});

test('confere identidade e versões por igualdade estrita', () => {
  for (const dado of [null, {}, [], [...envelope([registro]), 'extra'],
    ['outro', 1, 1, [registro]], ['to.jcem', 2, 1, [registro]], ['to.jcem', 1, '1', [registro]]]) {
    assert.throws(() => lerDestinoManual(dado, codigo, perfil), TypeError);
  }
});

test('exige um único par código e destino literal canônico', () => {
  for (const registros of [[], [registro, registro], {}, [null], [[codigo]], [[codigo, destino, 'autor']],
    [['outro', destino]], [[codigo, 1]], [[codigo, '0example.org/']], [[codigo, 'HTTPS://EXAMPLE.ORG']]]) {
    assert.throws(() => lerDestinoManual(envelope(registros), codigo, perfil), TypeError);
  }
});
