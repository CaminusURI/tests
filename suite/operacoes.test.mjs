import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicarPedido, estadoInicial, interpretarPedido, validarEstado } from '../gestao/operacoes.ts';

const url = 'https://example.org/guia';
const outra = 'https://example.org/novo';
const base = 'https://pages.example.org/demo/';
const criador = '9007199254740993';
const terceiro = '9007199254740992';
function contexto(numero, opcoes = {}) {
  return { repo: 'owner/instalacao', numero, issue: String(numero + 100), titular: criador, ator: criador,
    revisao: '2099-01-01T00:00:00Z', mantenedor: false, base, ocupados: [], manuais: [],
    politica: {
      issues: { ativa:true, criar:'autenticado', alterar:opcoes.alterar ? 'autenticado' : 'nenhum',
        remover:opcoes.remover ? 'autenticado' : 'nenhum' },
      integracoes: { ativa:false, permissoes:{}, instalacoes:{} }
    },
    acesso: { ator:opcoes.ator ?? criador, autenticado:true, colaborador:false, proprietario:false },
    ...opcoes };
}
const pedido = frase => interpretarPedido('Caminus', frase);
const criar = pedido('Encurte <' + url + '>.');
const alterar = pedido('Troque o destino do código `~A` para <' + outra + '>.');
const remover = pedido('Remova o código `~A`.');

test('interpreta uma afirmação completa e permite ordem livre dos campos', () => {
  assert.deepEqual(interpretarPedido('Encurte ' + url, ''), criar);
  assert.deepEqual(pedido('Novo destino: ' + outra + '\nCódigo: ~A\nOperação: alterar'), alterar);
  assert.deepEqual(pedido('Destino atual: <' + url + '>\nOperação: remover'), { tipo: 'remover', seletor: { atual: url } });
  assert.deepEqual(pedido('Remover o destino atual <' + url + '>'), { tipo: 'remover', seletor: { atual: url } });
  assert.equal(pedido('Criar <HTTPS://EXAMPLE.ORG/Um!>!').destino, 'https://example.org/Um!');
  assert.equal(pedido('Criar ' + url + '?x=XYZ%2f&x=%2F#fim').destino, url + '?x=XYZ%2f&x=%2F#fim');
  for (const texto of ['Não remova o código ~A', '> Remova o código ~A', 'Remova o código ~A e crie outro',
    'Criar ' + url + ' ou ' + outra, 'Criar ' + url + '.', 'Operação: criar\nDestino: '+url+'\nDestino: '+outra,
    'Operação: remover\nCódigo: ~A\nDestino atual: '+url, 'Alterar o código ~AA para <'+url+'>',
    'Criar https://@example.org/', 'Remova o código ~A\nAutor: 1']) assert.throws(() => pedido(texto), texto);
  assert.throws(() => interpretarPedido('Remover o código ~A', 'Criar <' + url + '>'));
});

test('criação, alteração e remoção mantêm o diário e nunca reatribuem um código', () => {
  const inicial = estadoInicial();
  const criado = aplicarPedido(inicial, criar, contexto(1));
  assert.equal(inicial.proximo, '0');
  assert.deepEqual(criado.registros, [{ codigo: '~A', destino: url, titular: criador }]);
  assert.equal(criado.operacoes[0].issue, '101');
  assert.equal(aplicarPedido(criado, criar, contexto(1)), criado);
  const movido = aplicarPedido(criado, alterar, contexto(2, { alterar: true,
    ator: terceiro, titular: terceiro, mantenedor: true }));
  assert.deepEqual(movido.registros, [{ codigo: '~A', destino: outra, titular: criador }]);
  assert.throws(() => aplicarPedido(movido, criar, contexto(1)), /substituiu/);
  assert.throws(() => aplicarPedido(movido, remover, contexto(3, { remover: true, revisao: '2000-01-01T00:00:00Z' })), /registro mudou/);
  const excluido = aplicarPedido(movido, pedido('Remover o destino atual ' + outra), contexto(3, { remover: true }));
  assert.deepEqual(excluido.registros, []);
  assert.equal(excluido.operacoes[2].destino, null);
  const seguinte = aplicarPedido(excluido, criar, contexto(4));
  assert.equal(seguinte.registros[0].codigo, '~B');
  validarEstado(seguinte);
});

test('rejeita autoridade insuficiente, reedição material, unicidade, laços e colisões posteriores', () => {
  const novo = estadoInicial();
  assert.throws(() => aplicarPedido(novo, criar, contexto(1, { ator: terceiro, mantenedor: true })), /confirmar/);
  const criado = aplicarPedido(novo, criar, contexto(1));
  for (const acao of [alterar, remover]) {
    assert.throws(() => aplicarPedido(criado, acao, contexto(2)), /não autorizada/);
    assert.throws(() => aplicarPedido(criado, acao, contexto(2, { alterar: true,
      remover: true, ator: terceiro })), /titularidade/);
  }
  assert.throws(() => aplicarPedido(criado, criar, contexto(2)), /repetido/);
  assert.throws(() => aplicarPedido(criado, criar, contexto(2, { ocupados: ['~a'] })), /raiz/);
  assert.throws(() => aplicarPedido(criado, alterar, contexto(1, { alterar:true })), /já teve outro/);
  assert.throws(() => aplicarPedido(novo, criar, contexto(1, { manuais: [['guia', url]] })), /repetido/);
  assert.throws(() => aplicarPedido(novo, pedido('Excluir o destino atual ' + url), contexto(1, { remover:true, manuais: [['guia', url]] })), /manual/);
  assert.throws(() => aplicarPedido(novo, pedido('Criar ' + base + '~A'), contexto(1)), /laço na publicação/);
  assert.throws(() => aplicarPedido(novo, criar, contexto(1, { titular: Number(criador) })), /identidade/);
  assert.deepEqual(novo, estadoInicial());
});

test('ocupação integral do nome, lacunas e cobertura do contador sobrevivem ao retry', () => {
  const reservas = ['~a', '~B.html'];
  const salvo = aplicarPedido(estadoInicial(), criar, contexto(1, { ocupados: reservas }));
  assert.deepEqual(salvo.lacunas, [{ codigo: '~A', motivo: 'ocupado-na-raiz' }]);
  assert.equal(salvo.registros[0].codigo, '~B');
  assert.equal(salvo.proximo, '2');
  assert.equal(aplicarPedido(salvo, criar, contexto(1)), salvo);
  for (const mod of [{ lacunas: [] }, { proximo: '3' }, { registros: [] }, { operacoes: [] },
    { registros: [{ ...salvo.registros[0], titular: terceiro }] }]) {
    assert.throws(() => validarEstado({ ...salvo, ...mod }));
  }
});
