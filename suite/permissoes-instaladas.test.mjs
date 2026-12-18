import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { estadoInicial } from '../gestao/operacoes.ts';
import { aplicarLote } from '../gestao/aplicar-lote.ts';
import { lerPolitica } from '../gestao/canal-github.ts';
import { carregarEstado } from '../gestao/instalacao.ts';

const base = 'https://curto.example/';
const politica = '_i.actions/politica.json';
const estado = '_i.estado/operacoes.json';
const gravar = (arquivo, dados) => writeFileSync(arquivo, JSON.stringify(dados));

function instalar(t) {
  const anterior = process.cwd();
  const raiz = mkdtempSync(join(tmpdir(), 'caminus-permissoes-'));
  t.after(() => {
    process.chdir(anterior);
    rmSync(raiz, { recursive:true, force:true });
  });
  execFileSync(process.platform === 'win32' ? 'python' : 'python3',
    ['-m', 'zipfile', '-e', process.env.CAMINUS_ZIP, raiz]);
  process.chdir(raiz);
  mkdirSync('_i.estado');
  gravar(estado, estadoInicial());
  return JSON.parse(readFileSync(politica));
}

test('CLI instalada verifica identidade, vínculo e autorização na gravação', t => {
  const padrao = instalar(t);
  gravar('evento.json', {
    action:'opened', sender:{ id:1, login:'alice', type:'User' },
    repository:{ id:4, full_name:'org/repo' },
    issue:{ id:10, number:1, state:'open', title:'[Caminus]', body:'Criar <https://example.org/guia>',
      user:{ id:1 }, updated_at:'2026-12-18T12:00:00Z' }
  });
  // O processo isolado não faz chamadas de rede. A segunda consulta ocorre sob trava.
  writeFileSync('mock.mjs', `import { readFileSync, writeFileSync } from 'node:fs';
    const e = JSON.parse(readFileSync('evento.json'));
    const modo = process.env.MODO;
    let n = 0;
    global.fetch = async url => {
      if (url.endsWith('/issues/1')) {
        if (++n === 2 && modo === 'revogar') {
          const p = JSON.parse(readFileSync('_i.actions/politica.json'));
          p.issues.ativa = false;
          writeFileSync('_i.actions/politica.json', JSON.stringify(p));
        }
        return Response.json(e.issue);
      }
      if (url.endsWith('/permission')) return Response.json({user:{id:modo === 'outro' ? 2 : 1},permission:'read'});
      if (url.endsWith('/collaborators/alice')) return new Response(null, {status:modo === 'externo' ? 404 : 204});
      if (url.endsWith('/org/repo')) return Response.json({id:4,owner:{id:1,type:modo === 'org' ? 'Organization' : 'User'}});
      throw Error('Consulta inesperada');
    };`);
  function executar(modo, permitido) {
    gravar(estado, estadoInicial());
    const aplicar = () => execFileSync(process.execPath, ['--import','./mock.mjs','_i.actions/caminus.mjs','aplicar'],
      { env:{...process.env, MODO:modo, GITHUB_EVENT_PATH:'evento.json', GH_TOKEN:'teste',
        PAGES_URL:base, GITHUB_REPOSITORY:'org/repo'}, stdio:'pipe' });
    if (permitido) aplicar();
    else assert.throws(aplicar);
    assert.equal(JSON.parse(readFileSync(estado)).registros.length, permitido ? 1 : 0);
  }
  executar('inicial', false);
  for (const criar of ['autenticado','colaborador','proprietario']) {
    const p = {...padrao, issues:{...padrao.issues, ativa:true, criar}};
    writeFileSync(politica, '{"issues":null,' + JSON.stringify(p).slice(1));
    executar('duplicada', false);
    gravar(politica, p);
    executar(criar, true);
    if (criar === 'colaborador') {
      executar('externo', false);
      executar('outro', false);
    }
    if (criar === 'proprietario') executar('org', false);
    executar('revogar', false);
  }
});

test('revogação durante um lote preserva o estado e a leitura de eventos aceitos', async t => {
  const padrao = instalar(t);
  const contexto = { instalacao:'blog', ativa:true, permissoes:{criar:true} };
  const p = { ...padrao, integracoes:{ ativa:true, permissoes:{criar:true}, instalacoes:{
    blog:{ ativa:true, permissoes:{criar:true} }, revista:{ ativa:true, permissoes:{alterar:true} }
  } } };
  gravar(politica, p);
  const origem = { contexto, repo:'1', workflow:'1', escopo:'caminus.json', ref:'refs/heads/main' };
  gravar('_i.actions/institucional.json', [origem, {...origem, workflow:'2',
    contexto:{...contexto, instalacao:'revista', permissoes:{alterar:true}}}]);
  assert.equal((await lerPolitica('blog')).workflow, '1');
  await assert.rejects(lerPolitica('revista'));
  p.integracoes.permissoes.alterar = true;
  gravar(politica, p);
  assert.equal((await lerPolitica('revista')).workflow, '2');
  await assert.rejects(lerPolitica());

  const revisao = 'a'.repeat(40);
  const bytes = Buffer.from(JSON.stringify({ versao:1, operacao:'10', revisao, modo:'inventario',
    itens:[{ tipo:'post', id:'1', acao:'sincronizar', destino:'https://example.org/post' }] }));
  let consultas = 0;
  const aplicar = () => aplicarLote(bytes, base, '2026-12-18T12:00:00.000Z', async () => {
    if (++consultas === 2) gravar(politica, padrao);
    return { contexto, revisao };
  });
  assert.equal((await aplicar()).etapa, 'gravacao');
  assert.equal(consultas, 2);
  assert.deepEqual(await carregarEstado(), estadoInicial());
  gravar(politica, p);
  assert.equal((await aplicar()).resultado, 'aplicado');
  gravar(politica, padrao);
  assert.equal((await carregarEstado()).eventos.length, 1);
  assert.equal((await aplicar()).resultado, 'recusado');
});
