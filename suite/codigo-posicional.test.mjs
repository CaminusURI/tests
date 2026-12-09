import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codificarPosicional, decodificarPosicional } from '../produto/src/codigo-posicional.ts';

const digitos = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_');
const maximo = (1n << 64n) - 1n;

test('emite os dígitos posicionais do perfil inicial, inclusive nos limites', () => {
  for (const [valor, codigo] of [
    [0n, 'A'], [63n, '_'], [64n, 'BA'], [255n, 'D_'], [256n, 'EA'],
    [(1n << 54n) + 1n, 'BAAAAAAAAB'], [maximo, 'P__________'],
  ]) {
    assert.equal(codificarPosicional(valor, digitos, maximo), codigo);
    assert.equal(decodificarPosicional(codigo, digitos, maximo), valor);
  }
});

test('conta pontos de código em um alfabeto fornecido pelo perfil', () => {
  const alfabeto = ['a', '🟢'];
  assert.equal(codificarPosicional(0n, alfabeto, 0n), 'a');
  assert.equal(codificarPosicional(2n, alfabeto, 2n), '🟢a');
});

test('lê zero e números com dígitos fora do plano básico', () => {
  const alfabeto = ['🟢', '🔵'];
  assert.equal(decodificarPosicional('🟢', alfabeto, 0n), 0n);
  assert.equal(decodificarPosicional('🔵🟢', alfabeto, 2n), 2n);
  assert.throws(() => decodificarPosicional('🟢🔵', alfabeto, 2n));
});

test('recusa códigos não canônicos ou fora do intervalo do perfil', () => {
  for (const codigo of ['', 'AA', 'AB', ' A', 'A=', '~A', 'ç', 'a/']) {
    assert.throws(() => decodificarPosicional(codigo, digitos, maximo));
  }
  assert.throws(() => decodificarPosicional('QAAAAAAAAAA', digitos, maximo), RangeError);
  assert.throws(() => decodificarPosicional('B', digitos, 0n), RangeError);
  assert.throws(() => decodificarPosicional('A', digitos, -1n), RangeError);
  assert.throws(() => decodificarPosicional(0, digitos, maximo), TypeError);
});

test('rejeita limites e alfabetos inválidos', () => {
  for (const alfabeto of [[], ['a'], ['a', 'a'], ['', 'a'], ['a', '🟢a']]) {
    assert.throws(() => codificarPosicional(0n, alfabeto, 1n));
    assert.throws(() => decodificarPosicional('a', alfabeto, 1n));
  }
  assert.throws(() => codificarPosicional(-1n, digitos, maximo), RangeError);
  assert.throws(() => codificarPosicional(maximo + 1n, digitos, maximo), RangeError);
  assert.throws(() => codificarPosicional(0n, digitos, -1n), RangeError);
  assert.throws(() => codificarPosicional(1, digitos, maximo), TypeError);
});
