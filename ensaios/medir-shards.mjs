import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { codificarPosicional } from '../src/codigo-posicional.ts';
import { lerDestinoShard } from '../src/dados-shard.ts';
import { canonizarDestino } from '../src/destino.ts';
import { expandirZlib } from '../src/expandir-zlib.ts';
import { distribuirShards } from '../src/distribuir-shards.ts';
import { arquivoDoCodigoBanco } from '../src/rotas.ts';

const { dados, banco } = JSON.parse(readFileSync(new URL('../../config/caminus.json', import.meta.url)));
const { prefixos, segmentos } = dados.aliases;
const tabela = Buffer.byteLength(JSON.stringify([prefixos, segmentos]));

async function obter(url) {
  const resposta = await fetch(url, { headers: { 'User-Agent': 'Caminus-public-sample' }, signal: AbortSignal.timeout(20000) });
  if (!resposta.ok) throw new Error('Falha HTTP ' + resposta.status + ' em ' + url);
  return resposta.json();
}

async function encurtador() {
  const titulos = [];
  for (let pagina = 1; pagina <= 5; pagina++) {
    const itens = await obter('https://api.github.com/repos/nelsontky/gh-pages-url-shortener-db/issues?state=all&sort=created&direction=asc&per_page=100&page=' + pagina);
    titulos.push(...itens.filter(item => !item.pull_request).map(item => item.title));
  }
  return titulos;
}

async function hackerNews() {
  const resposta = await obter('https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=created_at_i%3C1764547200&hitsPerPage=500');
  return resposta.hits.map(item => item.url);
}

function medir(urls, quantidade) {
  const registros = urls.map((url, i) => {
    const bucket = i % quantidade;
    const valor = BigInt(banco.shard.buckets * Math.floor(i / quantidade) + bucket);
    return [banco.prefixo + codificarPosicional(valor, [...banco.alfabeto], BigInt(banco.maximo)), url];
  });
  const esperados = new Map(registros);
  // Medir somente os bytes baixados pelo leitor ativo.
  const arquivos = distribuirShards(registros, dados, { ...banco, layoutCompativel: undefined });
  let arquivosBytes = 0, secaoUrlsBytes = 0, compactados = 0, comAliases = 0;
  for (const [caminho, arquivo] of arquivos) {
    const zlib = arquivo[0] !== 0x5b; // JSON compacto produzido pelo gerador inicia com '['.
    const json = zlib ? expandirZlib(arquivo, dados.limiteLeituraBytes) : arquivo;
    if (zlib) assert.deepEqual(Buffer.from(json), inflateSync(arquivo, { maxOutputLength: dados.limiteBuildBytes }));
    const pares = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
    for (const [codigo] of pares) {
      assert.equal(arquivoDoCodigoBanco(codigo, banco), caminho);
      assert.ok(esperados.has(codigo));
      assert.equal(lerDestinoShard(pares, codigo, dados, banco), esperados.get(codigo));
      esperados.delete(codigo);
    }
    const secao = Buffer.from(JSON.stringify(pares.map(([, url]) => url)));
    secaoUrlsBytes += zlib ? deflateSync(secao, { level: 6 }).length : secao.length;
    arquivosBytes += arquivo.length;
    if (zlib) compactados++;
    if (pares.some(([, url]) => /^[0-3]/.test(url))) comAliases++;
  }
  assert.equal(esperados.size, 0);
  const originais = urls.reduce((n, url) => n + Buffer.byteLength(url), 0);
  const tabelaBytes = comAliases ? tabela : 0;
  const reducaoPercentual = 100 * (1 - (secaoUrlsBytes + tabelaBytes) / originais);
  return { quantidade, originais, arquivosBytes, compactados, comAliases, secaoUrlsBytes, tabelaBytes, reducaoPercentual };
}

for (const [nome, carregar] of [['encurtador', encurtador], ['hackerNews', hackerNews]]) {
  const unicas = new Set();
  for (const entrada of await carregar()) {
    try { unicas.add(canonizarDestino(entrada)); }
    catch (erro) { if (!(erro instanceof TypeError)) throw erro; }
  }
  const urls = [...unicas];
  assert.ok(urls.length > 0);
  const digest = createHash('sha256').update(JSON.stringify(urls)).digest('hex');
  console.log(JSON.stringify({ nome, urls: urls.length, digest, resultados: [medir(urls, 12), medir(urls, 256)] }));
}
