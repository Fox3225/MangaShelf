# MangaShelf para Windows

## Plano
1. Compilar a base Tauri, criar o esquema e os adaptadores de fontes. Gerar um acervo temporário para testes.
2. Integrar importação, organização e leitura com retomada. Acrescentar controles de privacidade, manutenção e personalização.
3. Exercitar os fluxos em perfis isolados, compilar e verificar os pacotes x64.

## Limites
Rust executa operações de disco em tarefas de trabalho. O catálogo SQLite em WAL usa transações para lotes. A interface React/TypeScript só recebe bytes locais sob demanda. O carregador PDF.js usa um worker empacotado. O adaptador EPUB reconstrói conteúdo permitido e identifica trechos pelo item da sequência, bloco e deslocamento. Capas derivadas são descartáveis. Arte personalizada entra na cópia de segurança. Nenhum serviço remoto é necessário na leitura.

Obra (UUID, título, metadados, estado de remoção) → volumes / capítulos (UUID, tipo, número, ordem, referência opcional ao volume, posição, notas) → fonte (UUID, caminho, formato, assinatura e índice). Uma unidade avulsa liga uma obra diretamente a sua fonte. Chaves internas independem do nome e caminho. Perfis, tags, coleções, regras, preferências e histórico ficam no perfil local. O catálogo não é dono dos originais.

## Direção da interface
Fundo #101014, lateral #15151A, cartões #1C1C24, seleção #292934, foco #8B5CF6 e texto #F5F5F7. Manrope para a interface e Georgia opcional para prosa. Títulos à esquerda e leitura centralizada.

    marca   | pesquisa                         importar
    início  | cena panorâmica e ação de retomada
    acervo  | estante horizontal de capas
    grupos  | estante seguinte

Na primeira abertura a cena de leitura ocupa a área das estantes e recebe os dois caminhos de importação. A revisão do plano substituiu cartões de boas-vindas genéricos por uma única ilustração com composição de página de mangá. Com obras reais, as capas passam a dominar o espaço.

## Organização e atualização na v0.3.0

A varredura local em Rust procura origens adjacentes e percorre recursivamente as pastas monitoradas e as escolhidas para busca. A comparação de arquivos usa BLAKE3. Pastas usam a lista de nomes e a soma dos tamanhos, por isso os resultados são sugestões. A interface mostra uma prévia e pede confirmação. As alterações de organização passam pela fila de escrita, com backup antes de uma transação SQLite.

O leitor trata a roda no painel da página. A lupa reutiliza a imagem já decodificada e acompanha o ponteiro enquanto o botão direito está pressionado. O gesto de zoom ajusta a visualização da obra, mantendo a posição do cursor sobre a página quando os limites de rolagem permitem.

O comando nativo de atualização consulta o manifesto público do repositório. Antes de substituir o executável, o aplicativo confere o endereço da release, a versão oferecida ao usuário e a assinatura com a chave pública incluída na compilação. O perfil continua separado do executável. O verificador de ensaio é compilado apenas com a funcionalidade de validação.
