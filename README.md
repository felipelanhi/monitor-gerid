# Monitor Gerid – novidades em planilha

Extensão gratuita para o Google Chrome que acompanha os requerimentos do **Portal de Atendimento do INSS (Gerid)** e, com um clique, entrega duas coisas: uma **planilha Excel só com o que é novo ou mudou de situação** desde a última consulta, e o **PDF do processo de cada requerimento concluído**, já renomeado com o nome do segurado e o número do benefício (NB). Foi pensada para advogados e escritórios previdenciários que querem parar de conferir protocolo por protocolo e não usam automações.

Desenvolvida e distribuída gratuitamente por **Lanhi Advogados** (Capinzal/SC).

## O que ela faz

Quando você abre a tela de requerimentos do Gerid, aparece um pequeno painel no canto da página. A extensão lê a tabela que já está na sua tela e guarda, no próprio computador, a situação e a data da última atualização de cada protocolo. Na próxima vez, ao clicar em **Baixar planilha de novidades**, ela compara com a leitura anterior e faz o seguinte:

1. Gera a planilha `aaaa_mm_dd_novidades_gerid.xlsx` com os requerimentos que entraram na lista e os que mudaram de situação (por exemplo, de "Em análise" para "Exigência", ou de "Exigência" para "Concluída").
2. Para cada requerimento que acabou de ser **concluído**, abre o requerimento numa aba que fecha sozinha, aciona o botão "Baixar Processo" do próprio Gerid e salva o PDF como `NOME DO SEGURADO - NB 000.000.000-0.pdf`. O NB é lido de dentro do PDF; se não for encontrado, o arquivo leva o número do protocolo no lugar.
3. Copia para a planilha o texto do despacho dos processos concluídos e o nome do PDF salvo.

As colunas da planilha são: Evento, Protocolo, Segurado, CPF, Serviço, Situação atual, Situação anterior, Protocolado em, Última atualização, Unidade, NB, PDF do processo, Despacho e um link para abrir o requerimento no Gerid. A planilha abre direto no Excel, no LibreOffice e no Google Planilhas, com filtro e cabeçalho fixo.

Há também o botão **Baixar lista completa**, que exporta todos os requerimentos lidos sem mexer no controle de novidades.

## Onde os arquivos são salvos

A planilha e os PDFs vão para uma subpasta dentro da pasta de **Downloads** do Chrome, por padrão `Downloads\Monitor Gerid`. Você escolhe o nome da subpasta nas configurações da extensão (clique no ícone da extensão ou no link "Configurações" do painel). Por segurança, o Chrome só deixa extensões salvarem dentro da pasta de Downloads; se quiser os arquivos em outro lugar, mude a pasta de downloads do próprio Chrome em **Configurações → Downloads → Local**.

Nas configurações também dá para desligar o download dos PDFs, se você quiser só a planilha.

## Privacidade

Nada sai do seu computador. A extensão não envia dados para nenhum servidor, nem para o Lanhi Advogados nem para terceiros. Ela só lê as telas que você mesmo abre, com o seu próprio login no Gerid, guarda o controle no armazenamento local do Chrome e salva os arquivos na sua pasta de Downloads. Ela não acessa a API do INSS por conta própria, não resolve captcha e não guarda senhas.

Permissões usadas: `storage` (guardar o controle de novidades e as configurações), `downloads` (salvar a planilha e os PDFs na subpasta escolhida) e `offscreen` (montar o arquivo antes de salvar). Ela só roda no endereço `atendimento.inss.gov.br`.

## Como instalar

1. Baixe o arquivo `monitor-gerid.zip` na página de **Releases** deste repositório (ou clique em **Code → Download ZIP**) e descompacte numa pasta fixa do computador, por exemplo `Documentos\Monitor Gerid`. Não apague essa pasta depois.
2. No Chrome, abra `chrome://extensions`.
3. Ligue o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e escolha a pasta descompactada (a que contém o arquivo `manifest.json`).
5. A página de configurações abre sozinha. Confira o nome da subpasta e clique em Salvar.

Para atualizar, baixe a versão nova, substitua os arquivos **na mesma pasta** e clique no ícone de recarregar da extensão em `chrome://extensions`. Assim o controle de novidades e as configurações são mantidos.

## Como usar no dia a dia

1. Entre no Portal de Atendimento do INSS com o seu login e abra **Tarefas → Requerimentos**.
2. Clique em **Buscar**.
3. No rodapé da tabela, em **Linhas por página**, escolha **500**, para a extensão ler todos os requerimentos de uma vez. O painel avisa se ainda faltar alguma página.
4. Clique em **Baixar planilha de novidades** e aguarde: se houver processos concluídos, as abas do Gerid abrem e fecham sozinhas enquanto os PDFs são baixados. Não feche a aba do Gerid nesse meio-tempo.

Na primeira vez, todos os requerimentos aparecem como "Novo" e nenhum PDF é baixado: essa primeira planilha é o retrato do seu acervo. A partir da segunda, só vêm as novidades e os PDFs dos processos que acabaram de ser concluídos. Para não sobrecarregar o Gerid, a extensão baixa até 30 processos por clique; se houver mais, o painel avisa e é só clicar de novo.

## Limitações

A extensão depende do layout das telas do Gerid. Se o INSS mudar a tabela ou o botão "Baixar Processo", ela pode parar de funcionar até sair uma versão nova aqui no GitHub. Se a sessão do Gerid expirar no meio do processo, os PDFs que faltaram ficam para o próximo clique. O controle de novidades fica em cada computador; se mais de uma pessoa for usar, combinem quem gera a planilha em cada dia.

Este projeto não tem vínculo com o INSS nem com o Governo Federal. Use sempre o seu próprio acesso ao Gerid.

## Licença

Código aberto, sob a licença MIT (veja o arquivo `LICENSE`). Pode usar, copiar e adaptar à vontade.
