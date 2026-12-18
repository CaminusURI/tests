import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { normalizarCodigoManual } from '../produto/src/codigo-manual.ts';
import { classificarRota } from '../produto/src/rotas.ts';

const perfil = JSON.parse(readFileSync(new URL('../config/caminus.json', import.meta.url), 'utf8'));
const manual = perfil.manual;

test('normaliza pastas manuais e admite uma barra terminal', () => {
  for (const [entrada, esperado] of [
    ['Guia', 'guia'], ['gUIA/', 'guia'], ['Amendoa/Plus/', 'amendoa/plus'],
    ['0-a/b_2/C/D', '0-a/b_2/c/d'], ['Z'.repeat(32), 'z'.repeat(32)],
  ]) assert.equal(normalizarCodigoManual(entrada, manual), esperado);
});

test('rejeita grafias inválidas, reservas em qualquer nível e excesso de tamanho', () => {
  for (const entrada of ['', '/', '/guia', 'a//b', 'a//', '_guia', 'a/-b', 'a.b', 'a%2Fb',
    'a\\b', '~A', 'AUX', 'a/CoM1', 'A/LPT9/', 'a/b/c/d/e', 'z'.repeat(33), 'K', 'á']) {
    assert.equal(normalizarCodigoManual(entrada, manual), null, entrada);
  }
});

test('respeita os conjuntos, os limites e os nomes reservados do perfil', () => {
  const alternativo = { ...manual, iniciais: 'ab', adicionais: '9', maxSegmentos: 1,
    maxCaracteresPorSegmento: 2, segmentosReservados: ['bb'] };
  assert.equal(normalizarCodigoManual('A9', alternativo), 'a9');
  for (const entrada of ['a-', '9a', 'bb', 'abc', 'a/b', 'c']) {
    assert.equal(normalizarCodigoManual(entrada, alternativo), null);
  }
});

test('integra o pathname a um único caminho de dados sob a base publicada', () => {
  const p = { ...perfil, basePublica: '/ensaio/', manual: { ...manual, arquivo: 'destino.json' } };
  for (const path of ['/ensaio/Guia', '/ensaio/Guia/']) {
    assert.deepEqual(classificarRota(path, p), {
      modalidade: 'manual', codigo: 'guia', arquivo: '/ensaio/guia/destino.json',
    });
  }
  assert.deepEqual(classificarRota('/ensaio/~Qa', p), {
    modalidade: 'banco', codigo: '~Qa', arquivo: '/ensaio/_i.s/p1l1/1/a.json',
  });
  for (const path of ['/Guia', '/ensaiox/a', '/ensaio/~BA/', '/ensaio/~AA', '/ensaio/_i.s', '/ensaio/a/con']) {
    assert.equal(classificarRota(path, p), null, path);
  }
});
