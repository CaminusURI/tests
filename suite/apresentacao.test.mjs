import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarApresentacao } from '../produto/src/apresentacao.ts';

const ids = ['title', 'message', 'path', 'notice', 'retry', 'destination'];
const vista = { idioma: 'pt-BR', titulo: 'Link não confirmado', mensagem: 'Confira o caminho.',
  aviso: 'Consulta concluída.', rotuloRepetir: 'Tentar novamente', rotuloDestino: 'Abrir destino', podeRepetir: true };

test('localiza os controles uma vez e preserva o destino ao mudar o idioma e o estado', () => {
  const elementos = Object.fromEntries(ids.map(id => [id, {}]));
  const consultas = [];
  const doc = { documentElement: {} };
  const apresentar = criarApresentacao({ ownerDocument: doc, querySelector(seletor) {
    consultas.push(seletor);
    return elementos[seletor.slice(1)];
  } }, '/Guia/%23?privado#frag');
  Object.assign(elementos.destination, { href: 'https://example.org/%2F?', hidden: false });
  apresentar(vista);
  assert.equal(elementos.path.textContent, '/Guia/%23');
  assert.equal(elementos.retry.hidden, false);
  apresentar({ ...vista, idioma: 'es', titulo: 'Abriendo', mensagem: '<b>literal</b>', podeRepetir: false });
  assert.deepEqual(consultas, ids.map(id => '#' + id));
  assert.equal(doc.documentElement.lang, 'es');
  assert.equal(doc.title, 'Abriendo · Caminus');
  assert.equal(elementos.message.textContent, '<b>literal</b>');
  assert.equal(elementos.retry.hidden, true);
  assert.deepEqual(elementos.destination, { href: 'https://example.org/%2F?', hidden: false, textContent: 'Abrir destino' });
});

test('identifica o ID que falta antes de montar o modelo', () => {
  for (const id of ids) {
    assert.throws(() => criarApresentacao({ querySelector: s => s === '#' + id ? null : {} }, '/guia'),
      erro => erro.message.includes('#' + id));
  }
});
