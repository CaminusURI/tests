import assert from 'node:assert/strict';
import test from 'node:test';
import padrao from '../gestao/distribuicao/politica.json' with { type:'json' };
import { delegar, exigirIssue, validarGestao } from '../gestao/permissoes.ts';
import { autorizar } from '../nucleo/autoridade.ts';
import { planejarAutorizado } from '../nucleo/plano.ts';
import { planejarComplementos } from '../build/plano-release.ts';

test('cada operação exige canal, nível e identidade correspondentes', () => {
  const acesso = { ator:'12', autenticado:true, colaborador:true, proprietario:true };
  for (const acao of ['criar','alterar','remover']) {
    assert.throws(() => exigirIssue(padrao, acao, '12', acesso));
    for (const nivel of ['nenhum','autenticado','colaborador','proprietario']) {
      const p = structuredClone(padrao);
      p.issues[acao] = nivel;
      const exigir = (prova = acesso) => exigirIssue(p, acao, '12', prova);
      assert.throws(() => exigir());
      p.issues.ativa = true;
      if (nivel === 'nenhum') assert.throws(() => exigir());
      else exigir();
      assert.throws(() => exigir({...acesso, [nivel]:false}));
      assert.throws(() => exigir({...acesso, ator:'13'}));
      assert.throws(() => exigir({...acesso, autenticado:false}));
      p.issues.ativa = false;
      assert.throws(() => exigir());
      assert.equal(p.issues[acao], nivel);
    }
  }
  for (const valor of [null, {}, {allowRemovals:true, allowDestinationChanges:true},
    {...padrao, issues:{...padrao.issues, criar:true}}, {...padrao, extra:true}])
    assert.throws(() => validarGestao(valor));
});

test('duas instalações, limites globais, origem e troca de rota', () => {
  const p = structuredClone(padrao);
  const origem = { instalacao:'A', ativa:true, permissoes:{ criar:true, alterar:true, remover:true } };
  const segunda = {...origem, instalacao:'B'};
  const g = p.integracoes;
  g.instalacoes = { A:{ ativa:true, permissoes:{...origem.permissoes} },
    B:{ ativa:true, permissoes:{alterar:true} } };
  g.permissoes = {...origem.permissoes};
  assert.throws(() => delegar(p, origem));
  g.ativa = true;
  assert.equal(delegar(p, segunda).permissoes.criar, false);
  assert.equal(delegar(p, origem).permissoes.criar, true);
  assert.throws(() => delegar(p, {...origem, instalacao:'C'}));
  assert.throws(() => delegar(p, {...origem, permissoes:{}}));
  assert.equal(autorizar({...origem, permissoes:{}}, 'criar', {tipo:'post',id:'1'}, null), false);
  const vinculo = { instalacao:'A', tipo:'post', id:'1', codigo:'guia', destino:'https://example.org/a' };
  const lote = { itens:[{ tipo:'post', id:'1', acao:'sincronizar', caminho:'novo', destino:'https://example.org/b' }] };
  const troca = () => planejarAutorizado(delegar(p, origem), lote, [vinculo]);
  assert.deepEqual(troca(), ['trocar-e-alterar']);
  for (const limite of [g, g.instalacoes.A, origem]) {
    for (const acao of Object.keys(limite.permissoes)) {
      limite.permissoes[acao] = false;
      assert.throws(troca);
      limite.permissoes[acao] = true;
    }
  }
  g.instalacoes.A.ativa = false;
  assert.throws(troca);
  assert.equal(delegar(p, segunda).permissoes.alterar, true);
});

test('patch de segurança conserva as integrações e não libera o aceite final', () => {
  const plano = (lista, patch) => planejarComplementos('0.2.1','0.2.2',['jekyll'],lista,false,patch);
  assert.deepEqual(plano(['jekyll'],true), ['docs','jekyll']);
  assert.throws(() => plano(['jekyll'],false));
  assert.throws(() => plano(['jekyll','astro'],true));
});
