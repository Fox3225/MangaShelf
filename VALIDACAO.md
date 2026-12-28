# Validação do MangaShelf 0.3.0

Ambiente Windows x64 com Rust 1.100, Node 26, npm 11, Tauri 2, WebView2 159 e SQLite incorporado. Acervo sintético criado em perfil separado. A execução de interface usa Playwright com o contexto do WebView2 em modo offline. A máquina permaneceu conectada para a obtenção das dependências de compilação.

## Resultados

| Cenário | Resultado observado |
| --- | --- |
| Importar e reiniciar | Nove fontes válidas, quatro obras. Capas JPEG com conteúdo e segunda página decodificada para PDF, CBZ, CBR, ZIP, RAR, EPUB fixo, EPUB de texto e duas pastas. Após reiniciar o processo, as nove posições e notas foram recuperadas. |
| ZIP e RAR | A obra Viagem foi importada pela varredura de pasta. A importação direta dos dois arquivos também foi verificada. O leitor abriu as três imagens na subpasta de cada volume em ordem natural (1.jpg, 2.png, 10.webp) e ignorou um arquivo de texto. Após reiniciar, a pasta ainda continha apenas os dois pacotes, com SHA-256 inalterado. O RAR de teste usou RAR5 sem modo sólido. |
| Filtros e ordem das páginas | Em uma cópia portátil da compilação de produção, cada filtro (ZIP e RAR) retornou apenas Viagem. Em ambos os volumes, mover a segunda página para o início e salvar alterou a ordem no editor e no leitor. O teste usou uma cópia do perfil sintético. |
| Aurora | Uma obra com volumes 01 PDF, 02 CBZ, 03 CBR e 04 EPUB. O botão de continuação abriu o CBZ depois da última página do PDF. |
| Horizonte | Dois capítulos. O primeiro com 1.jpg, 2.png e 10.webp e o segundo com 001.jpeg e 002.JPG. A adição de 11.jpg atualizou a mesma fonte e preservou a página salva. |
| Salvar unidade | O teste separou o segundo capítulo em outra obra, recarregou a interface e verificou as duas obras. Depois reuniu os capítulos, editou sem mudar a obra e recarregou novamente. Tanto com a pasta disponível quanto com a pasta ausente, os dados exibidos foram preservados e a interface permaneceu visível. |
| Fit | O ajuste por altura ocupou os 710 px disponíveis. O ajuste por largura ocupou 1.270 px, com rolagem vertical, sem distorção ou rolagem horizontal. O modo escolhido foi recuperado ao reabrir a obra. |
| Tela cheia | Entrada pelo botão e por F11. A área de leitura ocupou 1.920 × 1.080 px, sem barras ou painéis. O X apareceu no centro superior e permitiu voltar à janela com a página e a posição de rolagem preservadas. |
| EPUB | Teste de layout fixo com viewport e imagem local e teste ajustável com dois itens de texto. A âncora do parágrafo “Trecho 84” persistiu ao aumentar o tamanho de letra e fechar e reabrir o leitor. Na reinicialização, o perfil recuperou o identificador interno de trecho. |
| Edição e filtro | A camada de catálogo aplicou tags, favorito e autores a várias obras e recuperou os dados após reiniciar. Na interface, edição em massa e busca Fantasia + Romance - Isekai retornaram as cinco obras do segundo ensaio após recarregar. Um teste unitário cobre explicitamente a exclusão de uma obra com Isekai. |
| Duplicatas e realocação | Segunda varredura ignorou nove fontes. Um arquivo foi movido no diretório sintético. A rotina de religação manteve os identificadores e a posição. |
| Falhas e cancelamento | Pasta ausente, CBZ inválido, ZIP sem imagens e RAR inválido relatados separadamente durante a importação válida. Sinal de cancelamento interrompeu a varredura. A operação seguinte prosseguiu. |
| Lixeira e restauração | Remoção lógica manteve a imagem original acessível. Backup do perfil de teste, prévia e restauração na base de teste. Capa personalizada, histórico e anotação recuperados. Integridade, chaves estrangeiras e reversão de uma transação inválida verificadas. |
| Modos de leitura | Dois elementos de página carregados em modo duplo. A retomada de uma imagem alta manteve a distância de 1.800 px até o final. A altura total mudou em 107 px porque páginas distantes voltaram ao tamanho estimado. |
| Origens ausentes | A troca de uma pasta manteve a posição salva. A seleção de outra unidade já cadastrada gerou aviso. O cancelamento preservou a obra e a remoção transferiu apenas o capítulo ausente para a Lixeira. Uma nova varredura não repetiu o aviso. |
| Remoção em lote | Em perfil isolado, a confirmação foi bloqueada quando uma das três origens reapareceu. Após verificar que todas estavam ausentes, dois capítulos foram para a Lixeira com as respectivas notas e uma pasta saiu do monitoramento. A integridade do banco e as chaves estrangeiras foram verificadas. |
| Localização automática | Um arquivo CBZ com nome e caminho diferentes foi identificado pelo conteúdo. O teste encontrou duas cópias e selecionou a desejada. Após reabrir o aplicativo, a origem escolhida permaneceu vinculada. |
| Mesclagem | A unidade ausente tinha 40% de progresso e a disponível tinha 0%. A prévia e a posição após reinício indicaram 40% na unidade disponível. Testes separados também verificaram a união de favoritos, coleções, notas e histórico e a preservação das outras unidades. |
| Caminhos em massa | Dois arquivos ZIP e RAR foram associados à nova pasta e conferidos após recarregar. O teste de limite de diretório distinguiu pastas com prefixos semelhantes. |
| Zoom e lupa | Ctrl com a roda levou o zoom de 100% a 110% e de volta a 100%. A lupa apareceu ao pressionar o botão direito e sumiu ao soltar. A página não mudou. |
| Atualizações | Antes da publicação, o executável consultou o canal e indicou a ausência de uma atualização assinada. Desativar a verificação diária persistiu após reiniciar a interface. O verificador local aceitou o pacote final assinado, rejeitou a alteração de um byte e uma versão declarada divergente, e não ofereceu reinstalação da versão atual. |
| Pacotes da versão 0.3.0 | Instalador NSIS e ZIP extraídos em diretórios de teste. EXE do aplicativo e instalador do WebView2 comparados por SHA-256 em ambos. Arquivo portátil iniciado depois da extração. Biblioteca vazia, banco criado em Dados, licenças acessíveis offline. Janelas de 1280×820 e 800×600 inspecionadas. |

Os onze testes TypeScript e os cinco testes Rust passaram. A auditoria do npm terminou sem alertas. O Vite emitiu aviso de tamanho do módulo principal, com cerca de 857 kB antes da compressão. O código de validação e os acervos de exemplo ficam fora da distribuição.

## Memória

Em um CBZ de 180 páginas WebP sintéticas de 680 × 2.800 px, o teste navegou por oito pontos do livro. A soma dos conjuntos de trabalho do processo principal e dos subprocessos foi 552, 570, 583 e 600 MiB. Ao fim, havia uma imagem montada na área de leitura. A soma pode incluir memória compartilhada. São amostras, sem medição do pico absoluto. Uma obra real com imagens grandes e variadas pode consumir mais.

## Verificações pendentes e limites

- A troca do aplicativo em execução por uma versão futura e o reinício após uma atualização real do GitHub permanecem sem ensaio. O NSIS da versão 0.3.0 foi compilado, extraído e verificado. Não foram executados instalação, atualização, desinstalação ou provisionamento do WebView2 em uma máquina limpa. O executável e o instalador do MangaShelf não têm assinatura Authenticode. A assinatura Microsoft do instalador do WebView2 foi validada.
- Não foram alteradas as opções de inicialização do Windows do usuário, nem enviados arquivos reais à Lixeira do Windows. O teste Rust verificou a lista de remoção contra imagens não selecionadas, arquivos ocultos e arquivos alheios. A restauração testada foi de banco SQLite. A ida e volta por JSON, os diálogos nativos, a bandeja e a monitoração prolongada não tiveram teste completo.
- Não houve ensaio com milhares de obras reais, todas as escalas de DPI, leitores de tela ou todas as variantes de compressão, documentos protegidos e layouts de editoras. O leitor de EPUB implementa um subconjunto de XHTML e estilos locais. O suporte RAR é o de rar-reader e não inclui arquivos divididos. Veja os limites no README.
- O agrupamento depende dos nomes e metadados disponíveis. Arquivos iguais são comparados por conteúdo, enquanto pastas são identificadas pelo caminho e pelo índice de páginas. A organização de capítulos e volumes usa unidades diferenciadas por tipo e um vínculo de volume opcional. Não há um editor de hierarquias arbitrárias.
- A edição em massa trabalha um campo por vez. As subtags são cadastradas como dados da tag e não expandem automaticamente os filtros. O calendário cobre um ano móvel. A meta configurável é diária, em minutos. O tempo exclui falta de foco e inatividade superior a um minuto.
- A proteção por PIN e a privacidade são controles da interface. Os arquivos, banco e backups não são criptografados. Conserve uma cópia externa do acervo original.

## Reproduzir

Siga o README. O script `scripts/validate.ps1` cria um perfil novo, produz os arquivos de ensaio e valida a reabertura. O script `scripts/verify.ps1` usa 7-Zip para conferir os pacotes e iniciar a cópia portátil. A verificação de interface inicia a depuração local do WebView2 apenas no processo de ensaio. A distribuição não habilita essa porta.

