# MangaShelf 0.2.0

Biblioteca e leitor local para Windows 10/11 x64. Interface em português brasileiro. O perfil inicial não contém obras. O aplicativo não exige conta, leitor externo nem serviço de rede.

## Baixar para Windows x64

[**Baixar instalador offline**](https://github.com/Fox3225/MangaShelf/releases/latest/download/MangaShelf-Setup-x64.exe) · [Versão portátil](https://github.com/Fox3225/MangaShelf/releases/latest/download/MangaShelf-Portable-x64.zip) · [Executável avulso](https://github.com/Fox3225/MangaShelf/releases/latest/download/MangaShelf.exe)

Consulte as [notas da versão e os hashes SHA-256](https://github.com/Fox3225/MangaShelf/releases/latest). Os arquivos para download ficam na seção **Releases**.

**Novidade na versão 0.2.0** — Abra mangás em `.zip` e `.rar` sem renomear os arquivos nem extrair as páginas para uma pasta. Use **Importar arquivos**, arraste o pacote para a janela ou adicione a pasta onde ele está.

Antes de atualizar, feche o aplicativo e faça um backup do perfil. Na versão portátil, extraia o ZIP em outra pasta e copie apenas o novo `MangaShelf.exe` para a pasta original, preservando `portable.flag` e `Dados`.

![Tela inicial do MangaShelf](docs/inicio.png)

## Executar

- **Instalador** — abra `MangaShelf-Setup-x64.exe`. Instala por usuário e leva o instalador offline do Microsoft Edge WebView2 x64 para máquinas sem esse componente.
- **Portátil** — extraia todo o ZIP em uma pasta gravável. Abra `MangaShelf.exe` ao lado de `portable.flag`. Caso o WebView2 esteja ausente, execute primeiro o instalador da Microsoft incluído no ZIP. A biblioteca fica na subpasta `Dados`. O WebView2 pode manter dados técnicos no perfil do Windows.
- **Executável avulso** — requer o WebView2 atual instalado. Sem o marcador portátil, o perfil fica em `%LOCALAPPDATA%\br.mangashelf.desktop\Perfil`. As compilações do MangaShelf não têm assinatura Authenticode. Confira os hashes de distribuição em `SHA256SUMS.txt`.

O instalador do WebView2 é o Evergreen Standalone x64 da Microsoft. A compilação verifica a assinatura antes de empacotá-lo. Para ler em outro computador, leve os arquivos originais separadamente e reconecte as fontes se os caminhos mudarem. Use apenas uma instância por perfil.

## Organizar

1. Importe arquivos PDF, CBZ, CBR, ZIP, RAR, EPUB ou uma pasta com JPG, JPEG, PNG ou WEBP. Soltar um arquivo de imagem indexa a pasta que o contém. A prévia permite ignorar itens, corrigir a unidade e usar um título comum para agrupar volumes.
2. Abra a capa e edite a obra. Para mover uma unidade para outra obra, edite a unidade e informe o título de destino. Para religar um caminho, use o botão de pasta na linha da unidade. As setas mudam a ordem sem renomear arquivos.
3. Ctrl ou Shift com clique seleciona várias obras. A edição em massa exibe os valores antes e depois de cada campo. Em **Filtros**, combine E, OU e NÃO. A busca aceita, por exemplo, `Fantasia + Romance - Isekai`.
4. Configurações abre pela engrenagem ou Ctrl + vírgula. Defina pastas monitoradas, cores, controle de cache e senha. O monitor verifica as pastas a cada minuto com o aplicativo aberto. A lixeira interna mantém as referências e impede que a próxima varredura recrie as obras removidas.
5. **Excluir do computador** exibe a lista e exige uma segunda confirmação nativa. Para fontes em pastas, somente imagens indexadas diretamente naquela pasta entram na lista. Os outros arquivos e subdiretórios ficam fora.

### Mangás em ZIP e RAR

Cada arquivo vira uma unidade de leitura. O leitor encontra imagens JPG, JPEG, PNG e WEBP inclusive em subpastas e as ordena pelo caminho em ordem natural (1, 2, 10). Você pode editar a ordem pelo lápis do volume e localizar os arquivos em **Filtros → Formato**. Mantenha o pacote original no local de importação. A opção **Excluir do computador** envia o pacote inteiro para a Lixeira do Windows.

Arquivos protegidos por senha e pacotes divididos em partes não têm suporte. Um PDF ou outro arquivo compactado dentro do ZIP ou RAR não é tratado como página. Importe esses livros separadamente.

## Ler

Na barra superior do leitor, **Fit ↕** ajusta a imagem à altura disponível e **Fit ↔** ocupa a largura disponível, com rolagem vertical para páginas altas. Os dois preservam as proporções, redefinem o zoom para 100% e salvam a escolha por obra. Para encaixar as duas dimensões ao mesmo tempo, use **Ajustes do leitor → Ajustar à → Janela**. O EPUB de texto ajustável usa controles de fonte e margens.

Use **F11** ou o botão de tela cheia para ler sem barras nem painéis. Para voltar à janela, mova o ponteiro até o centro da borda superior e clique no **X** que aparece sobre a página. O botão desaparece quando o ponteiro se afasta. A rolagem e a navegação entre páginas continuam funcionando em tela cheia.

As setas mudam a página. Espaço, Page Down e Page Up percorrem a área visível. Home e End levam à primeira e última páginas. M alterna o marcador. Na janela, Esc fecha o painel ou volta à biblioteca e S abre os ajustes. Clique na periferia para avançar ou retroceder e no centro para alternar os controles da janela.

No sumário, use o trecho atual para uma anotação ou para escolher a capa. Os modos de página se aplicam a páginas fixas. Texto EPUB usa rolagem por trecho com âncora de item, bloco e caractere. Os controles de fonte, entrelinhas e margens não alteram a contagem de páginas físicas. A leitura fica inativa após 60 segundos sem interação ou quando a janela perde foco.

## Dados e privacidade

SQLite com WAL e migração em `src-tauri/migrations`. O banco e a exportação JSON incluem as capas personalizadas, perfis, anotações, histórico, progresso, preferências e caminhos. Os originais, a senha e as miniaturas derivadas ficam de fora. Restaurar substitui o catálogo após a prévia e uma cópia de segurança. O backup automático é feito ao iniciar em um novo dia com biblioteca preenchida. As últimas sete cópias locais são mantidas em `Backups`.

A senha usa Argon2 e controla o acesso pela interface. O banco, o cache, as cópias, os caminhos e os arquivos no disco não são cifrados. A privacidade visual oculta títulos e capas na consulta. A edição e a leitura podem revelar conteúdo. Trate JSON e backups como dados pessoais. Restaure apenas arquivos de confiança. Não há sincronização, telemetria nem busca remota de metadados.

## Compilar e testar

Use PowerShell 7, Node.js 26, npm 11, Rust estável com alvo x86_64-pc-windows-msvc, Visual Studio Build Tools com C++ e Windows SDK e WebView2 atualizado. A preparação do ambiente e a obtenção dos pacotes exigem internet na primeira vez. O instalador offline da Microsoft pode ser pré-posicionado em `build/MicrosoftEdgeWebView2RuntimeInstallerX64.exe`.

```powershell
npm.cmd ci
npm.cmd run tauri dev
```

Para gerar a distribuição, instale o 7-Zip em `C:\Program Files\7-Zip`, encerre o modo de desenvolvimento e execute na raiz do projeto.

```powershell
npm.cmd test
cargo test --release --manifest-path src-tauri/Cargo.toml
pwsh.exe -NoProfile -File scripts/validate.ps1
npm.cmd run package
pwsh.exe -NoProfile -File scripts/distribute.ps1
pwsh.exe -NoProfile -File scripts/verify.ps1
```

O ensaio integrado requer o Rar.exe local em `C:\Program Files\WinRAR` exclusivamente para criar uma massa sintética de teste. O aplicativo distribuído usa rar-reader e não precisa do WinRAR. Os testes usam perfis temporários sob `build`, abrem o WebView2 isolado e registram os resultados e capturas. Gere a distribuição **depois** dos testes para substituir o binário com a feature de validação. Leia [a arquitetura](ARQUITETURA.md) e [a matriz de testes](VALIDACAO.md) no projeto.

## Compatibilidade e limites

- ZIP com entradas armazenadas ou Deflate. RAR compatível com rar-reader 0.1, sem senha, sem remontar volumes de arquivo dividido e sem algumas variantes sólidas ou antigas. Limites de 30 mil entradas, 96 MiB por entrada e 8 GiB descompactados por pacote. A capa tenta as oito primeiras páginas quando falta uma imagem incorporada válida.
- PDF.js renderiza páginas no próprio aplicativo. O conteúdo ativo dos livros fica desabilitado. O EPUB usa uma lista permitida de elementos e estilos. Fontes incorporadas, formas vetoriais complexas, interatividade, livros com DRM e todos os recursos tipográficos de editores específicos não têm suporte integral. A referência de trecho é interna, sem exportação EPUB CFI.
- O carregamento de imagens é sob demanda. O índice de fontes, os metadados e a arte personalizada são carregados com o catálogo. A grade é virtualizada. Os tempos e memória para grandes coleções dependem da quantidade e da resolução das capas.
- Licenças e referências de código-fonte estão em [LICENCAS.txt](public/LICENCAS.txt) e em Configurações → Sobre. Os recursos PDF.js incluem suas tabelas, decodificadores e fontes. As bibliotecas principais usam Apache-2.0, MIT ou BSD, a fonte Manrope usa OFL. Os componentes MPL são usados sem alteração. O runtime Microsoft segue seus próprios termos.
