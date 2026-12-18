// _i.caminus/gestao/cli.ts
import { execFileSync as execFileSync2 } from "node:child_process";
import { readFile as readFile3, writeFile as writeFile2 } from "node:fs/promises";
import { isDeepStrictEqual as isDeepStrictEqual4 } from "node:util";
import { join as join3 } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";

// _i.caminus/config/caminus.json
var caminus_default = {
  basePublica: "/",
  aliasesPublicacao: [],
  prefixosInternos: ["_i."],
  resolvedor: {
    prazoMs: 15e3,
    marcador404: '<meta name="to-jcem-entry" content="resolver-404-v1">'
  },
  dados: {
    identificador: "to.jcem",
    versaoLiteral: 1,
    versaoCanonizacao: 1,
    manualA1: false,
    limiteBuildBytes: 16384,
    limiteLeituraBytes: 32768,
    aliases: {
      versao: 2,
      limiteDestinosBytes: 32768,
      prefixos: { "0": "https://", "1": "http://", "2": "https://www.", "3": "http://www." },
      segmentos: {
        a: "github.com/",
        b: "youtube.com/watch?v=",
        c: "youtu.be/",
        d: "wikipedia.org/wiki/",
        e: ".com/",
        f: ".org/",
        g: ".net/",
        h: "/articles/",
        i: "/blog/",
        j: "/posts/",
        k: "?utm_source=",
        l: "&utm_medium="
      }
    }
  },
  manual: {
    arquivo: "data.json",
    maxSegmentos: 4,
    maxCaracteresPorSegmento: 32,
    normalizacao: "ascii-minusculas",
    iniciais: "abcdefghijklmnopqrstuvwxyz0123456789",
    adicionais: "_-",
    segmentosReservados: [
      "con",
      "prn",
      "aux",
      "nul",
      "com1",
      "com2",
      "com3",
      "com4",
      "com5",
      "com6",
      "com7",
      "com8",
      "com9",
      "lpt1",
      "lpt2",
      "lpt3",
      "lpt4",
      "lpt5",
      "lpt6",
      "lpt7",
      "lpt8",
      "lpt9"
    ]
  },
  banco: {
    prefixo: "~",
    alfabeto: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
    maximo: "18446744073709551615",
    layoutCompativel: "p1",
    shard: {
      raiz: "_i.s",
      layout: "p1l1",
      buckets: 256,
      digitos: "0123456789abcdef",
      extensao: "json"
    }
  }
};

// _i.caminus/produto/src/codigo-posicional.ts
function codificarPosicional(valor2, alfabeto2, maximo2) {
  validarAlfabeto(alfabeto2);
  if (typeof valor2 !== "bigint" || typeof maximo2 !== "bigint") {
    throw new TypeError("Valor e m\xE1ximo devem ser bigint.");
  }
  if (valor2 < 0n) {
    throw new RangeError("Valor deve ser n\xE3o negativo.");
  }
  if (maximo2 < 0n) {
    throw new RangeError("M\xE1ximo deve ser n\xE3o negativo.");
  }
  if (valor2 > maximo2) {
    throw new RangeError("Valor deve estar no intervalo [0, m\xE1ximo].");
  }
  const base = BigInt(alfabeto2.length);
  if (valor2 === 0n) {
    return alfabeto2[0];
  }
  let valorRestante = valor2;
  const digitosCodificados = [];
  while (valorRestante > 0n) {
    const indice = Number(valorRestante % base);
    digitosCodificados.push(alfabeto2[indice]);
    valorRestante = valorRestante / base;
  }
  digitosCodificados.reverse();
  return digitosCodificados.join("");
}
function decodificarPosicional(codigo, alfabeto2, maximo2) {
  const mapaDigitos = validarAlfabeto(alfabeto2);
  if (typeof maximo2 !== "bigint") {
    throw new TypeError("M\xE1ximo deve ser bigint.");
  }
  if (maximo2 < 0n) {
    throw new RangeError("M\xE1ximo deve ser n\xE3o negativo.");
  }
  if (typeof codigo !== "string") {
    throw new TypeError("C\xF3digo deve ser string.");
  }
  if (codigo.length === 0) {
    throw new Error("C\xF3digo n\xE3o pode ser vazio.");
  }
  if (codigo !== alfabeto2[0] && codigo.codePointAt(0) === alfabeto2[0].codePointAt(0)) {
    throw new Error("C\xF3digo n\xE3o pode ter zero inicial em representa\xE7\xE3o com mais de um d\xEDgito.");
  }
  const base = BigInt(alfabeto2.length);
  let resultado = 0n;
  for (const caractere of codigo) {
    const indice = mapaDigitos.get(caractere);
    if (indice === void 0) {
      throw new Error(`D\xEDgito desconhecido: ${caractere}`);
    }
    resultado = resultado * base + BigInt(indice);
    if (resultado > maximo2) {
      throw new RangeError("Valor decodificado excede o m\xE1ximo permitido.");
    }
  }
  return resultado;
}
function validarAlfabeto(alfabeto2) {
  if (!Array.isArray(alfabeto2)) {
    throw new Error("Alfabeto deve ser um array.");
  }
  if (alfabeto2.length < 2) {
    throw new Error("Alfabeto deve ter pelo menos dois d\xEDgitos.");
  }
  const digitos = /* @__PURE__ */ new Map();
  for (const digito of alfabeto2) {
    if (typeof digito !== "string") {
      throw new Error("Cada d\xEDgito do alfabeto deve ser uma string.");
    }
    if (digito.length === 0) {
      throw new Error("Alfabeto n\xE3o pode conter d\xEDgitos vazios.");
    }
    if (Array.from(digito).length > 1) {
      throw new Error("Cada d\xEDgito do alfabeto deve ter exatamente um ponto de c\xF3digo.");
    }
    if (digitos.has(digito)) {
      throw new Error("Alfabeto n\xE3o pode conter d\xEDgitos duplicados.");
    }
    digitos.set(digito, digitos.size);
  }
  return digitos;
}

// _i.caminus/produto/src/shard.ts
function validarPerfil({ raiz, layout, buckets, digitos, extensao }) {
  if (!Number.isSafeInteger(buckets) || buckets < 2) {
    throw new RangeError("A quantidade de buckets deve ser um inteiro seguro de pelo menos dois.");
  }
  if (typeof digitos !== "string" || !/^[A-Za-z0-9]{2,}$/.test(digitos) || new Set(digitos.toLowerCase()).size !== digitos.length) {
    throw new TypeError("Os d\xEDgitos devem ser alfanum\xE9ricos ASCII e distintos inclusive sem caixa.");
  }
  if (typeof raiz !== "string" || !/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(raiz) || typeof layout !== "string" || !/^[A-Za-z0-9_-]+$/.test(layout)) {
    throw new TypeError("Raiz e layout devem ser segmentos ASCII v\xE1lidos.");
  }
  if (typeof extensao !== "string" || !/^[A-Za-z0-9]+$/.test(extensao)) {
    throw new TypeError("A extens\xE3o deve ser alfanum\xE9rica ASCII.");
  }
}
function caminhoShard(valor2, perfil) {
  if (typeof valor2 !== "bigint" || valor2 < 0n) {
    throw new TypeError("O valor deve ser um bigint n\xE3o negativo.");
  }
  validarPerfil(perfil);
  const quantidade = BigInt(perfil.buckets);
  const maximo2 = quantidade - 1n;
  const alfabeto2 = Array.from(perfil.digitos);
  const largura = codificarPosicional(maximo2, alfabeto2, maximo2).length;
  const bucket = codificarPosicional(valor2 % quantidade, alfabeto2, maximo2);
  const segmentos = bucket.padStart(largura, alfabeto2[0]).split("");
  return [perfil.raiz, perfil.layout, ...segmentos].join("/") + "." + perfil.extensao;
}
function validarProjecoesShard(arquivo, perfis, arquivos) {
  const shard = perfis.find((p) => arquivo.startsWith(p.raiz + "/" + p.layout + "/"));
  if (!shard) throw new Error("Shard fora do layout: " + arquivo);
  const prefixo = shard.raiz + "/" + shard.layout + "/";
  const sufixo = "." + shard.extensao;
  const digitos = arquivo.slice(prefixo.length, -sufixo.length).split("/");
  let valor2 = 0n;
  for (const digito of digitos) {
    const indice = shard.digitos.indexOf(digito);
    if (digito.length !== 1 || indice < 0) throw new Error("Shard fora do layout: " + arquivo);
    valor2 = valor2 * BigInt(shard.digitos.length) + BigInt(indice);
    if (valor2 >= BigInt(shard.buckets)) throw new Error("Bucket fora do perfil: " + arquivo);
  }
  if (caminhoShard(valor2, shard) !== arquivo) throw new Error("Shard fora do layout: " + arquivo);
  for (const perfil of perfis) {
    const esperado = caminhoShard(valor2, perfil);
    if (!arquivos.has(esperado)) throw new Error("Proje\xE7\xE3o de shard ausente: " + esperado);
  }
}

// _i.caminus/produto/src/codigo-manual.ts
function normalizarCodigoManual(codigo, perfil) {
  if (perfil.normalizacao !== "ascii-minusculas") {
    throw new TypeError("Normaliza\xE7\xE3o manual desconhecida.");
  }
  if (typeof codigo !== "string" || /[.%\\?#]/.test(codigo)) return null;
  const semBarraFinal = codigo.endsWith("/") ? codigo.slice(0, -1) : codigo;
  const segmentos = semBarraFinal.split("/");
  if (segmentos.length > perfil.maxSegmentos) return null;
  const permitidos = perfil.iniciais + perfil.adicionais;
  const canonicos = [];
  for (const segmento of segmentos) {
    if (!segmento || segmento.length > perfil.maxCaracteresPorSegmento) return null;
    const canonico = segmento.replace(/[A-Z]/g, (letra) => letra.toLowerCase());
    if (!perfil.iniciais.includes(canonico[0]) || perfil.segmentosReservados.includes(canonico)) {
      return null;
    }
    for (const caractere of canonico) {
      if (!permitidos.includes(caractere)) return null;
    }
    canonicos.push(canonico);
  }
  return canonicos.join("/");
}

// _i.caminus/produto/src/rotas.ts
function classificarRota(pathname, perfil) {
  const base = perfil.basePublica.endsWith("/") ? perfil.basePublica : perfil.basePublica + "/";
  const entrada = codigoNaBase(pathname, base, perfil.prefixosInternos);
  if (entrada === null) return null;
  if (entrada.startsWith(perfil.banco.prefixo)) {
    const arquivo = arquivoDoCodigoBanco(entrada, perfil.banco);
    return arquivo === null ? null : { modalidade: "banco", codigo: entrada, arquivo: base + arquivo };
  }
  const codigo = normalizarCodigoManual(entrada, perfil.manual);
  if (codigo === null) return null;
  return { modalidade: "manual", codigo, arquivo: base + codigo + "/" + perfil.manual.arquivo };
}
function caminhoDoResolvedor(caminho, perfil) {
  const shards = "/" + perfil.banco.shard.raiz;
  if (caminho === "/404.html" || caminho === shards || caminho.startsWith(shards + "/")) return true;
  const relativo = { ...perfil, basePublica: "/" };
  if (classificarRota(caminho, relativo)) return true;
  const arquivo = "/" + perfil.manual.arquivo;
  return caminho.endsWith(arquivo) && classificarRota(caminho.slice(0, -arquivo.length), relativo)?.modalidade === "manual";
}
function codigoNaBase(pathname, basePublica, prefixosInternos) {
  const base = basePublica.endsWith("/") ? basePublica : basePublica + "/";
  if (!pathname.startsWith(base)) return null;
  const codigo = pathname.slice(base.length);
  if (!codigo || codigo.startsWith("/") || codigo.includes("//") || /[.%\\?#]/.test(codigo)) return null;
  const primeiro = codigo.split("/", 1)[0].replace(/[A-Z]/g, (letra) => letra.toLowerCase());
  if (prefixosInternos.some((prefixo) => primeiro.startsWith(prefixo.toLowerCase()))) return null;
  return codigo;
}
function arquivoDoCodigoBanco(codigo, perfil) {
  if (!codigo.startsWith(perfil.prefixo) || /[/.%\\?#]/.test(codigo)) return null;
  const maximo2 = BigInt(perfil.maximo);
  const digitos = codigo.slice(perfil.prefixo.length);
  let valor2;
  try {
    valor2 = decodificarPosicional(digitos, Array.from(perfil.alfabeto), maximo2);
  } catch {
    return null;
  }
  return caminhoShard(valor2, perfil.shard);
}
function perfisDePublicacao(banco) {
  const { layoutCompativel, ...ativo } = banco;
  if (layoutCompativel === void 0) return [ativo];
  const layoutAtivo = banco.shard.layout;
  const parValido = layoutAtivo === "p1" && layoutCompativel === "p1l1" || layoutAtivo === "p1l1" && layoutCompativel === "p1";
  if (!parValido) {
    throw new TypeError(`layoutCompativel inv\xE1lido: (${layoutAtivo}, ${layoutCompativel})`);
  }
  return [ativo, { ...ativo, shard: { ...ativo.shard, layout: layoutCompativel } }];
}

// _i.caminus/produto/src/destino.ts
function canonizarDestino(entrada) {
  if (typeof entrada !== "string") {
    throw new TypeError("Entrada deve ser string.");
  }
  const autoridade = /^https?:\/\/([^/?#]+)/i.exec(entrada)?.[1];
  if (!autoridade || autoridade.includes("@") || /[\x00-\x20\x7f\\]|%(?![0-9a-f]{2})/i.test(entrada)) {
    throw new TypeError("Grafia original inv\xE1lida.");
  }
  const url = new URL(entrada);
  if (!url.hostname) {
    throw new TypeError("Destino sem host.");
  }
  return url.href;
}
function validarDestinoCanonico(entrada) {
  const canonizado = canonizarDestino(entrada);
  if (canonizado !== entrada) {
    throw new TypeError("Grafia original inv\xE1lida: entrada n\xE3o est\xE1 na forma can\xF4nica.");
  }
  return canonizado;
}

// _i.caminus/produto/src/montagens.ts
function caminhosNaPublicacao(endereco, paginaAtual, basePublica, aliases) {
  if (!basePublica.startsWith("/") || /[?#\\]/.test(basePublica) || basePublica.startsWith("//")) {
    throw new TypeError("Base da publica\xE7\xE3o inv\xE1lida.");
  }
  const principal = new URL(basePublica, paginaAtual.origin);
  if (principal.origin !== paginaAtual.origin || principal.pathname !== basePublica) {
    throw new TypeError("A base deve preservar a origem e o caminho configurados.");
  }
  const montagens = [principal, ...aliases.map((alias) => new URL(alias))];
  const hostDestino = endereco.hostname.replace(/\.$/, "");
  const caminhos = /* @__PURE__ */ new Set();
  for (const montagem of montagens) {
    if (!/^https?:$/.test(montagem.protocol) || montagem.username || montagem.password || montagem.href !== montagem.origin + montagem.pathname) {
      throw new TypeError("Montagem da publica\xE7\xE3o inv\xE1lida.");
    }
    const hostMontagem = montagem.hostname.replace(/\.$/, "");
    if (!/^https?:$/.test(endereco.protocol) || hostDestino !== hostMontagem || endereco.port !== montagem.port) continue;
    const base = montagem.pathname.endsWith("/") ? montagem.pathname : montagem.pathname + "/";
    if (endereco.pathname === base.slice(0, -1)) caminhos.add("/");
    if (endereco.pathname.startsWith(base)) caminhos.add("/" + endereco.pathname.slice(base.length));
  }
  return [...caminhos];
}

// _i.caminus/produto/src/lacos.ts
function validarDestinoSemLaco(destino, paginaAtual, perfil, aliases) {
  const canonico = validarDestinoCanonico(destino);
  const atual = new URL(paginaAtual);
  const caminhos = caminhosNaPublicacao(new URL(canonico), atual, perfil.basePublica, aliases);
  if (caminhos.length) {
    const origem = caminhosNaPublicacao(atual, atual, perfil.basePublica, aliases);
    if (caminhos.some((caminho) => origem.includes(caminho) || caminhoDoResolvedor(caminho, perfil))) {
      throw new TypeError("O destino retorna \xE0 p\xE1gina atual, ao resolvedor ou aos dados da publica\xE7\xE3o.");
    }
  }
  return canonico;
}

// _i.caminus/nucleo/acervo.ts
function reunir(x) {
  const endereco = x.base ?? x.aliases[0];
  const base = endereco === void 0 ? void 0 : new URL(endereco);
  if (base && !base.pathname.endsWith("/")) base.pathname += "/";
  const perfilLocal = { ...caminus_default, basePublica: base?.pathname ?? "/" };
  const ocupadosSet = new Set(x.ocupados.map((s) => s.toLowerCase()));
  const banco = [];
  const manuais = [];
  const codigosUsados = /* @__PURE__ */ new Set();
  const destinosUsados = /* @__PURE__ */ new Set();
  function incluir(codigo, destino, origem) {
    const rota = classificarRota(perfilLocal.basePublica + codigo, perfilLocal);
    if (!rota || rota.codigo !== codigo || origem !== "institucional" && rota.modalidade !== origem) {
      throw new Error("C\xF3digo inv\xE1lido para a origem do cadastro.");
    }
    const primeiroSegmento = codigo.split("/", 1)[0].toLowerCase();
    if (origem !== "manual" && ocupadosSet.has(primeiroSegmento)) {
      throw new Error("C\xF3digo em conflito com uma reserva f\xEDsica da raiz.");
    }
    if (codigosUsados.has(codigo)) throw new Error("C\xF3digo repetido no acervo.");
    if (destinosUsados.has(destino)) throw new Error("Destino repetido no acervo.");
    try {
      if (base) validarDestinoSemLaco(destino, new URL(codigo, base).href, perfilLocal, x.aliases);
      else validarDestinoCanonico(destino);
    } catch {
      throw new TypeError("Destino inv\xE1lido ou la\xE7o na publica\xE7\xE3o.");
    }
    codigosUsados.add(codigo);
    destinosUsados.add(destino);
    const grupo = rota.modalidade === "manual" ? manuais : banco;
    grupo.push([codigo, destino]);
  }
  for (const [codigo, destino] of x.manuais) incluir(codigo, destino, "manual");
  for (const r of x.registros) incluir(r.codigo, r.destino, "banco");
  for (const v of x.vinculos) incluir(v.codigo, v.destino, "institucional");
  return { banco, manuais };
}

// _i.caminus/produto/src/dados-literais.ts
function lerRegistros(dado, perfil, versaoEsperada) {
  if (!Array.isArray(dado) || dado.length !== 4) throw new TypeError("Envelope de dados inv\xE1lido.");
  const [identificador2, versao, canonizacao, registros] = dado;
  if (identificador2 !== perfil.identificador || versao !== versaoEsperada || canonizacao !== perfil.versaoCanonizacao) throw new TypeError("Perfil n\xE3o confere.");
  if (!Array.isArray(registros) || !registros.length) throw new TypeError("Esperados registros n\xE3o vazios.");
  return registros;
}
function lerRegistrosLiterais(dado, perfil) {
  return lerRegistros(dado, perfil, perfil.versaoLiteral);
}
function lerParTexto(registro) {
  if (!Array.isArray(registro) || registro.length !== 2 || typeof registro[0] !== "string" || typeof registro[1] !== "string") {
    throw new TypeError("Esperado um par de c\xF3digo e destino.");
  }
  return [registro[0], registro[1]];
}
function lerParLiteral(registro) {
  const [codigo, valor2] = lerParTexto(registro);
  return [codigo, validarDestinoCanonico(valor2)];
}

// _i.caminus/produto/src/codificar-aliases.ts
function ordenarExpansoes(tabela, prefixos) {
  if (!tabela || typeof tabela !== "object" || Array.isArray(tabela)) {
    throw new TypeError("Esperada uma tabela de aliases.");
  }
  const entradas = Object.entries(tabela);
  if (prefixos && !entradas.length) throw new TypeError("Esperado ao menos um prefixo.");
  const expansoes = /* @__PURE__ */ new Set();
  for (const [id3, trecho] of entradas) {
    if (id3.length !== 1 || id3 < " " || id3 > "~" || id3 === "!") {
      throw new TypeError("Identificador de alias inv\xE1lido.");
    }
    if (typeof trecho !== "string" || !trecho.length || expansoes.has(trecho)) {
      throw new TypeError("Expans\xE3o de alias vazia, repetida ou inv\xE1lida.");
    }
    expansoes.add(trecho);
  }
  return entradas.sort((a, b) => b[1].length - a[1].length);
}
function criarCodificadorAliases(prefixos, segmentos) {
  const inicio = ordenarExpansoes(prefixos, true);
  const corpo = ordenarExpansoes(segmentos, false);
  return (url) => {
    const prefixo = inicio.find(([, trecho]) => url.startsWith(trecho));
    if (!prefixo) throw new TypeError("Prefixo ausente na tabela de aliases.");
    let resultado = prefixo[0];
    for (let pos = prefixo[1].length; pos < url.length; ) {
      const segmento = corpo.find(([, trecho]) => url.startsWith(trecho, pos));
      if (segmento) {
        resultado += "!" + segmento[0];
        pos += segmento[1].length;
      } else {
        resultado += url[pos] === "!" ? "!!" : url[pos];
        pos++;
      }
    }
    return resultado;
  };
}

// _i.caminus/produto/src/aliases.ts
function criarCodecAliases(prefixos, segmentos) {
  const codificar = criarCodificadorAliases(prefixos, segmentos);
  const mapaPrefixos = new Map(Object.entries(prefixos));
  const mapaSegmentos = new Map(Object.entries(segmentos));
  function decodificarComTamanho(valor2, limiteBytes) {
    if (!Number.isSafeInteger(limiteBytes) || limiteBytes < 0) {
      throw new RangeError("Or\xE7amento de bytes inv\xE1lido.");
    }
    if (typeof valor2 !== "string" || !valor2.length) {
      throw new TypeError("Valor para decodifica\xE7\xE3o inv\xE1lido.");
    }
    let resultado = "";
    let bytes = 0;
    let substitutoAlto = false;
    function anexar(trecho) {
      for (let i = 0; i < trecho.length; i++) {
        const unidade = trecho.charCodeAt(i);
        if (unidade <= 127 || substitutoAlto && unidade >= 56320 && unidade <= 57343) bytes++;
        else if (unidade <= 2047) bytes += 2;
        else bytes += 3;
        if (bytes > limiteBytes) throw new RangeError("Estouro de or\xE7amento de bytes.");
        substitutoAlto = unidade >= 55296 && unidade <= 56319;
      }
      resultado += trecho;
    }
    const prefixo = mapaPrefixos.get(valor2[0]);
    if (prefixo === void 0) throw new TypeError("Seletor de prefixo desconhecido.");
    anexar(prefixo);
    for (let pos = 1; pos < valor2.length; ) {
      if (valor2[pos] === "!") {
        const id3 = valor2[pos + 1];
        if (id3 === void 0) throw new TypeError("Escape final inv\xE1lido.");
        const expansao = id3 === "!" ? "!" : mapaSegmentos.get(id3);
        if (expansao === void 0) throw new TypeError("Alias de segmento desconhecido.");
        anexar(expansao);
        pos += 2;
      } else {
        const literal = String.fromCodePoint(valor2.codePointAt(pos));
        anexar(literal);
        pos += literal.length;
      }
    }
    if (codificar(resultado) !== valor2) throw new TypeError("Representa\xE7\xE3o n\xE3o can\xF4nica.");
    return { destino: resultado, bytes };
  }
  function decodificar(valor2, limiteBytes) {
    return decodificarComTamanho(valor2, limiteBytes).destino;
  }
  return { codificar, decodificar, decodificarComTamanho };
}

// _i.caminus/config/aliases-manual-a1.json
var aliases_manual_a1_default = {
  prefixos: {
    "0": "https://",
    "1": "http://",
    "2": "https://www.",
    "3": "http://www."
  },
  segmentos: {
    a: "github.com/",
    b: "youtube.com/watch?v=",
    c: "youtu.be/",
    d: "wikipedia.org/wiki/",
    e: ".com/",
    f: ".org/",
    g: ".net/",
    h: "/articles/",
    i: "/blog/",
    j: "/posts/",
    k: "?utm_source=",
    l: "&utm_medium="
  }
};

// _i.caminus/produto/src/dados-manual.ts
var codecManualA1 = criarCodecAliases(aliases_manual_a1_default.prefixos, aliases_manual_a1_default.segmentos);
function lerDestinoManual(dado, codigoEsperado, perfil) {
  if (Array.isArray(dado) && dado.length === 1) {
    const valor2 = dado[0];
    if (typeof valor2 === "string" && valor2.startsWith("a1:")) {
      if (perfil.manualA1 !== true || perfil.versaoCanonizacao !== 1) {
        throw new TypeError("Ramo manual a1 desativado ou vers\xE3o incorreta.");
      }
      const limite = perfil.aliases?.limiteDestinosBytes;
      if (limite === void 0) {
        throw new TypeError("Limite de bytes n\xE3o especificado.");
      }
      return validarDestinoCanonico(codecManualA1.decodificar(valor2.slice(3), limite));
    }
    return validarDestinoCanonico(valor2);
  }
  const tuplas = lerRegistrosLiterais(dado, perfil);
  if (tuplas.length !== 1) {
    throw new TypeError("Estrutura inv\xE1lida: esperado array com exatamente uma tupla.");
  }
  const [codigo, destino] = lerParLiteral(tuplas[0]);
  if (codigo !== codigoEsperado) {
    throw new TypeError("C\xF3digo n\xE3o confere.");
  }
  return destino;
}
function serializarDestinoManual(destino, perfil, usarAliases = false) {
  const destinoValidado = validarDestinoCanonico(destino);
  if (!Number.isSafeInteger(perfil.limiteBuildBytes) || perfil.limiteBuildBytes <= 0) {
    throw new RangeError("Limite de build inv\xE1lido.");
  }
  const utf8 = new TextEncoder();
  let saida = JSON.stringify([destinoValidado]);
  let bytesSaida = utf8.encode(saida).length;
  const limiteExpandido = perfil.aliases?.limiteDestinosBytes;
  if (usarAliases && perfil.manualA1 === true && perfil.versaoCanonizacao === 1 && limiteExpandido !== void 0 && Number.isSafeInteger(limiteExpandido) && utf8.encode(destinoValidado).length <= limiteExpandido) {
    const candidato = JSON.stringify(["a1:" + codecManualA1.codificar(destinoValidado)]);
    const bytesCandidato = utf8.encode(candidato).length;
    if (bytesCandidato < bytesSaida) {
      saida = candidato;
      bytesSaida = bytesCandidato;
    }
  }
  if (bytesSaida > perfil.limiteBuildBytes) throw new RangeError("Cadastro excede o limite de build.");
  return saida;
}

// _i.caminus/produto/src/json-publico.ts
function interpretarJsonPublico(bytes, tipoConteudo) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError("Bytes inv\xE1lidos.");
  }
  if (tipoConteudo !== null) {
    const cabecalho = tipoConteudo.replace(/^[ \t]+|[ \t]+$/g, "");
    const essencia = cabecalho.split(";", 1)[0].replace(/[ \t]+$/, "");
    const conhecido = /^(?:application\/json|text\/plain|application\/octet-stream)$/i;
    const sufixoJson = /^[!#$%&'*+.^_\x60|~A-Za-z0-9-]+\/[!#$%&'*+.^_\x60|~A-Za-z0-9-]+\+json$/i;
    if (cabecalho && !conhecido.test(essencia) && !sufixoJson.test(essencia)) {
      throw new TypeError("Tipo de conte\xFAdo incompat\xEDvel com os dados JSON.");
    }
  }
  const texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (!/^[ \t\r\n]*\[/.test(texto)) {
    throw new TypeError("Corpo sem prefixo de array JSON.");
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw new TypeError("JSON truncado ou inv\xE1lido.");
  }
}

// _i.caminus/build/validar-cadastro-manual.ts
function validarTamanhoCadastroManual(tamanho, limite, relativo) {
  if (!Number.isSafeInteger(limite) || limite < 1) throw new RangeError("Limite de build inv\xE1lido.");
  if (tamanho > limite) throw new RangeError("Cadastro excede o limite de bytes: " + relativo);
}
function validarCadastroManual(relativo, bytes, perfil) {
  const sufixo = "/" + perfil.manual.arquivo;
  if (!relativo.endsWith(sufixo)) throw new TypeError("Nome de arquivo inv\xE1lido: " + relativo);
  const codigo = relativo.slice(0, -sufixo.length);
  const rota = classificarRota("/" + codigo, { ...perfil, basePublica: "/" });
  if (rota?.modalidade !== "manual" || rota.arquivo !== "/" + relativo) {
    throw new TypeError("Caminho de cadastro manual inv\xE1lido: " + relativo);
  }
  validarTamanhoCadastroManual(bytes.byteLength, perfil.dados.limiteBuildBytes, relativo);
  const dado = interpretarJsonPublico(bytes, null);
  return [codigo, lerDestinoManual(dado, codigo, perfil.dados)];
}

// _i.caminus/produto/src/gerar-arquivo-shard.ts
import { deflateSync } from "node:zlib";

// _i.caminus/produto/src/escolher-arquivo-shard.ts
function escolherArquivoShard(jsons, limiteBuildBytes, compactarZlib) {
  if (!Number.isSafeInteger(limiteBuildBytes) || limiteBuildBytes < 0) {
    throw new RangeError("O or\xE7amento deve ser um inteiro seguro n\xE3o negativo.");
  }
  const encoder = new TextEncoder();
  const diretos = [jsons.literal, jsons.comAliases].map((json) => encoder.encode(json)).filter((bytes) => bytes.length <= limiteBuildBytes);
  if (diretos.length === 0) throw new RangeError("Nenhum JSON eleg\xEDvel ap\xF3s aplicar o limite.");
  const candidatos = [...diretos, ...diretos.map((bytes) => compactarZlib(bytes))];
  return candidatos.reduce((menor, atual) => atual.length < menor.length ? atual : menor);
}

// _i.caminus/produto/src/dados-aliases.ts
function criarLeitorParAliases(perfil) {
  let saldo = perfil.limiteDestinosBytes;
  if (!Number.isSafeInteger(saldo) || saldo < 0) throw new RangeError("Or\xE7amento de destinos inv\xE1lido.");
  const codec = criarCodecAliases(perfil.prefixos, perfil.segmentos);
  return (registro) => {
    const [codigo, valor2] = lerParTexto(registro);
    const { destino, bytes } = codec.decodificarComTamanho(valor2, saldo);
    const canonico = validarDestinoCanonico(destino);
    saldo -= bytes;
    return [codigo, canonico];
  };
}

// _i.caminus/produto/src/dados-shard.ts
function lerDestinoShard(dado, codigoEsperado, perfil, banco) {
  if (banco.shard.layout === "p1l1") {
    return lerDestinoShardP1L1(dado, codigoEsperado, perfil, banco);
  }
  const aliases = perfil.aliases;
  if (aliases && Array.isArray(dado) && dado[1] === aliases.versao) {
    if (!Number.isSafeInteger(aliases.versao) || aliases.versao <= 0 || aliases.versao === perfil.versaoLiteral) {
      throw new TypeError("Vers\xE3o de aliases inv\xE1lida.");
    }
    const registros = lerRegistros(dado, perfil, aliases.versao);
    return buscarNosRegistros(registros, codigoEsperado, banco, criarLeitorParAliases(aliases));
  }
  return lerDestinoShardLiteral(dado, codigoEsperado, perfil, banco);
}
function lerDestinoShardP1L1(dado, codigoEsperado, perfil, banco, somenteLiteral = false) {
  if (!Array.isArray(dado) || dado.length === 0) {
    throw new TypeError("Shard p1l1 exige lista n\xE3o vazia de pares, sem envelope.");
  }
  if (perfil.versaoCanonizacao !== 1) {
    throw new TypeError("Shard p1l1 exige vers\xE3o de canoniza\xE7\xE3o 1.");
  }
  const aliases = perfil.aliases;
  if (!aliases || !Number.isSafeInteger(aliases.limiteDestinosBytes) || aliases.limiteDestinosBytes < 0) {
    throw new TypeError("Shard p1l1 exige aliases com limiteDestinosBytes inteiro seguro n\xE3o negativo.");
  }
  const [, primeiro] = lerParTexto(dado[0]);
  if (!somenteLiteral && !primeiro.startsWith("http://") && !primeiro.startsWith("https://")) {
    const leitor = criarLeitorParAliases({
      ...aliases_manual_a1_default,
      versao: 2,
      limiteDestinosBytes: aliases.limiteDestinosBytes
    });
    return buscarNosRegistros(dado, codigoEsperado, banco, leitor);
  }
  const utf8 = new TextEncoder();
  let saldo = aliases.limiteDestinosBytes;
  return buscarNosRegistros(dado, codigoEsperado, banco, (registro) => {
    const par = lerParLiteral(registro);
    saldo -= utf8.encode(par[1]).byteLength;
    if (saldo < 0) throw new RangeError("Estouro de or\xE7amento de bytes.");
    return par;
  });
}
function lerDestinoShardLiteral(dado, codigoEsperado, perfil, banco) {
  if (banco.shard.layout === "p1l1") return lerDestinoShardP1L1(dado, codigoEsperado, perfil, banco, true);
  return buscarNosRegistros(lerRegistrosLiterais(dado, perfil), codigoEsperado, banco, lerParLiteral);
}
function buscarNosRegistros(registros, codigoEsperado, banco, lerPar) {
  const arquivo = arquivoDoCodigoBanco(codigoEsperado, banco);
  if (arquivo === null) throw new TypeError("C\xF3digo de banco inv\xE1lido.");
  const destinos = /* @__PURE__ */ new Set();
  let anterior = "";
  let encontrado = null;
  for (const registro of registros) {
    const [codigo, destino] = lerPar(registro);
    if (arquivoDoCodigoBanco(codigo, banco) !== arquivo) throw new TypeError("C\xF3digo incompat\xEDvel com o shard.");
    if (codigo <= anterior) throw new TypeError("C\xF3digos fora da ordem ASCII estrita.");
    if (destinos.has(destino)) throw new TypeError("Destino repetido no shard.");
    anterior = codigo;
    destinos.add(destino);
    if (codigo === codigoEsperado) encontrado = destino;
  }
  return encontrado;
}

// _i.caminus/produto/src/serializar-shard.ts
function serializarShard(registros, perfil, banco) {
  if (!Array.isArray(registros) || registros.length === 0) throw new TypeError("Shard vazio ou inv\xE1lido.");
  const pares = Array.from(registros, lerParTexto);
  pares.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const primeiroCodigo = pares[0][0];
  const lista = banco.shard.layout === "p1l1";
  const literal = lista ? pares : [perfil.identificador, perfil.versaoLiteral, perfil.versaoCanonizacao, pares];
  lerDestinoShardLiteral(literal, primeiroCodigo, perfil, banco);
  const { prefixos, segmentos } = lista ? aliases_manual_a1_default : perfil.aliases;
  const codificar = criarCodificadorAliases(prefixos, segmentos);
  const codificados = pares.map(([codigo, destino]) => [codigo, codificar(destino)]);
  const comAliases = lista ? codificados : [perfil.identificador, perfil.aliases.versao, perfil.versaoCanonizacao, codificados];
  lerDestinoShard(comAliases, primeiroCodigo, perfil, banco);
  return { literal: JSON.stringify(literal), comAliases: JSON.stringify(comAliases) };
}

// _i.caminus/produto/src/gerar-arquivo-shard.ts
function gerarArquivoShard(registros, perfil, banco) {
  const candidatos = serializarShard(registros, perfil, banco);
  return escolherArquivoShard(candidatos, perfil.limiteBuildBytes, (bytes) => deflateSync(bytes, { level: 6 }));
}

// _i.caminus/produto/src/distribuir-shards.ts
function distribuirShardsParaPerfil(registros, dados, banco) {
  if (!Array.isArray(registros)) throw new TypeError("Esperada uma lista de registros do banco.");
  const grupos = /* @__PURE__ */ new Map();
  const destinos = /* @__PURE__ */ new Set();
  for (const registro of registros) {
    const par = lerParLiteral(registro);
    const [codigo, destino] = par;
    const caminho = arquivoDoCodigoBanco(codigo, banco);
    if (caminho === null) throw new TypeError("C\xF3digo de banco inv\xE1lido: " + codigo);
    if (destinos.has(destino)) throw new TypeError("Destino repetido no banco.");
    destinos.add(destino);
    const grupo = grupos.get(caminho);
    if (grupo) grupo.push(par);
    else grupos.set(caminho, [par]);
  }
  const arquivos = /* @__PURE__ */ new Map();
  for (const [caminho, pares] of [...grupos].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    arquivos.set(caminho, gerarArquivoShard(pares, dados, banco));
  }
  return arquivos;
}
function distribuirShards(registros, dados, banco) {
  const perfis = perfisDePublicacao(banco);
  const arquivos = /* @__PURE__ */ new Map();
  for (const perfil of perfis) {
    const parciais = distribuirShardsParaPerfil(registros, dados, perfil);
    for (const [caminho, bytes] of parciais) {
      if (arquivos.has(caminho)) {
        throw new TypeError("Caminho duplicado entre perfis: " + caminho);
      }
      arquivos.set(caminho, bytes);
    }
  }
  return arquivos;
}

// _i.caminus/gestao/operacoes.ts
import { createHash } from "node:crypto";

// _i.caminus/nucleo/alocacao.ts
function alocar(proximo, ocupados) {
  if (typeof proximo !== "string") {
    throw new TypeError("proximo deve ser string.");
  }
  const regexDecimal = /^(0|[1-9][0-9]*)$/;
  if (!regexDecimal.test(proximo)) {
    throw new TypeError("proximo deve ser string decimal can\xF4nica n\xE3o negativa (sem zeros \xE0 esquerda).");
  }
  const valorInicial = BigInt(proximo);
  const { prefixo, alfabeto: alfabeto2, maximo: maximo2 } = caminus_default.banco;
  const limite = BigInt(maximo2);
  if (typeof alfabeto2 !== "string" || alfabeto2.length < 2) {
    throw new Error("Alfabeto inv\xE1lido no perfil.");
  }
  if (limite < 0n) {
    throw new Error("M\xE1ximo inv\xE1lido no perfil.");
  }
  const alfabetoArray = Array.from(alfabeto2);
  const ocupadosNormalizados = new Set(ocupados.map((c) => c.toLowerCase()));
  const lacunas = [];
  let candidato = valorInicial;
  while (candidato <= limite) {
    const codigoGerado = prefixo + codificarPosicional(candidato, alfabetoArray, limite);
    const colisao = ocupadosNormalizados.has(codigoGerado.toLowerCase());
    if (colisao) {
      lacunas.push({
        codigo: codigoGerado,
        motivo: "ocupado-na-raiz"
      });
      candidato++;
    } else {
      const proximoValor = String(candidato + 1n);
      return {
        codigo: codigoGerado,
        proximo: proximoValor,
        lacunas
      };
    }
  }
  throw new Error("Espa\xE7o de c\xF3digos esgotado.");
}

// _i.caminus/nucleo/campos.ts
function campos(valor2, nomes, opcionais = false) {
  if (typeof valor2 !== "object" || valor2 === null || Array.isArray(valor2)) return false;
  const prototipo = Object.getPrototypeOf(valor2);
  if (prototipo !== null && prototipo !== Object.prototype) return false;
  const chaves = Reflect.ownKeys(valor2);
  if (!opcionais && chaves.length !== nomes.length) return false;
  return chaves.every((chave2) => {
    if (typeof chave2 !== "string" || !nomes.includes(chave2)) return false;
    const campo = Object.getOwnPropertyDescriptor(valor2, chave2);
    return campo?.enumerable === true && Object.hasOwn(campo, "value");
  });
}
function identificador(valor2) {
  return typeof valor2 === "string" && valor2.length > 0 && valor2.trim() === valor2;
}

// _i.caminus/nucleo/lote.ts
function loteValido(obj) {
  if (!campos(obj, ["versao", "operacao", "revisao", "modo", "itens"])) {
    return false;
  }
  if (obj.versao !== 1 || !identificador(obj.operacao) || !identificador(obj.revisao)) {
    return false;
  }
  if (obj.modo !== "incremental" && obj.modo !== "inventario") {
    return false;
  }
  if (!Array.isArray(obj.itens)) {
    return false;
  }
  const tuplas = /* @__PURE__ */ new Set();
  for (const item of obj.itens) {
    if (!validarItem(item, tuplas)) {
      return false;
    }
  }
  return true;
}
function validarItem(item, tuplas) {
  const obrigatorios = ["tipo", "id", "acao"];
  if (!campos(item, [...obrigatorios, "destino", "caminho"], true) || !obrigatorios.every((chave3) => Object.hasOwn(item, chave3)) || !identificador(item.tipo) || !identificador(item.id)) {
    return false;
  }
  if (item.acao !== "remover" && item.acao !== "sincronizar") {
    return false;
  }
  const chave2 = JSON.stringify([item.tipo, item.id]);
  if (tuplas.has(chave2)) {
    return false;
  }
  if (item.acao === "remover") {
    if (Object.hasOwn(item, "destino") || Object.hasOwn(item, "caminho")) return false;
  } else {
    if (!Object.hasOwn(item, "destino") || !identificador(item.destino)) return false;
    if (Object.hasOwn(item, "caminho") && !identificador(item.caminho)) return false;
  }
  tuplas.add(chave2);
  return true;
}

// _i.caminus/nucleo/entrada.ts
function lerLote(bytes) {
  let texto;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  let obj;
  try {
    obj = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!loteValido(obj)) return null;
  let chaves = Object.keys(obj).length;
  const isolado = /[\uD800-\uDFFF]/u;
  if (isolado.test(obj.operacao) || isolado.test(obj.revisao)) return null;
  for (const item of obj.itens) {
    chaves += Object.keys(item).length;
    for (const valor2 of Object.values(item)) {
      if (isolado.test(valor2)) return null;
    }
  }
  return contarChavesNoTexto(texto) === chaves ? obj : null;
}
function contarChavesNoTexto(texto) {
  let versaoEncontrada = false;
  let i = 0;
  let totalChaves = 0;
  const n = texto.length;
  while (i < n) {
    const c = texto[i];
    if (c === '"') {
      i++;
      while (i < n) {
        const d = texto[i];
        if (d === "\\") {
          i += 2;
          continue;
        }
        if (d === '"') {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (c === ":") {
      totalChaves++;
    } else if (c === "1" && !versaoEncontrada) {
      versaoEncontrada = true;
    } else if (!" \r\n	,[]{}".includes(c)) {
      return null;
    }
    i++;
  }
  return versaoEncontrada ? totalChaves : null;
}

// _i.caminus/nucleo/normalizar.ts
function normalizarLote(bytes) {
  try {
    const lote = lerLote(bytes);
    if (lote === null) {
      return null;
    }
    if (!Array.isArray(lote.itens)) {
      return null;
    }
    const itensNormalizados = [];
    const destinosCanonicos = /* @__PURE__ */ new Set();
    const caminhosNormalizados = /* @__PURE__ */ new Set();
    for (const item of lote.itens) {
      if (item.acao === "remover") {
        itensNormalizados.push(item);
        continue;
      }
      if (item.acao !== "sincronizar") {
        return null;
      }
      let destinoCanonico;
      try {
        destinoCanonico = canonizarDestino(item.destino);
      } catch {
        return null;
      }
      if (destinosCanonicos.has(destinoCanonico)) {
        return null;
      }
      destinosCanonicos.add(destinoCanonico);
      let itemNormalizado;
      if (item.caminho !== void 0) {
        const caminhoEntrada = item.caminho.startsWith("/") ? item.caminho : "/" + item.caminho;
        const rota = classificarRota(caminhoEntrada, { ...caminus_default, basePublica: "/" });
        if (rota === null || rota.modalidade !== "manual") {
          return null;
        }
        const caminhoNormalizado = rota.codigo;
        if (caminhosNormalizados.has(caminhoNormalizado)) {
          return null;
        }
        caminhosNormalizados.add(caminhoNormalizado);
        itemNormalizado = {
          ...item,
          destino: destinoCanonico,
          caminho: caminhoNormalizado
        };
      } else {
        itemNormalizado = {
          ...item,
          destino: destinoCanonico
        };
      }
      itensNormalizados.push(itemNormalizado);
    }
    return {
      versao: lote.versao,
      operacao: lote.operacao,
      revisao: lote.revisao,
      modo: lote.modo,
      itens: itensNormalizados
    };
  } catch {
    return null;
  }
}

// _i.caminus/nucleo/identidade.ts
async function identificar(instalacao, lote, historico) {
  const chave2 = JSON.stringify([instalacao, lote.revisao, lote.operacao]);
  const ordenarItem = (item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const obj = item;
    const chaves = ["acao", "caminho", "destino", "id", "tipo"];
    const resultado = {};
    for (const k of chaves) {
      if (Object.hasOwn(obj, k)) {
        resultado[k] = obj[k];
      }
    }
    return resultado;
  };
  const ordenarLote = (obj) => {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
    const o = obj;
    const chaves = ["itens", "modo", "operacao", "revisao", "versao"];
    const resultado = {};
    for (const k of chaves) {
      if (Object.hasOwn(o, k)) {
        if (k === "itens" && Array.isArray(o.itens)) {
          resultado.itens = o.itens.map(ordenarItem);
        } else {
          resultado[k] = o[k];
        }
      }
    }
    return resultado;
  };
  const loteCan\u00F4nico = ordenarLote(lote);
  const jsonCompacto = JSON.stringify(loteCan\u00F4nico);
  const encoder = new TextEncoder();
  const buffer = encoder.encode(jsonCompacto);
  const hashExistente = historico.get(chave2);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  const hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  let situacao;
  if (hashExistente === void 0) {
    situacao = "novo";
  } else if (hashExistente === hash) {
    situacao = "repetido";
  } else {
    situacao = "conflito";
  }
  return { chave: chave2, hash, situacao };
}

// _i.caminus/nucleo/autoridade.ts
var acoes = ["criar", "alterar", "remover"];
function contextoAtivo(contexto) {
  if (!campos(contexto, ["instalacao", "ativa", "permissoes"]) || !identificador(contexto.instalacao) || contexto.ativa !== true) return false;
  const perms = contexto.permissoes;
  return campos(perms, acoes, true) && Object.values(perms).every((v) => typeof v === "boolean");
}
function autorizar(contexto, acao2, entidade, titular) {
  if (!contextoAtivo(contexto)) return false;
  const perms = contexto.permissoes;
  if (acao2 !== "criar" && acao2 !== "alterar" && acao2 !== "remover") {
    return false;
  }
  if (Object.hasOwn(perms, acao2) && perms[acao2] !== true) return false;
  if (!campos(entidade, ["tipo", "id"]) || !identificador(entidade.tipo) || !identificador(entidade.id)) return false;
  if (acao2 === "criar") {
    if (titular !== null) {
      return false;
    }
  } else {
    if (!campos(titular, ["canal", "instalacao", "tipo", "id"]) || titular.canal !== "institucional" || titular.instalacao !== contexto.instalacao || titular.tipo !== entidade.tipo || titular.id !== entidade.id) {
      return false;
    }
  }
  return true;
}

// _i.caminus/nucleo/plano.ts
var exigencias = {
  criar: ["criar"],
  manter: [],
  alterar: ["alterar"],
  remover: ["remover"],
  trocar: ["remover", "criar"],
  "trocar-e-alterar": ["alterar", "remover", "criar"]
};
function planejarAutorizado(contexto, lote, vinculos) {
  if (!contextoAtivo(contexto)) throw new Error("Delega\xE7\xE3o institucional indispon\xEDvel.");
  const { decisoes, anteriores } = avaliar(contexto.instalacao, lote, vinculos);
  for (const [i, decisao] of decisoes.entries()) {
    const { tipo, id: id3 } = lote.itens[i];
    const anterior = anteriores[i];
    const titular = anterior && {
      canal: "institucional",
      instalacao: anterior.instalacao,
      tipo: anterior.tipo,
      id: anterior.id
    };
    for (const acao2 of exigencias[decisao]) {
      if (!autorizar(contexto, acao2, { tipo, id: id3 }, acao2 === "criar" ? null : titular)) {
        throw new Error("Opera\xE7\xE3o institucional n\xE3o autorizada.");
      }
    }
  }
  return decisoes;
}
function avaliar(instalacao, lote, vinculos) {
  const indice = /* @__PURE__ */ new Map();
  for (const v of vinculos) {
    const chave2 = JSON.stringify([v.instalacao, v.tipo, v.id]);
    if (indice.has(chave2)) {
      throw new Error("V\xEDnculo institucional duplicado.");
    }
    indice.set(chave2, v);
  }
  const decisoes = [];
  const anteriores = [];
  for (const item of lote.itens) {
    const chave2 = JSON.stringify([instalacao, item.tipo, item.id]);
    const vinculo = indice.get(chave2);
    anteriores.push(vinculo);
    if (item.acao === "remover") {
      if (!vinculo) {
        throw new Error("Remo\xE7\xE3o sem v\xEDnculo institucional.");
      }
      decisoes.push("remover");
      continue;
    }
    if (!vinculo) {
      decisoes.push("criar");
      continue;
    }
    const caminho = item.caminho;
    const destino = item.destino;
    const destinoDiferente = destino !== vinculo.destino;
    const trocaNecessaria = caminho !== void 0 && caminho !== vinculo.codigo;
    if (trocaNecessaria && destinoDiferente) {
      decisoes.push("trocar-e-alterar");
    } else if (trocaNecessaria) {
      decisoes.push("trocar");
    } else if (destinoDiferente) {
      decisoes.push("alterar");
    } else {
      decisoes.push("manter");
    }
  }
  return { decisoes, anteriores };
}

// _i.caminus/nucleo/candidato.ts
function projetar(contexto, lote, vinculos, proximo, ocupados) {
  const decisoes = planejarAutorizado(contexto, lote, vinculos);
  const vinculosMap = /* @__PURE__ */ new Map();
  for (const { instalacao, tipo, id: id3, codigo, destino } of vinculos) {
    const chave2 = JSON.stringify([instalacao, tipo, id3]);
    vinculosMap.set(chave2, { instalacao, tipo, id: id3, codigo, destino });
  }
  const codigosExistentes = new Set(vinculos.map((v) => v.codigo));
  if (codigosExistentes.size !== vinculos.length) throw new Error("C\xF3digo repetido no estado.");
  const codigos = [];
  const lacunasTotais = [];
  let proximoValor = proximo;
  for (const [i, item] of lote.itens.entries()) {
    const decisao = decisoes[i];
    const chave2 = JSON.stringify([contexto.instalacao, item.tipo, item.id]);
    const vinculoExistente = vinculosMap.get(chave2);
    if (item.acao === "remover") {
      if (decisao !== "remover" || !vinculoExistente) throw new Error("Remo\xE7\xE3o sem v\xEDnculo.");
      codigos.push(vinculoExistente.codigo);
      vinculosMap.delete(chave2);
      continue;
    }
    let codigo;
    if (decisao === "manter" || decisao === "alterar") {
      if (!vinculoExistente) throw new Error("V\xEDnculo ausente.");
      codigo = vinculoExistente.codigo;
    } else {
      if (decisao === "criar" && item.caminho === void 0) {
        const resultado = alocar(proximoValor, ocupados);
        codigo = resultado.codigo;
        proximoValor = resultado.proximo;
        for (const lacuna of resultado.lacunas) lacunasTotais.push(lacuna);
      } else if (item.caminho !== void 0 && (decisao === "criar" || decisao === "trocar" || decisao === "trocar-e-alterar")) {
        codigo = item.caminho;
      } else {
        throw new Error("Decis\xE3o incompat\xEDvel com o caminho.");
      }
      if (codigosExistentes.has(codigo)) throw new Error("C\xF3digo j\xE1 utilizado.");
      codigosExistentes.add(codigo);
    }
    vinculosMap.set(chave2, {
      instalacao: contexto.instalacao,
      tipo: item.tipo,
      id: item.id,
      codigo,
      destino: item.destino
    });
    codigos.push(codigo);
  }
  const vinculosFinais = Array.from(vinculosMap.values());
  const destinos = /* @__PURE__ */ new Set();
  for (const v of vinculosFinais) {
    if (destinos.has(v.destino)) {
      throw new Error("Destino repetido no conjunto final.");
    }
    destinos.add(v.destino);
  }
  return {
    vinculos: vinculosFinais,
    proximo: proximoValor,
    lacunas: lacunasTotais,
    codigos
  };
}

// _i.caminus/nucleo/diario.ts
function \u00E9DecimalCan\u00F4nico(valor2) {
  if (!/^(0|[1-9][0-9]*)$/.test(valor2)) return false;
  return valor2.length <= caminus_default.banco.maximo.length + 1 && BigInt(valor2) <= BigInt(caminus_default.banco.maximo) + 1n;
}
async function reconstituir(eventos, limite) {
  if (!Array.isArray(eventos)) throw new Error("Di\xE1rio institucional inv\xE1lido.");
  if (typeof limite !== "string" || !\u00E9DecimalCan\u00F4nico(limite)) {
    throw new Error("Di\xE1rio institucional inv\xE1lido.");
  }
  const limiteBigInt = BigInt(limite);
  const historico = /* @__PURE__ */ new Map();
  let vinculos = [];
  const emissoes = /* @__PURE__ */ new Set();
  const lacunas = [];
  let proximo = "0";
  const encoder = new TextEncoder();
  for (const evento2 of structuredClone(eventos)) {
    if (!campos(evento2, ["instalacao", "lote", "hash", "inicio", "codigos", "lacunas", "aceitaEm"], false)) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (!identificador(evento2.instalacao)) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (typeof evento2.hash !== "string" || !/^[0-9a-f]{64}$/.test(evento2.hash)) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (typeof evento2.inicio !== "string" || !\u00E9DecimalCan\u00F4nico(evento2.inicio)) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    const inicioBigInt = BigInt(evento2.inicio);
    const proximoBigInt = BigInt(proximo);
    if (inicioBigInt < proximoBigInt || inicioBigInt > limiteBigInt) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (!Array.isArray(evento2.codigos) || !evento2.codigos.every((c) => typeof c === "string")) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (!Array.isArray(evento2.lacunas) || !evento2.lacunas.every((l) => typeof l === "string")) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (typeof evento2.aceitaEm !== "string") {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    const dataAceita = new Date(evento2.aceitaEm);
    if (isNaN(dataAceita.getTime()) || dataAceita.toISOString() !== evento2.aceitaEm) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    const original = evento2.lote;
    if (!loteValido(original)) throw new Error("Di\xE1rio institucional inv\xE1lido.");
    const loteNormalizado = normalizarLote(encoder.encode(JSON.stringify(original)));
    if (!loteNormalizado || loteNormalizado.itens.some((item, i) => {
      const salvo = original.itens[i];
      return item.acao === "sincronizar" && (salvo.acao !== "sincronizar" || item.destino !== salvo.destino || item.caminho !== salvo.caminho);
    })) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    const identifica\u00E7\u00E3o = await identificar(evento2.instalacao, loteNormalizado, historico);
    if (identifica\u00E7\u00E3o.situacao !== "novo" || identifica\u00E7\u00E3o.hash !== evento2.hash) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    historico.set(identifica\u00E7\u00E3o.chave, identifica\u00E7\u00E3o.hash);
    let resultado;
    try {
      resultado = projetar(
        { instalacao: evento2.instalacao, ativa: true, permissoes: {} },
        loteNormalizado,
        vinculos,
        evento2.inicio,
        evento2.lacunas
      );
    } catch {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (BigInt(resultado.proximo) > limiteBigInt) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    if (JSON.stringify(resultado.codigos) !== JSON.stringify(evento2.codigos) || JSON.stringify(resultado.lacunas.map((l) => l.codigo)) !== JSON.stringify(evento2.lacunas)) {
      throw new Error("Di\xE1rio institucional inv\xE1lido.");
    }
    vinculos = resultado.vinculos;
    proximo = resultado.proximo;
    for (const lacuna of resultado.lacunas) {
      lacunas.push(lacuna.codigo);
    }
    const prefixoBanco = caminus_default.banco.prefixo;
    for (const c\u00F3digo of resultado.codigos) {
      if (c\u00F3digo.startsWith(prefixoBanco)) emissoes.add(c\u00F3digo);
    }
  }
  return {
    historico,
    vinculos,
    emissoes: [...emissoes],
    lacunas
  };
}

// _i.caminus/gestao/operacoes.ts
function* permutacoesChaves(pedido) {
  if (!campos(pedido, ["tipo", "seletor", "destino"], true) || !Object.hasOwn(pedido, "tipo")) {
    recusar("Campos inv\xE1lidos no pedido.");
  }
  const { tipo } = pedido;
  if (tipo === "criar" && campos(pedido, ["tipo", "destino"]) && typeof pedido.destino === "string") {
    const { destino: destino2 } = pedido;
    yield { tipo, destino: destino2 };
    yield { destino: destino2, tipo };
    return;
  }
  if (tipo !== "alterar" && tipo !== "remover" || !campos(pedido, tipo === "alterar" ? ["tipo", "seletor", "destino"] : ["tipo", "seletor"])) {
    recusar("Campos inv\xE1lidos no pedido.");
  }
  const { seletor: seletor2 } = pedido;
  if (!(campos(seletor2, ["codigo"]) && "codigo" in seletor2 && typeof seletor2.codigo === "string") && !(campos(seletor2, ["atual"]) && "atual" in seletor2 && typeof seletor2.atual === "string")) {
    recusar("Seletor inv\xE1lido no pedido.");
  }
  if (tipo === "remover") {
    yield { tipo, seletor: seletor2 };
    yield { seletor: seletor2, tipo };
    return;
  }
  const { destino } = pedido;
  if (typeof destino !== "string") recusar("Destino inv\xE1lido no pedido.");
  yield { tipo, seletor: seletor2, destino };
  yield { tipo, destino, seletor: seletor2 };
  yield { seletor: seletor2, tipo, destino };
  yield { seletor: seletor2, destino, tipo };
  yield { destino, tipo, seletor: seletor2 };
  yield { destino, seletor: seletor2, tipo };
}
function hashDePermutacao(pedido) {
  return createHash("sha256").update(JSON.stringify(pedido)).digest("hex");
}
function gerarHashPedido(pedido, anterior) {
  for (const variante of permutacoesChaves(pedido)) {
    const hash = hashDePermutacao(variante);
    if (anterior === void 0 || hash === anterior) return hash;
  }
  return recusar("A Issue j\xE1 teve outro pedido aceito. Abra uma nova Issue.");
}
var maximo = BigInt(caminus_default.banco.maximo);
var alfabeto = Array.from(caminus_default.banco.alfabeto);
var vocabulario = {
  criar: ["criar", "crie", "encurtar", "encurte", "incluir", "inclua"],
  alterar: ["alterar", "altere", "trocar", "troque", "mudar", "mude"],
  remover: ["remover", "remova", "excluir", "exclua", "apagar", "apague"]
};
function recusar(mensagem) {
  throw new Error(mensagem);
}
function chave(texto) {
  return texto.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
}
function intencao(texto) {
  for (const tipo of ["criar", "alterar", "remover"]) {
    if (vocabulario[tipo].includes(chave(texto))) return tipo;
  }
  return recusar("Use uma \xFAnica opera\xE7\xE3o afirmativa: criar, alterar ou remover.");
}
function valor(texto) {
  const delimitado = /^(?:<([^<>\s]+)>|`([^`\s]+)`)[.!?]?$/.exec(texto);
  if (delimitado) return delimitado[1] ?? delimitado[2];
  if (/[<>\s`]/.test(texto) || /[.,;:!?)\]]$/.test(texto)) {
    recusar("Delimite o valor entre < e > e use apenas um valor por campo.");
  }
  return texto;
}
function seletor(rotulo, texto) {
  const entrada = valor(texto);
  if (chave(rotulo) === "destino atual") return { atual: canonizarDestino(entrada) };
  const rota = classificarRota("/" + entrada, caminus_default);
  if (!rota) recusar("C\xF3digo inv\xE1lido. Confira o caminho ou identifique o destino atual.");
  return { codigo: rota.codigo };
}
function campos2(linhas) {
  const dados = /* @__PURE__ */ new Map();
  for (const linha of linhas) {
    const par = /^(operação|operacao|código|codigo|destino atual|novo destino|destino)\s*:\s*(.+)$/iu.exec(linha);
    if (!par) recusar("Cada linha deve conter um campo reconhecido e seu valor.");
    const nome = chave(par[1]).replace(/^novo destino$/, "destino");
    if (dados.has(nome)) recusar("Campo duplicado. Use uma opera\xE7\xE3o por Issue.");
    dados.set(nome, par[2].trim());
  }
  const tipo = intencao(dados.get("operacao") ?? "");
  const novo = dados.get("destino");
  const codigo = dados.get("codigo");
  const atual = dados.get("destino atual");
  if (tipo === "criar" && novo && dados.size === 2) return { tipo, destino: canonizarDestino(valor(novo)) };
  if (tipo !== "criar" && Boolean(codigo) !== Boolean(atual)) {
    const alvo = codigo ? seletor("codigo", codigo) : seletor("destino atual", atual);
    if (tipo === "remover" && !novo) return { tipo, seletor: alvo };
    if (tipo === "alterar" && novo) return { tipo, seletor: alvo, destino: canonizarDestino(valor(novo)) };
  }
  return recusar("Confira os campos da opera\xE7\xE3o: destino para criar, um seletor para remover, seletor e novo destino para alterar.");
}
function interpretarPedido(titulo, corpo) {
  const tituloUtil = titulo.trim().replace(/^\[Caminus\]\s*/i, "");
  const texto = [tituloUtil.toLowerCase() === "caminus" ? "" : tituloUtil, corpo.trim()].filter(Boolean).join("\n");
  const linhas = texto.split(/\r?\n/).map((linha) => linha.trim()).filter(Boolean);
  if (linhas.some((linha) => /^(?:opera[çc][ãa]o|c[oó]digo|destino|novo destino)\s*:/iu.test(linha))) return campos2(linhas);
  if (linhas.length !== 1) return recusar("Escreva uma solicita\xE7\xE3o por Issue no t\xEDtulo ou no corpo.");
  const frase = new RegExp("^(\\p{L}+)\\s+(.+)$", "u").exec(linhas[0]);
  if (!frase) return recusar("Informe a opera\xE7\xE3o e os dados do link.");
  const tipo = intencao(frase[1]);
  if (tipo === "criar") return { tipo, destino: canonizarDestino(valor(frase[2])) };
  const partes = /^(?:(?:o\s+)?destino\s+do\s+|(?:o\s+)?)(c[oó]digo|destino atual)\s+(\S+)(?:\s+para\s+(\S+))?$/iu.exec(frase[2]);
  if (!partes) return recusar("Selecione o registro por c\xF3digo ou com as palavras \u201Cdestino atual\u201D.");
  const alvo = seletor(partes[1], partes[2]);
  if (tipo === "alterar" && partes[3]) return { tipo, seletor: alvo, destino: canonizarDestino(valor(partes[3])) };
  if (tipo === "remover" && !partes[3]) return { tipo, seletor: alvo };
  return recusar("Confira a opera\xE7\xE3o e o novo destino.");
}
function estadoInicial() {
  return { versao: 1, proximo: "0", registros: [], lacunas: [], operacoes: [] };
}
function id(valor2) {
  return typeof valor2 === "string" && /^[1-9]\d*$/.test(valor2);
}
function identidade(e) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(e.repo) || !id(e.issue) || !id(e.titular) || !id(e.ator) || !Number.isSafeInteger(e.numero) || e.numero < 1 || !Number.isFinite(Date.parse(e.revisao))) {
    recusar("O GitHub n\xE3o confirmou a identidade ou a revis\xE3o da solicita\xE7\xE3o.");
  }
}
function validarEstado(estado) {
  if (estado?.versao !== 1 || Object.hasOwn(estado, "eventos")) {
    recusar("Estado incompat\xEDvel com o leitor nativo da vers\xE3o 1.");
  }
  conferirEmissao(estado, { emissoes: [], lacunas: [] });
}
function conferirEmissao(estado, diario) {
  const falha = () => recusar("Estado administrativo inconsistente. Restaure a \xFAltima revis\xE3o \xEDntegra.");
  if (typeof estado.proximo !== "string" || estado.proximo.length > (maximo + 1n).toString().length || !/^(?:0|[1-9]\d*)$/.test(estado.proximo) || !Array.isArray(estado.operacoes) || !Array.isArray(estado.lacunas) || !Array.isArray(estado.registros)) falha();
  const proximo = BigInt(estado.proximo);
  if (proximo > maximo + 1n) falha();
  const consumidos = /* @__PURE__ */ new Set();
  function consumir(codigo) {
    if (!codigo.startsWith(caminus_default.banco.prefixo) || consumidos.has(codigo) || decodificarPosicional(codigo.slice(caminus_default.banco.prefixo.length), alfabeto, maximo) >= proximo) falha();
    consumidos.add(codigo);
  }
  for (const lacuna of estado.lacunas) {
    if (lacuna.motivo !== "ocupado-na-raiz") falha();
    consumir(lacuna.codigo);
  }
  for (const codigo of diario.lacunas) if (!consumidos.has(codigo)) falha();
  for (const codigo of diario.emissoes) consumir(codigo);
  const ativos = /* @__PURE__ */ new Map();
  const issues = /* @__PURE__ */ new Set();
  for (const op of estado.operacoes) {
    identidade(op);
    if (!Number.isFinite(Date.parse(op.aceitaEm)) || !/^[0-9a-f]{64}$/.test(op.pedidoHash) || issues.has(op.issue)) falha();
    issues.add(op.issue);
    const registro = ativos.get(op.codigo);
    if (op.tipo === "remover") {
      if (!registro || op.destino !== null) falha();
      ativos.delete(op.codigo);
      continue;
    }
    if (op.tipo === "criar") {
      consumir(op.codigo);
      if (op.titular !== op.ator) falha();
    } else if (op.tipo !== "alterar" || !registro) falha();
    ativos.set(op.codigo, { codigo: op.codigo, destino: validarDestinoCanonico(op.destino), titular: registro?.titular ?? op.titular });
  }
  if (BigInt(consumidos.size) !== proximo || ativos.size !== estado.registros.length) falha();
  for (const registro of estado.registros) {
    const esperado = ativos.get(registro.codigo);
    if (esperado?.destino !== registro.destino || esperado?.titular !== registro.titular || !ativos.delete(registro.codigo)) falha();
  }
}
async function reconciliarEstado(estado) {
  const copia = structuredClone(estado);
  if (copia.versao === 1) {
    validarEstado(copia);
    return await reconstituir([], copia.proximo);
  }
  if (copia.versao !== 2 || !campos(copia, ["versao", "proximo", "registros", "operacoes", "lacunas", "eventos"]) || !Array.isArray(copia.eventos) || copia.eventos.length === 0) {
    recusar("Estado inv\xE1lido para reconcilia\xE7\xE3o.");
  }
  const diario = await reconstituir(copia.eventos, copia.proximo);
  conferirEmissao(copia, diario);
  reunir({ aliases: [], ocupados: [], manuais: [], registros: copia.registros, vinculos: diario.vinculos });
  return diario;
}
async function aplicarIssue(estado, pedido, c) {
  const [copiaEstado, copiaPedido, copiaContexto] = structuredClone([estado, pedido, c]);
  const diario = await reconciliarEstado(copiaEstado);
  const resultado = processarPedido(copiaEstado, copiaPedido, copiaContexto, diario.vinculos);
  await reconciliarEstado(resultado);
  return resultado;
}
function processarPedido(estado, pedido, c, vinculos) {
  identidade(c);
  if (estado.operacoes.some((op) => op.repo.toLowerCase() !== c.repo.toLowerCase())) recusar("O hist\xF3rico pertence a outro reposit\xF3rio.");
  const antiga = estado.operacoes.find((op) => op.issue === c.issue);
  const hash = gerarHashPedido(pedido, antiga?.pedidoHash);
  if (antiga) {
    if (antiga.numero !== c.numero || antiga.titular !== c.titular) {
      recusar("A Issue j\xE1 teve outro pedido aceito. Abra uma nova Issue.");
    }
    if (estado.operacoes.findLast((op) => op.codigo === antiga.codigo) !== antiga) recusar("Uma opera\xE7\xE3o posterior substituiu este resultado.");
    return estado;
  }
  const ocupados = new Set(c.ocupados.map((nome) => nome.toLowerCase()));
  if (estado.registros.some((r) => ocupados.has(r.codigo.toLowerCase()))) recusar("Um item da raiz coincide com um c\xF3digo ativo.");
  const novo = structuredClone(estado);
  let codigo;
  if (pedido.tipo === "criar") {
    if (c.ator !== c.titular) recusar("A pessoa que abriu a Issue precisa confirmar a inclus\xE3o.");
    const emissao = alocar(novo.proximo, c.ocupados);
    codigo = emissao.codigo;
    novo.proximo = emissao.proximo;
    novo.lacunas = novo.lacunas.concat(emissao.lacunas);
    novo.registros.push({ codigo, destino: pedido.destino, titular: c.titular });
  } else {
    const alvo = pedido.seletor;
    if (c.manuais.some(([k, v]) => "codigo" in alvo ? k === alvo.codigo : v === alvo.atual)) {
      recusar("Cadastro manual. Pe\xE7a a edi\xE7\xE3o do arquivo ao mantenedor.");
    }
    const registro = novo.registros.find((r) => "codigo" in alvo ? r.codigo === alvo.codigo : r.destino === alvo.atual);
    if (!registro) return recusar("C\xF3digo ou destino atual n\xE3o encontrado.");
    codigo = registro.codigo;
    if ((pedido.tipo === "remover" ? c.allowRemovals : c.allowDestinationChanges) !== true) recusar("Opera\xE7\xE3o desabilitada na pol\xEDtica.");
    if (c.ator !== registro.titular && c.mantenedor !== true) recusar("Esta opera\xE7\xE3o exige titularidade ou permiss\xE3o de escrita.");
    const anterior = novo.operacoes.findLast((op) => op.codigo === codigo);
    if (Date.parse(c.revisao) <= Date.parse(anterior.aceitaEm)) recusar("O registro mudou. Confirme o pedido em uma revis\xE3o posterior.");
    if (pedido.tipo === "remover") novo.registros.splice(novo.registros.indexOf(registro), 1);
    else registro.destino = pedido.destino;
  }
  if (!c.base) recusar("A emiss\xE3o exige a base de publica\xE7\xE3o.");
  const { banco } = reunir({
    base: c.base,
    aliases: caminus_default.aliasesPublicacao,
    ocupados: c.ocupados,
    manuais: c.manuais,
    registros: novo.registros,
    vinculos
  });
  distribuirShards(banco, caminus_default.dados, caminus_default.banco);
  novo.operacoes.push({
    tipo: pedido.tipo,
    codigo,
    destino: pedido.tipo === "remover" ? null : pedido.destino,
    repo: c.repo,
    numero: c.numero,
    issue: c.issue,
    titular: c.titular,
    ator: c.ator,
    revisao: c.revisao,
    aceitaEm: (/* @__PURE__ */ new Date()).toISOString(),
    pedidoHash: hash
  });
  return novo;
}

// _i.caminus/gestao/publicacao.ts
async function projetarDados(estado, inventario, base) {
  const copiaEstado = structuredClone(estado);
  const { ocupados, arquivos } = structuredClone({
    ocupados: inventario.ocupados,
    arquivos: new Map(inventario.arquivos)
  });
  const { vinculos } = await reconciliarEstado(copiaEstado);
  const reservas = new Set(ocupados);
  const manuaisNativos = [];
  for (const [caminho, bytes] of arquivos) {
    const par = validarCadastroManual(caminho, bytes, caminus_default);
    manuaisNativos.push(par);
    reservas.add(par[0].split("/", 1)[0]);
  }
  const { banco, manuais } = reunir({
    base,
    aliases: caminus_default.aliasesPublicacao,
    ocupados: [...reservas],
    manuais: manuaisNativos,
    registros: copiaEstado.registros,
    vinculos
  });
  const encoder = new TextEncoder();
  for (let i = manuaisNativos.length; i < manuais.length; i++) {
    const [codigo, destino] = manuais[i];
    const caminho = codigo + "/" + caminus_default.manual.arquivo;
    if (arquivos.has(caminho)) throw new Error("Colis\xE3o com cadastro manual.");
    arquivos.set(caminho, encoder.encode(serializarDestinoManual(destino, caminus_default.dados)));
  }
  const shards = distribuirShards(banco, caminus_default.dados, caminus_default.banco);
  return { arquivos, shards };
}

// _i.caminus/gestao/instalacao.ts
import { execFileSync } from "node:child_process";
import { copyFile, lstat as lstat2, mkdir, readFile, readdir as readdir2, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join as join2, relative, resolve, sep } from "node:path";

// _i.caminus/build/blindagem.ts
import { readdir, lstat } from "node:fs/promises";
import { join } from "node:path";

// _i.caminus/config/estrutura.json
var estrutura_default = {
  raizesInternas: ["_i.caminus", "_i.rcf"],
  fontesProduto: { indice: "produto/src/index.html" },
  diretoriosDeFerramentas: [".git", ".ia.rules", ".codex", ".trunk"],
  arquivosDeFerramentas: [".git", ".gitignore"],
  arquivosDaRaiz: ["AGENTS.md", "INIT-REPO.md", "LICENSE.md", "RCF.md", "README.md", "handoff.md", "package.json", "release-note.txt", "release.json"],
  entradasPages: ["404.html", "index.html"]
};

// _i.caminus/build/blindagem.ts
function validarNamespaces(config = caminus_default, politica = estrutura_default) {
  const reservados = config.prefixosInternos.map((p) => p.toLowerCase());
  const iniciais = config.manual.iniciais.toLowerCase();
  const banco = config.banco.prefixo.toLowerCase();
  if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i.test(config.manual.arquivo) || /^(?:index|default)(?:\.|$)/i.test(config.manual.arquivo)) throw new Error("Nome de arquivo manual incompat\xEDvel.");
  if (!reservados.length || !banco || iniciais.includes(banco[0]) || [banco, config.banco.alfabeto, iniciais, config.manual.adicionais].some((s) => /[.%/\\]/.test(s)) || reservados.some((p) => !/^[a-z0-9_-]*\.$/.test(p) || p.startsWith(banco))) {
    throw new Error("Namespaces internos, manuais e distribu\xEDdos incompat\xEDveis.");
  }
  const raizes = [...politica.raizesInternas, config.banco.shard.raiz];
  for (const raiz of raizes) {
    if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/i.test(raiz) || !reservados.some((p) => raiz.toLowerCase().startsWith(p))) {
      throw new Error("Raiz fora do namespace interno: " + raiz);
    }
  }
  if (new Set(raizes.map((r) => r.toLowerCase())).size !== raizes.length) {
    throw new Error("As ra\xEDzes do projeto e dos shards devem ser distintas.");
  }
  for (const nome of [...politica.arquivosDaRaiz, ...politica.entradasPages]) {
    if (!/^[\w-]+(?:\.[\w-]+)+$/.test(nome)) throw new Error("Entrada de raiz amb\xEDgua: " + nome);
  }
  for (const nome of [...politica.diretoriosDeFerramentas, ...politica.arquivosDeFerramentas]) {
    if (!/^\.[\w-]+(?:\.[\w-]+)*$/.test(nome)) throw new Error("Entrada de ferramenta amb\xEDgua: " + nome);
  }
  for (const caminho of Object.values(politica.fontesProduto)) {
    if (!caminho.split("/").every((parte) => /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i.test(parte))) {
      throw new Error("Fonte do produto fora da \xE1rvore interna: " + caminho);
    }
  }
}
async function validarArvorePublica(raiz, esperados) {
  validarNamespaces();
  if (!(await lstat(raiz)).isDirectory()) throw new Error("Raiz de publica\xE7\xE3o inv\xE1lida.");
  const arquivos = new Set(esperados);
  const layouts = perfisDePublicacao(caminus_default.banco).map((p) => p.shard);
  const pastas = /* @__PURE__ */ new Set();
  const nomes = /* @__PURE__ */ new Map();
  for (const arquivo of arquivos) {
    if (arquivo.startsWith(caminus_default.banco.shard.raiz + "/")) {
      validarProjecoesShard(arquivo, layouts, arquivos);
    } else if (!estrutura_default.entradasPages.includes(arquivo)) {
      const codigo = arquivo.slice(0, arquivo.lastIndexOf("/"));
      const rota = classificarRota("/" + codigo, { ...caminus_default, basePublica: "/" });
      if (rota?.modalidade !== "manual" || rota.arquivo !== "/" + arquivo) {
        throw new Error("Arquivo fora dos namespaces p\xFAblicos: " + arquivo);
      }
    }
    let caminho = "";
    for (const parte of arquivo.split("/")) {
      if (!parte || /[.%\\\s]$|[%\\]|^\./.test(parte) || /^(?:con|aux|prn|nul|(?:com|lpt)[1-9])(?:\.|$)/i.test(parte)) {
        throw new Error("Componente n\xE3o port\xE1vel: " + arquivo);
      }
      if (caminho) pastas.add(caminho);
      caminho = caminho ? caminho + "/" + parte : parte;
      const chave2 = caminho.toLowerCase();
      const anterior = nomes.get(chave2);
      if (anterior && anterior !== caminho) throw new Error("Colis\xE3o de caixa: " + caminho);
      nomes.set(chave2, caminho);
    }
  }
  async function visitar(relativo) {
    for (const entrada of await readdir(join(raiz, relativo), { withFileTypes: true })) {
      const caminho = relativo ? relativo + "/" + entrada.name : entrada.name;
      if (entrada.isDirectory() && pastas.has(caminho)) await visitar(caminho);
      else if (!entrada.isFile() || !arquivos.delete(caminho)) throw new Error("Recurso p\xFAblico imprevisto: " + caminho);
      else if ((await lstat(join(raiz, caminho))).nlink !== 1) throw new Error("Arquivo p\xFAblico com hard link: " + caminho);
    }
  }
  await visitar("");
  if (arquivos.size) throw new Error("Arquivo p\xFAblico ausente: " + [...arquivos][0]);
}

// _i.caminus/gestao/instalacao.ts
var arquivoEstado = "_i.estado/operacoes.json";
async function lerEstado(mutacao) {
  try {
    if (!(await lstat2("_i.estado")).isDirectory() || !(await lstat2(arquivoEstado)).isFile())
      throw Error("Estado administrativo inv\xE1lido.");
    return JSON.parse(await readFile(arquivoEstado, "utf8"));
  } catch (erro) {
    if (!(erro instanceof Error) || !("code" in erro) || erro.code !== "ENOENT") throw erro;
    const checkout = await lstat2(".git").then(() => true, (e) => {
      if (e.code !== "ENOENT") throw e;
      return false;
    });
    if ((mutacao || checkout) && execFileSync("git", ["log", "--all", "-1", "--format=%H", "--", arquivoEstado], { encoding: "utf8" }).trim())
      throw Error("Restaure o hist\xF3rico administrativo antes de emitir c\xF3digos.");
    return estadoInicial();
  }
}
async function carregarEstado(mutacao = false) {
  const estado = await lerEstado(mutacao);
  await reconciliarEstado(estado);
  return estado;
}
function basePages(valor2) {
  const url = new URL(valor2);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || !/^\/(?:[a-zA-Z0-9._-]+\/?)?$/.test(url.pathname)) throw Error("Endere\xE7o de montagem do Pages inv\xE1lido.");
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}
async function inventariar() {
  const ocupados = [];
  const manuais = [];
  const arquivos = /* @__PURE__ */ new Map();
  const destinos = /* @__PURE__ */ new Set();
  async function visitar(pasta) {
    for (const item of await readdir2(pasta, { withFileTypes: true })) {
      const caminho = pasta + "/" + item.name;
      if (item.isSymbolicLink()) throw Error("Link simb\xF3lico na \xE1rvore de cadastros manuais.");
      if (item.isDirectory()) await visitar(caminho);
      else if (item.name === caminus_default.manual.arquivo) {
        if (!item.isFile() || (await lstat2(caminho)).size > caminus_default.dados.limiteBuildBytes) throw Error("Arquivo manual inv\xE1lido.");
        const bytes = await readFile(caminho);
        const par = validarCadastroManual(caminho, bytes, caminus_default);
        if (destinos.has(par[1])) throw Error("Destino manual repetido.");
        destinos.add(par[1]);
        manuais.push(par);
        arquivos.set(caminho, bytes);
      }
    }
  }
  for (const item of await readdir2(".", { withFileTypes: true })) {
    if (item.name.toLowerCase() === caminus_default.banco.shard.raiz.toLowerCase())
      throw Error("O checkout cont\xE9m shards avulsos. Preserve-os e reconcilie o estado antes de instalar a gest\xE3o.");
    if (!item.name.includes(".")) {
      ocupados.push(item.name);
      if (item.isSymbolicLink()) throw Error("Link simb\xF3lico na raiz de c\xF3digos.");
      if (item.isDirectory() && normalizarCodigoManual(item.name, caminus_default.manual)) await visitar(item.name);
    }
  }
  return { ocupados, manuais, arquivos };
}
async function montar(estagio, base) {
  const saida = resolve(estagio);
  const caminho = relative(process.cwd(), saida);
  if (!(isAbsolute(caminho) || caminho.startsWith(".." + sep) || caminho.startsWith("_i.")))
    throw Error("Use est\xE1gio tempor\xE1rio fora do checkout ou sob um nome reservado _i.");
  const montagem = base === void 0 ? void 0 : basePages(base);
  const { arquivos, shards } = await projetarDados(await lerEstado(false), await inventariar(), montagem?.href);
  await mkdir(saida, { recursive: true });
  if (!(await lstat2(saida)).isDirectory()) throw Error("Raiz de publica\xE7\xE3o inv\xE1lida.");
  if ((await readdir2(saida)).length) throw Error("O est\xE1gio deve estar vazio.");
  const pathname = montagem?.pathname ?? "/";
  const html = await readFile("404.html", "utf8");
  if (!html.includes(caminus_default.resolvedor.marcador404)) throw Error("404 incompat\xEDvel.");
  await writeFile(join2(saida, "404.html"), pathname === "/" ? html : html.replace("<head>", '<head><meta name="caminus-base" content="' + pathname + '">'), { flag: "wx" });
  await copyFile("index.html", join2(saida, "index.html"));
  for (const [caminho2, bytes] of [...arquivos, ...shards]) {
    const alvo = join2(saida, caminho2);
    await mkdir(dirname(alvo), { recursive: true });
    await writeFile(alvo, bytes, { flag: "wx" });
  }
  await validarArvorePublica(saida, ["404.html", "index.html", ...arquivos.keys(), ...shards.keys()]);
}

// _i.caminus/gestao/gravar.ts
import { mkdir as mkdir2, lstat as lstat3, open, rename, unlink } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
async function gravarEstado(esperado, novo, revalidar) {
  const copiaEsperado = structuredClone(esperado);
  const copiaNova = structuredClone(novo);
  await reconciliarEstado(copiaEsperado);
  await reconciliarEstado(copiaNova);
  const preserva = (antes, depois) => isDeepStrictEqual(antes, depois.slice(0, antes.length));
  if (!preserva(copiaEsperado.operacoes, copiaNova.operacoes) || !preserva(copiaEsperado.lacunas, copiaNova.lacunas) || copiaEsperado.versao === 2 && (copiaNova.versao !== 2 || !preserva(copiaEsperado.eventos, copiaNova.eventos))) {
    throw Error("O hist\xF3rico administrativo n\xE3o pode ser substitu\xEDdo.");
  }
  const texto = JSON.stringify(copiaNova, null, 2) + "\n";
  if (!isDeepStrictEqual(JSON.parse(texto), copiaNova)) throw Error("Estado sem representa\xE7\xE3o JSON exata.");
  await mkdir2("_i.estado", { recursive: true });
  if (!(await lstat3("_i.estado")).isDirectory()) {
    throw Error("O caminho _i.estado n\xE3o \xE9 um diret\xF3rio.");
  }
  const caminhoTrava = arquivoEstado + ".lock";
  const handle = await open(caminhoTrava, "wx", 384);
  try {
    try {
      await handle.writeFile(texto);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (await revalidar() !== true) throw Error("A origem da opera\xE7\xE3o n\xE3o foi reconfirmada.");
    if (!isDeepStrictEqual(await carregarEstado(true), copiaEsperado)) {
      throw Error("Estado no disco diverge do esperado.");
    }
    await rename(caminhoTrava, arquivoEstado);
  } catch (erro) {
    try {
      await unlink(caminhoTrava);
    } catch (falha) {
      throw new AggregateError([erro, falha], "N\xE3o foi poss\xEDvel liberar a trava ap\xF3s a falha.");
    }
    throw erro;
  }
}

// _i.caminus/gestao/aplicar-lote.ts
import { isDeepStrictEqual as isDeepStrictEqual3 } from "node:util";

// _i.caminus/gestao/institucional.ts
import { isDeepStrictEqual as isDeepStrictEqual2 } from "node:util";

// _i.caminus/nucleo/transacao.ts
var DISCRIMINANTES = {
  INVALIDO: "invalido",
  RECUSADO: "recusado",
  CONFLITO: "conflito",
  REPETIDO: "repetido",
  NOVO: "novo"
};
async function preparar(bytes, x) {
  const lote = normalizarLote(bytes);
  if (lote === null) {
    throw new Error(DISCRIMINANTES.INVALIDO);
  }
  if (!contextoAtivo(x.contexto)) {
    throw new Error(DISCRIMINANTES.RECUSADO);
  }
  if (lote.revisao !== x.revisao) {
    throw new Error(DISCRIMINANTES.RECUSADO);
  }
  if (typeof x.acervo.base !== "string" || x.acervo.base.trim() === "") {
    throw new Error(DISCRIMINANTES.RECUSADO);
  }
  const { contexto, vinculos, acervo, proximo } = structuredClone({
    contexto: x.contexto,
    vinculos: x.vinculos,
    acervo: x.acervo,
    proximo: x.proximo
  });
  const identificacao = await identificar(contexto.instalacao, lote, x.historico);
  if (identificacao.situacao === DISCRIMINANTES.REPETIDO) {
    return {
      situacao: DISCRIMINANTES.REPETIDO,
      chave: identificacao.chave,
      hash: identificacao.hash
    };
  }
  if (identificacao.situacao === DISCRIMINANTES.CONFLITO) {
    throw new Error(DISCRIMINANTES.CONFLITO);
  }
  try {
    const candidato = projetar(contexto, lote, vinculos, proximo, acervo.ocupados);
    const pares = reunir({ ...acervo, vinculos: candidato.vinculos });
    return {
      situacao: DISCRIMINANTES.NOVO,
      chave: identificacao.chave,
      hash: identificacao.hash,
      lote,
      candidato,
      pares
    };
  } catch {
    throw new Error(DISCRIMINANTES.RECUSADO);
  }
}

// _i.caminus/gestao/institucional.ts
async function integrarLote(estado, bytes, x) {
  if (!contextoAtivo(x.contexto)) {
    throw new Error("recusado");
  }
  const estadoCopia = structuredClone(estado);
  const bytesCopia = structuredClone(bytes);
  const xCopia = structuredClone({ ...x, contexto: x.contexto });
  const diario = await reconciliarEstado(estadoCopia);
  const preparo = await preparar(bytesCopia, {
    contexto: xCopia.contexto,
    revisao: xCopia.revisao,
    historico: diario.historico,
    proximo: estadoCopia.proximo,
    vinculos: diario.vinculos,
    acervo: {
      ...xCopia.acervo,
      registros: estadoCopia.registros
    }
  });
  if (preparo.situacao === "repetido") {
    if (estadoCopia.versao !== 2) throw new Error("falha");
    const indice = estadoCopia.eventos.findIndex(
      (evento2) => JSON.stringify([evento2.instalacao, evento2.lote.revisao, evento2.lote.operacao]) === preparo.chave
    );
    if (indice === -1) throw new Error("falha");
    return { estado: estadoCopia, resultado: "repetido", indice };
  }
  const { candidato, lote, hash } = preparo;
  const eventos = estadoCopia.versao === 2 ? estadoCopia.eventos : [];
  const novoEstado = {
    ...estadoCopia,
    versao: 2,
    proximo: candidato.proximo,
    // O estado global registra também o motivo. No evento bastam os códigos.
    lacunas: estadoCopia.lacunas.concat(candidato.lacunas),
    eventos: [...eventos, {
      instalacao: xCopia.contexto.instalacao,
      lote,
      hash,
      inicio: estadoCopia.proximo,
      codigos: candidato.codigos,
      lacunas: candidato.lacunas.map((l) => l.codigo),
      aceitaEm: xCopia.aceitaEm
    }]
  };
  const diarioFinal = await reconciliarEstado(novoEstado);
  if (!isDeepStrictEqual2(diarioFinal.vinculos, candidato.vinculos)) throw new Error("falha");
  return {
    estado: novoEstado,
    resultado: isDeepStrictEqual2(diario.vinculos, candidato.vinculos) ? "inalterado" : "aplicado",
    indice: eventos.length
  };
}

// _i.caminus/gestao/resposta.ts
var erros = ["invalido", "conflito", "recusado", "indisponivel", "falha"];
var etapas = ["origem", "entrada", "estado", "inventario", "lote", "gravacao", "interna"];
function respostaAceita(r) {
  if (!Number.isSafeInteger(r.indice) || r.indice < 0 || !Array.isArray(r.estado?.eventos) || r.indice >= r.estado.eventos.length || !Object.hasOwn(r.estado.eventos, r.indice)) {
    throw new Error("falha");
  }
  const evento2 = r.estado.eventos[r.indice];
  if (!evento2 || !loteValido(evento2.lote) || !Array.isArray(evento2.codigos) || evento2.codigos.length !== evento2.lote.itens.length) {
    throw new Error("falha");
  }
  if (r.resultado !== "aplicado" && r.resultado !== "inalterado" && r.resultado !== "repetido") {
    throw new Error("falha");
  }
  const itens = [];
  for (let i = 0; i < evento2.codigos.length; i++) {
    const item = evento2.lote.itens[i];
    const codigo = evento2.codigos[i];
    if (!Object.hasOwn(evento2.codigos, i) || !identificador(codigo)) {
      throw new Error("falha");
    }
    itens.push({
      tipo: item.tipo,
      id: item.id,
      codigo
    });
  }
  return {
    versao: 1,
    operacao: evento2.lote.operacao,
    resultado: r.resultado,
    publicacao: "pendente",
    itens
  };
}
function respostaErro(operacao, resultado, etapa) {
  return {
    versao: 1,
    operacao: identificador(operacao) ? operacao : null,
    resultado: erros.find((e) => e === resultado) ?? "falha",
    publicacao: "nao_aplicavel",
    itens: [],
    etapa: etapas.find((e) => e === etapa) ?? "interna"
  };
}

// _i.caminus/gestao/aplicar-lote.ts
async function aplicarLote(bytes, base, aceitaEm, confirmar2) {
  let bytesFixos;
  let href;
  let prova;
  try {
    href = basePages(base).href;
    bytesFixos = new Uint8Array(bytes);
    prova = structuredClone(await confirmar2(bytesFixos.slice()));
    if (!contextoAtivo(prova.contexto) || !identificador(prova.revisao)) {
      return respostaErro(null, "recusado", "origem");
    }
  } catch {
    return respostaErro(null, "recusado", "origem");
  }
  const snapshot = lerLote(bytesFixos);
  if (snapshot === null) {
    return respostaErro(null, "invalido", "entrada");
  }
  const { operacao } = snapshot;
  let estado;
  try {
    estado = await carregarEstado(true);
  } catch {
    return respostaErro(operacao, "indisponivel", "estado");
  }
  let inventarioAnterior;
  try {
    inventarioAnterior = await inventariar();
  } catch {
    return respostaErro(operacao, "indisponivel", "inventario");
  }
  let r;
  try {
    r = await integrarLote(
      estado,
      bytesFixos,
      {
        contexto: prova.contexto,
        revisao: prova.revisao,
        aceitaEm,
        acervo: {
          base: href,
          aliases: caminus_default.aliasesPublicacao,
          ocupados: inventarioAnterior.ocupados,
          manuais: inventarioAnterior.manuais
        }
      }
    );
  } catch (erro) {
    return respostaErro(operacao, erro instanceof Error ? erro.message : "falha", "lote");
  }
  let resposta;
  try {
    resposta = respostaAceita(r);
  } catch {
    return respostaErro(operacao, "falha", "interna");
  }
  if (r.resultado === "repetido") return resposta;
  try {
    await gravarEstado(
      estado,
      r.estado,
      async () => {
        const novaProva = await confirmar2(bytesFixos.slice());
        if (!isDeepStrictEqual3(novaProva, prova)) {
          return false;
        }
        const inventarioAtual = await inventariar();
        return isDeepStrictEqual3(inventarioAtual, inventarioAnterior);
      }
    );
  } catch {
    return respostaErro(operacao, "falha", "gravacao");
  }
  return resposta;
}

// _i.caminus/gestao/origem.ts
import { createHash as createHash2 } from "node:crypto";
function decimal(valor2) {
  return typeof valor2 === "string" && /^[1-9][0-9]*$/.test(valor2);
}
function referencia(valor2) {
  const prefixo = "refs/heads/";
  return typeof valor2 === "string" && valor2.startsWith(prefixo) && valor2.slice(prefixo.length).split("/").every((segmento) => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(segmento) && !segmento.includes("..") && !segmento.endsWith(".lock") && !segmento.endsWith("."));
}
function validarPolitica(p) {
  if (!campos(p, ["contexto", "repo", "workflow", "ref", "escopo"])) throw new Error("recusado");
  const { contexto, repo, workflow, ref, escopo } = p;
  if (!contextoAtivo(contexto) || !decimal(repo) || !decimal(workflow) || typeof ref !== "string" || !referencia(ref) || !identificador(escopo)) {
    throw new Error("recusado");
  }
  return { contexto, repo, workflow, ref, escopo };
}
function verificarOrigem(p, o, bytes) {
  const { contexto, repo, workflow, ref, escopo } = validarPolitica(p);
  if (!campos(o, [
    "repo",
    "workflow",
    "ref",
    "escopo",
    "protegida",
    "revisao",
    "ponta",
    "execucao",
    "artefatoExecucao",
    "sha256"
  ])) {
    throw new Error("recusado");
  }
  if (repo !== o.repo || workflow !== o.workflow || ref !== o.ref || escopo !== o.escopo) {
    throw new Error("recusado");
  }
  const { protegida, revisao, ponta, execucao, artefatoExecucao, sha256 } = o;
  if (protegida !== true || typeof revisao !== "string" || !/^[a-f0-9]{40}$/.test(revisao) || revisao !== ponta || !decimal(execucao) || execucao !== artefatoExecucao) {
    throw new Error("recusado");
  }
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    throw new Error("recusado");
  }
  const hash = createHash2("sha256").update(bytes).digest("hex");
  if (hash !== sha256) {
    throw new Error("recusado");
  }
  return { contexto: structuredClone(contexto), revisao };
}

// _i.caminus/gestao/artefato.ts
function exigirCamposGitHub(dado, chaves) {
  if (typeof dado !== "object" || dado === null || Array.isArray(dado)) throw new Error("recusado");
  for (const chave2 of chaves) {
    const campo = Object.getOwnPropertyDescriptor(dado, chave2);
    if (!campo?.enumerable || !Object.hasOwn(campo, "value")) throw new Error("recusado");
  }
}
function idGitHub(valor2) {
  if (typeof valor2 === "string" && /^[1-9][0-9]*$/.test(valor2)) return valor2;
  if (inteiroSeguroPositivo(valor2)) return String(valor2);
  throw new Error("recusado");
}
function hex40(valor2) {
  return typeof valor2 === "string" && /^[a-f0-9]{40}$/.test(valor2);
}
function sha256digest(valor2) {
  return typeof valor2 === "string" && /^sha256:[a-f0-9]{64}$/.test(valor2);
}
function inteiroSeguroPositivo(valor2) {
  return typeof valor2 === "number" && Number.isSafeInteger(valor2) && valor2 > 0;
}
function lerArtefato(dado) {
  exigirCamposGitHub(dado, ["id", "name", "size_in_bytes", "digest", "expired", "workflow_run"]);
  const { id: id3, name, size_in_bytes, digest, expired, workflow_run } = dado;
  if (expired !== false) {
    throw new Error("recusado");
  }
  if (!sha256digest(digest)) {
    throw new Error("recusado");
  }
  const sha256 = digest.slice(7);
  if (!inteiroSeguroPositivo(size_in_bytes)) {
    throw new Error("recusado");
  }
  if (!identificador(name)) {
    throw new Error("recusado");
  }
  const idStr = idGitHub(id3);
  exigirCamposGitHub(workflow_run, ["id", "repository_id", "head_repository_id", "head_branch", "head_sha"]);
  const { id: execucaoId, repository_id, head_repository_id, head_branch, head_sha } = workflow_run;
  const execucao = idGitHub(execucaoId);
  const repo = idGitHub(repository_id);
  const headRepo = idGitHub(head_repository_id);
  if (repo !== headRepo) {
    throw new Error("recusado");
  }
  if (!identificador(head_branch)) {
    throw new Error("recusado");
  }
  const ref = "refs/heads/" + head_branch;
  if (!hex40(head_sha)) {
    throw new Error("recusado");
  }
  const revisao = head_sha;
  return { id: idStr, nome: name, tamanho: size_in_bytes, sha256, execucao, repo, ref, revisao };
}

// _i.caminus/gestao/prova-github.ts
function provarGitHub(p, run, ramo, artefato, bytes) {
  const a = lerArtefato(artefato);
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== a.tamanho) {
    throw new Error("recusado");
  }
  exigirCamposGitHub(run, [
    "event",
    "status",
    "conclusion",
    "id",
    "repository",
    "head_repository",
    "head_sha",
    "head_branch",
    "workflow_id"
  ]);
  const { event, status, conclusion, id: id3, repository, head_repository, head_sha, head_branch, workflow_id } = run;
  if (event !== "push" || status !== "completed" || conclusion !== "success") {
    throw new Error("recusado");
  }
  exigirCamposGitHub(repository, ["id"]);
  exigirCamposGitHub(head_repository, ["id"]);
  const repoId = idGitHub(repository.id);
  const headRepoId = idGitHub(head_repository.id);
  if (repoId !== headRepoId || repoId !== a.repo) {
    throw new Error("recusado");
  }
  if (typeof head_sha !== "string" || head_sha !== a.revisao) {
    throw new Error("recusado");
  }
  exigirCamposGitHub(ramo, ["name", "protected", "commit"]);
  const { name, protected: protegida, commit } = ramo;
  exigirCamposGitHub(commit, ["sha"]);
  if (typeof head_branch !== "string" || name !== head_branch || "refs/heads/" + head_branch !== a.ref) {
    throw new Error("recusado");
  }
  const dadosOrigem = {
    repo: a.repo,
    workflow: idGitHub(workflow_id),
    ref: a.ref,
    escopo: a.nome,
    protegida,
    revisao: a.revisao,
    ponta: commit.sha,
    execucao: idGitHub(id3),
    artefatoExecucao: a.execucao,
    sha256: a.sha256
  };
  const resultado = verificarOrigem(p, dadosOrigem, bytes);
  return {
    contexto: resultado.contexto,
    revisao: resultado.revisao,
    execucao: a.execucao,
    artefato: a.id,
    sha256: a.sha256
  };
}

// _i.caminus/gestao/consultar-github.ts
function clienteGitHub(repositorio, token) {
  if (typeof repositorio !== "string" || !/^[a-zA-Z0-9-]+\/[a-zA-Z0-9._-]+$/.test(repositorio) || repositorio.endsWith("/..") || repositorio.endsWith("/.")) {
    throw new Error("recusado");
  }
  if (typeof token !== "string" || token.length === 0 || /\s/.test(token) || new RegExp("\\p{C}", "u").test(token)) {
    throw new Error("recusado");
  }
  const raiz = `https://api.github.com/repos/${repositorio}/`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json"
  };
  return async (caminho) => {
    if (typeof caminho !== "string" || !/^(branches|actions)\//.test(caminho) || /[\\#\s\p{C}]/u.test(caminho)) throw new Error("recusado");
    const rota = caminho.split("?", 1)[0];
    if (rota.includes("..") || /%(?!2F)/.test(rota) || rota.includes("//") || new URL(raiz + rota).href !== raiz + rota) throw new Error("recusado");
    try {
      const res = await fetch(raiz + caminho, {
        method: "GET",
        headers,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15e3)
      });
      if (res.status !== 200) throw new Error("indisponivel");
      return await res.json();
    } catch {
      throw new Error("indisponivel");
    }
  };
}
async function consultarGitHub(p, repositorio, execucao, artefato, bytes, token) {
  const consultar = clienteGitHub(repositorio, token);
  if (typeof execucao !== "string" || !/^[1-9][0-9]*$/.test(execucao)) {
    throw new Error("recusado");
  }
  if (typeof artefato !== "string" || !/^[1-9][0-9]*$/.test(artefato)) {
    throw new Error("recusado");
  }
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    throw new Error("recusado");
  }
  const politica = structuredClone(validarPolitica(p));
  const copia = new Uint8Array(bytes);
  const ramo = politica.ref.slice("refs/heads/".length);
  const [run, artefatoRecebido] = await Promise.all([
    consultar(`actions/runs/${execucao}`),
    consultar(`actions/artifacts/${artefato}`)
  ]);
  const ramoRecebido = await consultar(`branches/${encodeURIComponent(ramo)}`);
  const prova = provarGitHub(politica, run, ramoRecebido, artefatoRecebido, copia);
  if (prova.execucao !== execucao || prova.artefato !== artefato) {
    throw new Error("recusado");
  }
  return prova;
}

// _i.caminus/gestao/aplicar-github.ts
async function aplicarGitHub(bytes, base, aceitaEm, repositorio, execucao, artefato, token, lerPolitica2) {
  return aplicarLote(
    bytes,
    base,
    aceitaEm,
    async (copia) => {
      const politica = structuredClone(validarPolitica(await lerPolitica2()));
      const prova = await consultarGitHub(
        politica,
        repositorio,
        execucao,
        artefato,
        copia,
        token
      );
      const lote = lerLote(copia);
      if (lote === null || lote.operacao !== prova.execucao) {
        throw new Error("recusado");
      }
      return { ...prova, politica };
    }
  );
}

// _i.caminus/gestao/canal-github.ts
import { lstat as lstat4, readFile as readFile2 } from "node:fs/promises";

// _i.caminus/gestao/selecionar-github.ts
async function selecionarGitHub(p, consultar) {
  const politica = structuredClone(validarPolitica(p));
  const { repo, workflow, ref, escopo } = politica;
  const ramo = ref.slice("refs/heads/".length);
  const b = encodeURIComponent(ramo);
  const caminho1 = `branches/${b}`;
  const ramoDado = await consultar(caminho1);
  exigirCamposGitHub(ramoDado, ["name", "protected", "commit"]);
  const { name, protected: protegida, commit } = ramoDado;
  if (name !== ramo || protegida !== true) {
    throw new Error("recusado");
  }
  exigirCamposGitHub(commit, ["sha"]);
  const { sha } = commit;
  if (typeof sha !== "string" || !/^[a-f0-9]{40}$/.test(sha)) {
    throw new Error("recusado");
  }
  const caminho2 = `actions/workflows/${workflow}/runs?branch=${b}&event=push&head_sha=${sha}&per_page=2`;
  const runsDado = await consultar(caminho2);
  exigirCamposGitHub(runsDado, ["total_count", "workflow_runs"]);
  const { total_count, workflow_runs } = runsDado;
  if (total_count !== 1 || !Array.isArray(workflow_runs) || workflow_runs.length !== 1 || !Object.hasOwn(workflow_runs, 0)) {
    throw new Error("recusado");
  }
  const execucaoDado = workflow_runs[0];
  exigirCamposGitHub(execucaoDado, ["id", "event", "status", "conclusion", "head_branch", "head_sha", "workflow_id", "repository", "head_repository"]);
  const { event, status, conclusion, head_branch, head_sha, workflow_id, repository, head_repository } = execucaoDado;
  if (event !== "push" || status !== "completed" || conclusion !== "success" || head_branch !== ramo || head_sha !== sha || idGitHub(workflow_id) !== workflow) {
    throw new Error("recusado");
  }
  exigirCamposGitHub(repository, ["id"]);
  exigirCamposGitHub(head_repository, ["id"]);
  const repoId = idGitHub(repository.id);
  const headRepoId = idGitHub(head_repository.id);
  if (repoId !== repo || headRepoId !== repo) {
    throw new Error("recusado");
  }
  const execucao = idGitHub(execucaoDado.id);
  const caminho3 = `actions/runs/${execucao}/artifacts?name=${encodeURIComponent(escopo)}&per_page=2`;
  const artifactsDado = await consultar(caminho3);
  exigirCamposGitHub(artifactsDado, ["total_count", "artifacts"]);
  const { total_count: totalArtefatos, artifacts } = artifactsDado;
  if (totalArtefatos !== 1 || !Array.isArray(artifacts) || artifacts.length !== 1 || !Object.hasOwn(artifacts, 0)) {
    throw new Error("recusado");
  }
  const a = lerArtefato(artifacts[0]);
  if (a.execucao !== execucao || a.revisao !== sha || a.nome !== escopo || a.ref !== ref || a.repo !== repo) {
    throw new Error("recusado");
  }
  return { execucao, artefato: a.id };
}

// _i.caminus/gestao/canal-github.ts
async function lerPolitica() {
  const statDir = await lstat4("_i.actions");
  if (!statDir.isDirectory()) {
    throw new Error("recusado");
  }
  const statFile = await lstat4("_i.actions/institucional.json");
  if (!statFile.isFile()) {
    throw new Error("recusado");
  }
  const buffer = await readFile2("_i.actions/institucional.json");
  let texto;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new Error("recusado");
  }
  const politica = validarPolitica(JSON.parse(texto));
  let restantes = Object.keys(politica).length + Object.keys(politica.contexto).length + Object.keys(politica.contexto.permissoes).length;
  let emString = false;
  for (let i = 0; i < texto.length; i++) {
    if (emString && texto[i] === "\\") i++;
    else if (texto[i] === '"') emString = !emString;
    else if (!emString && texto[i] === ":") restantes--;
  }
  if (restantes !== 0) throw new Error("recusado");
  return politica;
}
async function selecionarCanalGitHub(ambiente) {
  try {
    const { CAMINUS_REPOSITORIO, GH_TOKEN } = ambiente;
    if (!CAMINUS_REPOSITORIO || !GH_TOKEN) throw new Error("recusado");
    const consultar = clienteGitHub(CAMINUS_REPOSITORIO, GH_TOKEN);
    return await selecionarGitHub(await lerPolitica(), consultar);
  } catch {
    throw new Error("Falha ao selecionar o lote editorial.");
  }
}
async function canalGitHub(entrada, ambiente) {
  const {
    PAGES_URL,
    CAMINUS_REPOSITORIO,
    CAMINUS_EXECUCAO,
    CAMINUS_ARTEFATO,
    GH_TOKEN
  } = ambiente;
  if (!identificador(PAGES_URL) || !identificador(CAMINUS_REPOSITORIO) || !identificador(CAMINUS_EXECUCAO) || !identificador(CAMINUS_ARTEFATO) || !identificador(GH_TOKEN)) {
    return respostaErro(null, "recusado", "origem");
  }
  let bytes;
  try {
    const blocos = [];
    for await (const bloco of entrada) {
      if (!(bloco instanceof Uint8Array)) {
        return respostaErro(null, "invalido", "entrada");
      }
      if (bloco.length) blocos.push(Buffer.from(bloco));
    }
    if (!blocos.length) return respostaErro(null, "invalido", "entrada");
    bytes = Buffer.concat(blocos);
  } catch {
    return respostaErro(null, "invalido", "entrada");
  }
  try {
    return await aplicarGitHub(
      bytes,
      PAGES_URL,
      (/* @__PURE__ */ new Date()).toISOString(),
      CAMINUS_REPOSITORIO,
      CAMINUS_EXECUCAO,
      CAMINUS_ARTEFATO,
      GH_TOKEN,
      lerPolitica
    );
  } catch {
    return respostaErro(null, "falha", "interna");
  }
}

// _i.caminus/gestao/cli.ts
function env(nome) {
  const valor2 = process.env[nome];
  if (!valor2) throw Error("Vari\xE1vel obrigat\xF3ria ausente: " + nome);
  return valor2;
}
async function api(caminho) {
  const resposta = await fetch("https://api.github.com/repos/" + env("GITHUB_REPOSITORY") + caminho, {
    headers: { Authorization: "Bearer " + env("GH_TOKEN"), Accept: "application/vnd.github+json" },
    redirect: "error",
    signal: AbortSignal.timeout(15e3)
  });
  if (!resposta.ok) throw Error("Consulta autenticada ao GitHub falhou (HTTP " + resposta.status + ").");
  return resposta.json();
}
function id2(valor2) {
  if (!Number.isSafeInteger(valor2) || Number(valor2) <= 0) throw Error("ID da conta ou da Issue sem representa\xE7\xE3o exata.");
  return String(valor2);
}
async function evento() {
  const e = JSON.parse(await readFile3(env("GITHUB_EVENT_PATH"), "utf8"));
  if (!["opened", "edited", "reopened"].includes(e.action) || e.repository.full_name !== env("GITHUB_REPOSITORY") || !Number.isSafeInteger(e.issue.number) || e.issue.number < 1) throw Error("Evento de Issue incompat\xEDvel.");
  return e;
}
async function solicitar(gravar) {
  const e = await evento();
  async function conferirIssue() {
    const issue = await api("/issues/" + e.issue.number);
    if (issue.pull_request || issue.state !== "open" || issue.number !== e.issue.number || id2(issue.id) !== id2(e.issue.id) || id2(issue.user.id) !== id2(e.issue.user.id) || issue.title !== e.issue.title || (issue.body ?? "") !== (e.issue.body ?? ""))
      throw Error("A Issue mudou. Confirme o pedido em uma nova edi\xE7\xE3o.");
    return issue;
  }
  const atual = await conferirIssue();
  const titulo = atual.title, corpo = atual.body ?? "";
  const textoPolitica = await readFile3("_i.actions/politica.json", "utf8");
  const politica = JSON.parse(textoPolitica);
  if (!politica || typeof politica !== "object" || Array.isArray(politica) || textoPolitica.split(":").length !== 3 || Object.keys(politica).length !== 2 || !Object.hasOwn(politica, "allowRemovals") || !Object.hasOwn(politica, "allowDestinationChanges") || typeof politica.allowRemovals !== "boolean" || typeof politica.allowDestinationChanges !== "boolean")
    throw Error("A pol\xEDtica deve conter somente allowRemovals e allowDestinationChanges, ambos booleanos e sem repeti\xE7\xE3o.");
  const estado = await carregarEstado(true);
  const anterior = estado.operacoes.find((op2) => op2.issue === id2(atual.id));
  if (!anterior && atual.updated_at !== e.issue.updated_at) throw Error("Revis\xE3o da Issue superada. Edite o pedido para confirmar.");
  const ator = id2(e.sender.id);
  const pedido = interpretarPedido(titulo, corpo.replace("<!-- Escreva um \xFAnico pedido abaixo. Exemplo: Criar <https://example.org/guia> -->", "").trim());
  const alvo = pedido.tipo === "criar" ? void 0 : pedido.seletor;
  const registro = alvo && estado.registros.find((r) => "codigo" in alvo ? r.codigo === alvo.codigo : r.destino === alvo.atual);
  const verificarAcesso = !anterior && registro && registro.titular !== ator;
  async function temAcesso() {
    if (!verificarAcesso) return false;
    const acesso = await api("/collaborators/" + encodeURIComponent(e.sender.login) + "/permission");
    return Boolean(acesso?.user && id2(acesso.user.id) === ator && (acesso.user.permissions?.push === true || ["admin", "write"].includes(acesso.permission)));
  }
  const mantenedor = await temAcesso();
  const base = basePages(env("PAGES_URL")).href;
  const inventario = await inventariar();
  const { ocupados, manuais } = inventario;
  const novo = await aplicarIssue(estado, pedido, {
    repo: e.repository.full_name,
    issue: id2(atual.id),
    numero: atual.number,
    titular: id2(atual.user.id),
    ator,
    mantenedor,
    revisao: e.issue.updated_at,
    allowRemovals: politica.allowRemovals,
    allowDestinationChanges: politica.allowDestinationChanges,
    ocupados,
    manuais,
    base
  });
  const op = novo.operacoes.find((o) => o.issue === id2(atual.id));
  if (!op) throw Error("Opera\xE7\xE3o ausente ap\xF3s a valida\xE7\xE3o do pedido.");
  if (gravar && !anterior) {
    await gravarEstado(estado, novo, async () => {
      const revista = await conferirIssue();
      return revista.updated_at === e.issue.updated_at && await temAcesso() === mantenedor && await readFile3("_i.actions/politica.json", "utf8") === textoPolitica && isDeepStrictEqual4(await inventariar(), inventario);
    });
  }
  console.log("Pedido verificado para " + op.codigo + ".");
}
async function confirmar(base) {
  const e = await evento();
  const atual = await api("/issues/" + e.issue.number);
  if (atual.state !== "open" || atual.title !== e.issue.title || (atual.body ?? "") !== (e.issue.body ?? ""))
    throw Error("A solicita\xE7\xE3o mudou antes da confirma\xE7\xE3o. Confira a revis\xE3o atual.");
  const estado = await carregarEstado(true);
  const op = estado.operacoes.find((o) => o.issue === id2(e.issue.id) && o.repo === e.repository.full_name);
  if (!op) throw Error("O pedido ainda n\xE3o foi integrado ao branch publicado.");
  const corrente = estado.registros.find((r) => r.codigo === op.codigo);
  if ((corrente?.destino ?? null) !== op.destino) throw Error("Uma revis\xE3o posterior modificou o cadastro.");
  const raiz = basePages(base);
  const { shards } = await projetarDados(estado, await inventariar(), raiz.href);
  const revisao = execFileSync2("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const projecoes = perfisDePublicacao(caminus_default.banco).map((banco) => {
    const caminho = arquivoDoCodigoBanco(op.codigo, banco);
    if (!caminho) throw Error("C\xF3digo sem caminho de publica\xE7\xE3o.");
    const esperado = shards.get(caminho);
    if (corrente && !esperado) throw Error("O cadastro ativo n\xE3o possui shard de publica\xE7\xE3o.");
    const url = new URL(caminho, raiz);
    url.searchParams.set("revisao", revisao);
    return { url, esperado };
  });
  for (let i = 0; i < 12; i++) {
    let completa = true;
    for (const { url, esperado } of projecoes) {
      try {
        const resposta = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12e3) });
        completa = esperado ? resposta.status === 200 && Buffer.from(await resposta.arrayBuffer()).equals(esperado) : [404, 410].includes(resposta.status);
        if (!resposta.bodyUsed) await resposta.body?.cancel().catch(() => {
        });
      } catch (erro) {
        if (!(erro instanceof TypeError || erro instanceof DOMException && erro.name === "TimeoutError")) throw erro;
        completa = false;
      }
      if (!completa) break;
    }
    if (completa) {
      const destino = new URL(op.codigo, raiz);
      await writeFile2(
        join3(env("RUNNER_TEMP"), "resposta-caminus.md"),
        (corrente ? "Link publicado: " : "Remo\xE7\xE3o publicada: ") + destino.href + "\n"
      );
      return;
    }
    if (i < 11) await esperar(4e3);
  }
  throw Error("O Pages ainda n\xE3o confirmou o shard esperado. Reexecute todos os jobs.");
}
var [acao, ...args] = process.argv.slice(2);
try {
  if (acao === "montar" && args.length >= 1 && args.length <= 2) await montar(args[0], args[1]);
  else if (acao === "validar" || acao === "aplicar") await solicitar(acao === "aplicar");
  else if (acao === "confirmar" && args.length === 1) await confirmar(args[0]);
  else if (acao === "selecionar-github" && args.length === 0) {
    console.log(JSON.stringify(await selecionarCanalGitHub(process.env)));
  } else if (acao === "lote-github" && args.length === 0) {
    const resposta = await canalGitHub(process.stdin, process.env);
    console.log(JSON.stringify(resposta));
    if (resposta.publicacao === "nao_aplicavel") process.exitCode = 1;
  } else if (acao === "formatar-manual" && (args.length === 1 || args.length === 2 && args[1] === "--a1")) {
    console.log(serializarDestinoManual(args[0], caminus_default.dados, args[1] === "--a1"));
  } else throw Error("Uso: caminus.mjs montar <est\xE1gio> [URL Pages] | validar | aplicar | confirmar <URL Pages> | selecionar-github | lote-github | formatar-manual <URL> [--a1]");
} catch (erro) {
  const msg = erro instanceof Error ? erro.message.replace(/https?:\/\/\S+/gi, "[URL]") : "Falha na opera\xE7\xE3o.";
  console.error(msg);
  process.exitCode = 1;
}
