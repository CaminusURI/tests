import { execFileSync } from 'node:child_process';
import { access, cp, mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comTemporario } from './temporario.mjs';

const testes = fileURLToPath(new URL('../', import.meta.url));
const upstream = 'https://github.com/CaminusURI/Caminus.git';
const versao = process.env.CAMINUS_VERSAO || '0.2.1';
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(versao)) throw Error('Versão inválida.');
const revisao = process.env.CAMINUS_SHA ||
  execFileSync('git', ['ls-remote', '--exit-code', upstream, 'refs/heads/main'], { encoding: 'utf8' }).split(/\s/)[0];
if (!/^[0-9a-f]{40}$/.test(revisao)) throw Error('Informe o SHA completo do produto.');
const navegador = process.env.CAMINUS_NAVEGADOR || 'firefox';
const relatorio = resolve(process.env.CAMINUS_RELATORIO || 'relatorio');
const etapas = [];
let contagens;
let pastaDeTrabalho;
let falhou = false;
async function etapa(nome, acao) {
  const inicio = Date.now();
  try {
    const valor = await acao();
    etapas.push({ nome, resultado: 'Passou', segundos: (Date.now() - inicio) / 1000 });
    return valor;
  } catch (erro) {
    etapas.push({ nome, resultado: 'Falhou', segundos: (Date.now() - inicio) / 1000 });
    throw erro;
  }
}

try {
  await comTemporario(async pasta => {
    pastaDeTrabalho = pasta;
    const fonte = join(pasta, 'fonte'), entregas = join(pasta, 'entregas'), runtime = join(pasta, 'temporarios');
    await mkdir(fonte);
    await mkdir(runtime);
    const env = { ...process.env, TMPDIR: runtime, TMP: runtime, TEMP: runtime };
    const executar = (programa, argumentos, capturar = false) => {
      try {
        return execFileSync(programa, argumentos, { cwd: fonte, env, windowsHide: true, encoding: 'utf8',
          maxBuffer: 32 * 1024 * 1024, stdio: capturar ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
      } catch (erro) {
        if (erro.stdout) process.stdout.write(erro.stdout);
        throw erro;
      }
    };
    const node = (args, capturar = false) => executar(process.execPath, args, capturar);
    const npm = args => process.platform === 'win32'
      ? node([join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), ...args])
      : executar('npm', args);
    await etapa('Checkout e compilação da revisão', async () => {
      executar('git', ['init', '-q']);
      executar('git', ['config', 'core.autocrlf', 'false']);
      executar('git', ['fetch', '-q', '--no-tags', upstream, 'refs/heads/main:refs/remotes/upstream/main']);
      executar('git', ['merge-base', '--is-ancestor', revisao, 'refs/remotes/upstream/main']);
      executar('git', ['checkout', '-q', '--detach', revisao]);
      if (executar('git', ['rev-parse', 'HEAD'], true).trim() !== revisao) throw Error('Revisão divergente.');
      // Revisões anteriores usavam outra CLI de release. Execute apenas a preparação local.
      await access(join(fonte, '_i.caminus/build/arquivo-zip.ts'));
      node(['_i.caminus/build/release.ts', 'preparar', versao, entregas]);
    });
    await etapa('Conteúdo dos ZIPs de produto, documentação e integrações', () => {
      env.CAMINUS_ZIP = executar(process.platform === 'win32' ? 'python' : 'python3',
        [join(testes, 'scripts/arquivos.py'), fonte, entregas, versao], true).trim();
    });
    await etapa('Testes de contratos, instalação, interfaces e limpeza', async () => {
      for (const perfil of ['produto', 'prototipos/interfaces']) npm(['ci', '--prefix', '_i.caminus/' + perfil]);
      const base = join(fonte, '_i.caminus');
      const diretorio = join(base, 'testes');
      await cp(join(testes, 'suite'), diretorio, { recursive: true });
      await cp(join(testes, 'interfaces'), join(base, 'prototipos/interfaces'), { recursive: true });
      await cp(join(testes, 'ensaios'), join(base, 'produto/ensaios'), { recursive: true });
      // A suíte da interface compara a compilação em estágio com a saída convencional.
      node(['_i.caminus/prototipos/interfaces/compilar.mjs', '--produto']);
      const entradas = (await readdir(join(testes, 'suite'))).filter(p => p.endsWith('.test.mjs')).sort().map(p => join(diretorio, p));
      entradas.push(join(base, 'prototipos/interfaces/bundle.test.mjs'), join(testes, 'scripts/limpeza.test.mjs'));
      const tap = node(['--test', '--test-reporter=tap', '--test-concurrency=4', ...entradas], true);
      process.stdout.write(tap);
      const numero = chave => {
        const match = tap.match(new RegExp('^# ' + chave + ' (\\d+)\\s*$', 'm'));
        if (!match) throw Error('Contagem TAP ausente: ' + chave);
        return Number(match[1]);
      };
      contagens = { testes: numero('tests'), passaram: numero('pass'), falharam: numero('fail'), ignorados: numero('skipped') };
      if (contagens.testes < 1 || contagens.testes !== contagens.passaram) throw Error('Suíte incompleta.');
    });
    await etapa('Navegação real e GET único em servidor temporário', () => {
      node(['_i.caminus/produto/ensaios/navegar-404.mjs', navegador]);
    });
    if (process.env.CAMINUS_MEDIR === '1') {
      await etapa('Medição de compactação com amostras públicas', () => node(['_i.caminus/produto/ensaios/medir-shards.mjs']));
    }
  });
} catch (erro) {
  falhou = true;
  console.error(erro.message);
}
if (pastaDeTrabalho) {
  try {
    await etapa('Remoção do checkout, dos ZIPs e dos cadastros temporários', async () => {
      try {
        await access(pastaDeTrabalho);
      } catch (erro) {
        if (erro.code === 'ENOENT') return;
        throw erro;
      }
      throw Error('A área de ensaio ainda existe após a limpeza.');
    });
  } catch (erro) {
    falhou = true;
    console.error(erro.message);
  }
}
const run = process.env.GITHUB_RUN_ID;
const url = /^\d+$/.test(run || '') ? 'https://github.com/CaminusURI/tests/actions/runs/' + run : null;
const dados = { revisao, versao, data: new Date().toISOString(), resultado: falhou ? 'Falhou' : 'Passou', etapas, contagens, url };
await mkdir(relatorio, { recursive: true });
if ((await readdir(relatorio)).length) throw Error('Use um diretório de relatório novo ou vazio.');
await writeFile(join(relatorio, 'resultado.json'), JSON.stringify(dados, null, 2) + '\n');
await writeFile(join(relatorio, 'index.html'), `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Testes do Caminus</title>
<style>html{color-scheme:light dark;font:1rem/1.55 system-ui,sans-serif}body{max-width:48rem;margin:8vh auto;padding:0 1.25rem}h1{line-height:1.12}td,th{text-align:left;padding:.45rem;border-bottom:1px solid #8886}table{border-collapse:collapse;width:100%}code{overflow-wrap:anywhere}</style>
<main><h1>Testes do Caminus</h1><p><strong>${dados.resultado}</strong> · ${dados.data} · versão ensaiada ${versao}</p>
<p>Revisão do produto <a href="https://github.com/CaminusURI/Caminus/commit/${revisao}"><code>${revisao}</code></a></p>
<table><thead><tr><th>Etapa</th><th>Resultado</th><th>Segundos</th></tr></thead><tbody>${etapas.map(e => '<tr><td>' + e.nome + '</td><td>' + e.resultado + '</td><td>' + e.segundos.toFixed(1) + '</td></tr>').join('')}</tbody></table>
${contagens ? '<p>' + contagens.passaram + ' de ' + contagens.testes + ' testes aprovados.</p>' : ''}
<p><a href="resultado.json">Resultado em JSON</a>${url ? ' · <a href="' + url + '">Execução no GitHub Actions</a>' : ''}</p></main></html>\n`);
if (falhou) process.exitCode = 1;
