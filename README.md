# Testes do Caminus

A suíte mede o comportamento da revisão indicada de [CaminusURI/Caminus](https://github.com/CaminusURI/Caminus). O Pages publica os resultados com o SHA do produto, as contagens de testes e o vínculo à execução. [Relatório público](https://t.caminus.jcem.pro/) · [Histórico das execuções](https://github.com/CaminusURI/tests/actions/workflows/testes.yml)

## Executar

No GitHub, abra **Actions → Testar Caminus → Run workflow** no branch `main`. Para verificar uma revisão anterior, informe os 40 dígitos hexadecimais do commit do produto. O campo de versão nomeia os ZIPs produzidos durante o ensaio. A compilação é local ao runner e dispensa criar um release, tag ou Issue. Também há execuções em cada push a `main` deste repositório e uma verificação semanal do upstream.

Para rodar localmente, instale Git, Node.js 24 com npm, Python 3 e Firefox. Com o Firefox no PATH, execute:

```sh
node scripts/verificar.mjs
```

O comando obtém o SHA atual de `CaminusURI/Caminus/main`. Para fixar a revisão, informe `CAMINUS_SHA`. Para usar uma instalação específica do navegador, configure `CAMINUS_NAVEGADOR` com seu caminho. Use `CAMINUS_VERSAO` para escolher a versão do ensaio (padrão `0.2.1`) e `CAMINUS_RELATORIO` para indicar uma pasta nova ou vazia (padrão `relatorio/`). A versão deve corresponder ao plano da revisão escolhida. Para testar as duas amostras públicas de compactação, marque **Medir** no workflow ou defina `CAMINUS_MEDIR=1`. A medição opcional precisa de acesso à rede e registra contagens, tamanhos e hashes nos logs.

## O que a execução verifica

1. Obtém o checkout do produto, fixa a revisão e instala as dependências dos lockfiles. Compila o ZIP instalável, o ZIP documental e os complementos previstos pela revisão.
2. Confere no produto os dois HTMLs, a CLI, a política, o workflow e o modelo de Issue. No ZIP documental compara os Markdown com os blobs Git da mesma revisão e verifica a versão. Para a 0.2.1, exige também o ZIP Jekyll com a versão, o SHA, a licença, os scripts Ruby e os dois workflows conferidos contra a mesma revisão. Entradas extras e repetidas reprovam a execução.
3. Copia desta suíte apenas os ensaios para dentro do checkout temporário. Os testes importam os módulos, a configuração, os modelos editáveis e os exemplos de documentação da revisão examinada. O teste de montagem instala o ZIP fora do checkout, cria registros temporários e verifica a saída pública da CLI.
4. Serve a 404 compilada em loopback, abre duas rotas no Firefox e confere a navegação até o destino, inclusive a quantidade de GETs para os dados. A página de ensaio de streams também roda no navegador.
5. Remove o checkout, os dados gerados, o perfil do navegador e os ZIPs temporários. O microteste de limpeza exercita os caminhos de sucesso e de exceção. Somente `index.html` e `resultado.json` compõem o relatório publicado.

Os ensaios, a página de streams e os testes visuais vieram da revisão [90824ee](https://github.com/CaminusURI/Caminus/commit/90824eed6ab5dc25806a62c733f4688bc0836d42). As verificações da antiga montagem da demo foram transferidas para o consumidor do ZIP. O despacho de publicação do repositório anterior deixou de fazer parte do produto. As interfaces do browser, os limites de leitura, o codec, os contratos da gestão, a montagem e os vetores do guia continuam exercitados com as fontes da revisão escolhida.
