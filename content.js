// Monitor Gerid – painel flutuante no Portal de Atendimento do INSS.
// Lê a tabela que o próprio usuário abriu na tela, compara com a última planilha (controle guardado só
// neste computador) e gera uma planilha Excel com as novidades. Para os requerimentos que foram concluídos,
// pede ao serviço de fundo que baixe o PDF do processo, renomeado com o nome do segurado e o NB.
// Nada é enviado para fora do computador.
(() => {
  if (window.__monitorGeridCarregado) return;
  window.__monitorGeridCarregado = true;

  const carrinho = new Map(); // protocolo -> item lido nesta sessão
  let ultimaPagina = null;
  let ultimaAssinatura = '';
  let ocupado = false;

  const SITUACOES = { EM_ANALISE: 'Em análise', EXIGENCIA: 'Exigência', CONCLUIDA: 'Concluída', CANCELADA: 'Cancelada' };

  const painel = document.createElement('div');
  painel.id = 'monitor-gerid-painel';
  painel.innerHTML = `
    <div class="mg-topo">
      <strong>Monitor Gerid</strong>
      <button class="mg-min" title="Minimizar">–</button>
    </div>
    <div class="mg-corpo">
      <div class="mg-dica"></div>
      <div class="mg-contagem">Nenhuma página lida ainda.</div>
      <button class="mg-novidades">Baixar planilha de novidades</button>
      <button class="mg-completa mg-sec">Baixar lista completa</button>
      <div class="mg-status"></div>
      <div class="mg-rodape">
        <a href="#" class="mg-limpar">Esvaziar leitura</a> · <a href="#" class="mg-config">Configurações</a>
      </div>
    </div>`;
  const $ = s => painel.querySelector(s);
  const status = t => { $('.mg-status').textContent = t; };

  const caminhoValido = () => location.pathname.replace(/\/+$/, '') === '/tarefas';
  const impressao = item => `${item.situacaoCodigo}|${item.ultimaAtualizacao}`;

  async function getControle() {
    const { controle } = await chrome.storage.local.get('controle');
    return controle || {};
  }

  function dataBR(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return String(iso || '');
    return m[4] ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : `${m[3]}/${m[2]}/${m[1]}`;
  }

  function hoje(sep) {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return sep === '_' ? `${d.getFullYear()}_${p(d.getMonth() + 1)}_${p(d.getDate())}` : `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
  }

  function paraBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(s);
  }

  const CABECALHO = ['Evento', 'Protocolo', 'Segurado', 'CPF', 'Serviço', 'Situação atual', 'Situação anterior',
    'Protocolado em', 'Última atualização', 'Unidade', 'NB', 'PDF do processo', 'Despacho', 'Abrir no Gerid'];
  const LARGURAS = [24, 16, 34, 15, 30, 14, 16, 14, 18, 30, 15, 45, 60, 12];
  const COL_LINK = CABECALHO.length - 1;

  function linha(item, evento, anterior, extra = {}) {
    return [
      evento,
      item.protocolo,
      item.nome,
      item.cpf,
      item.servico,
      item.situacao || SITUACOES[item.situacaoCodigo] || item.situacaoCodigo,
      anterior ? (SITUACOES[anterior] || anterior) : '',
      dataBR(item.protocoladoEm),
      dataBR(item.ultimaAtualizacao),
      item.unidade,
      extra.nb || '',
      extra.pdf || '',
      extra.despacho || '',
      item.link
    ];
  }

  async function salvarPlanilha(nome, linhas) {
    const bytes = monitorXlsx.gerarXlsx(CABECALHO, linhas, {
      aba: `Gerid ${hoje('-')}`, larguras: LARGURAS, colunaLink: COL_LINK, textoLink: 'Abrir'
    });
    const r = await chrome.runtime.sendMessage({ tipo: 'salvarPlanilha', nome, base64: paraBase64(bytes) });
    if (!r || !r.ok) throw new Error(r && r.erro ? r.erro : 'não foi possível salvar a planilha');
    return r.caminho;
  }

  function atualizarContagem() {
    const n = carrinho.size;
    let txt = n ? `${n} requerimento(s) lido(s) nesta sessão.` : 'Nenhuma página lida ainda. Clique em Buscar no portal.';
    if (ultimaPagina && ultimaPagina.ate < ultimaPagina.total) {
      txt += ` Página atual: ${ultimaPagina.de}–${ultimaPagina.ate} de ${ultimaPagina.total}. Escolha 500 em "Linhas por página" (ou avance as páginas) para ler o restante.`;
    } else if (ultimaPagina) {
      txt += ` Todas as ${ultimaPagina.total} linhas do filtro atual foram lidas.`;
    }
    $('.mg-contagem').textContent = txt;
  }

  async function mostrarDica() {
    const { ultimaExportacao } = await chrome.storage.local.get('ultimaExportacao');
    $('.mg-dica').textContent = ultimaExportacao
      ? `Última planilha de novidades: ${dataBR(ultimaExportacao)}. Clique em Buscar, escolha 500 em "Linhas por página" e baixe a planilha.`
      : 'Primeiro uso: clique em Buscar, escolha 500 em "Linhas por página" (rodapé da tabela) e baixe a planilha. A primeira planilha traz todo o acervo como "Novo" e não baixa PDFs.';
  }

  function lerSeMudou() {
    if (!caminhoValido()) return;
    const r = geridLerTabela();
    if (r.erro) return;
    const assinatura = r.itens.map(i => i.protocolo + i.situacaoCodigo + i.ultimaAtualizacao).join(',');
    if (assinatura === ultimaAssinatura) return;
    ultimaAssinatura = assinatura;
    r.itens.forEach(i => carrinho.set(i.protocolo, i));
    ultimaPagina = r.pagina;
    atualizarContagem();
  }

  async function baixarNovidades() {
    if (!carrinho.size) { status('Nada lido ainda. Clique em Buscar no portal primeiro.'); return; }
    const controle = await getControle();
    const primeiraVez = Object.keys(controle).length === 0;
    const config = await chrome.runtime.sendMessage({ tipo: 'config' });

    const novidades = [];
    for (const item of carrinho.values()) {
      const antes = controle[item.protocolo];
      if (!antes) { novidades.push({ item, evento: 'Novo', anterior: null }); continue; }
      if (antes.fp !== impressao(item)) {
        const evento = antes.situacaoCodigo !== item.situacaoCodigo ? 'Mudou de situação' : 'Atualizado (mesma situação)';
        novidades.push({ item, evento, anterior: antes.situacaoCodigo });
      }
    }
    if (!novidades.length) { status(`Sem novidades: ${carrinho.size} lido(s), nada novo desde a última planilha.`); return; }

    // PDFs: só dos que acabaram de ser concluídos (novos ou que mudaram para "Concluída"), e nunca na primeira planilha.
    let resultados = {};
    let adiados = new Set();
    let aviso = '';
    const concluidos = novidades.filter(n => n.item.situacaoCodigo === 'CONCLUIDA' && n.anterior !== 'CONCLUIDA').map(n => n.item);
    if (config.baixarPdfs && !primeiraVez && concluidos.length) {
      status(`Baixando o PDF de ${concluidos.length} processo(s) concluído(s). As abas do Gerid abrem e fecham sozinhas; não feche esta aba.`);
      const r = await chrome.runtime.sendMessage({ tipo: 'processarConcluidos', itens: concluidos.map(i => ({ protocolo: i.protocolo, nome: i.nome })) });
      if (r && r.erroGeral) throw new Error(r.erroGeral);
      resultados = (r && r.resultados) || {};
      adiados = new Set((r && r.adiados) || []);
      aviso = (r && r.aviso) || '';
    }

    const linhas = novidades
      .filter(n => !adiados.has(n.item.protocolo))
      .map(n => {
        const res = resultados[n.item.protocolo];
        const extra = {};
        if (res) {
          extra.nb = res.nb;
          extra.pdf = res.arquivo ? res.arquivo.split('/').pop() : `Não baixado: ${res.erro}`;
          extra.despacho = res.despacho;
        } else if (n.item.situacaoCodigo === 'CONCLUIDA' && n.anterior !== 'CONCLUIDA') {
          extra.pdf = primeiraVez ? 'Não baixado (primeira planilha)' : (config.baixarPdfs ? '' : 'Download de PDFs desligado nas configurações');
        }
        return { l: linha(n.item, n.evento, n.anterior, extra), evento: n.evento, iso: String(n.item.ultimaAtualizacao || '') };
      });

    const peso = { 'Mudou de situação': 0, 'Atualizado (mesma situação)': 1, 'Novo': 2 };
    linhas.sort((a, b) => (peso[a.evento] - peso[b.evento]) || b.iso.localeCompare(a.iso));

    let caminho = '';
    if (linhas.length) {
      status('Gerando a planilha…');
      caminho = await salvarPlanilha(`${hoje('_')}_novidades_gerid.xlsx`, linhas.map(x => x.l));
    }

    // Grava o controle de tudo o que foi lido, menos os que ficaram para o próximo clique.
    const agora = new Date().toISOString();
    for (const item of carrinho.values()) {
      if (adiados.has(item.protocolo)) continue;
      controle[item.protocolo] = { fp: impressao(item), situacaoCodigo: item.situacaoCodigo, vistoEm: agora };
    }
    await chrome.storage.local.set({ controle, ultimaExportacao: agora });

    const pdfs = Object.values(resultados).filter(r => r.arquivo).length;
    const falhas = Object.values(resultados).filter(r => !r.arquivo).length;
    const pasta = caminho.includes('/') ? caminho.slice(0, caminho.lastIndexOf('/')) : '';
    let txt = linhas.length ? `Planilha com ${linhas.length} novidade(s) salva em Downloads${pasta ? '/' + pasta : ''}.` : '';
    if (pdfs) txt += ` ${pdfs} PDF(s) de processo salvo(s) na mesma pasta.`;
    if (falhas) txt += ` ${falhas} PDF(s) não puderam ser baixados (veja a coluna "PDF do processo").`;
    if (aviso) txt += ` Atenção: ${aviso}.`;
    if (adiados.size) txt += ` ${adiados.size} processo(s) concluído(s) ficaram para o próximo clique: clique de novo em "Baixar planilha de novidades".`;
    status(txt.trim());
    mostrarDica();
  }

  async function baixarCompleta() {
    if (!carrinho.size) { status('Nada lido ainda. Clique em Buscar no portal primeiro.'); return; }
    const controle = await getControle();
    const linhas = [...carrinho.values()].map(item => {
      const antes = controle[item.protocolo];
      const evento = !antes ? 'Novo' : (antes.fp !== impressao(item) ? 'Mudou desde a última planilha' : 'Sem mudança');
      return linha(item, evento, antes && antes.situacaoCodigo !== item.situacaoCodigo ? antes.situacaoCodigo : null);
    });
    status('Gerando a planilha…');
    const caminho = await salvarPlanilha(`${hoje('_')}_lista_completa_gerid.xlsx`, linhas);
    status(`Lista completa (${linhas.length} requerimento(s)) salva em Downloads${caminho.includes('/') ? '/' + caminho.slice(0, caminho.lastIndexOf('/')) : ''}. O controle de novidades não foi alterado.`);
  }

  async function executar(fn) {
    if (ocupado) return;
    ocupado = true;
    $('.mg-novidades').disabled = true;
    $('.mg-completa').disabled = true;
    try { await fn(); } catch (e) { status('Erro: ' + (e.message || e)); }
    finally {
      ocupado = false;
      $('.mg-novidades').disabled = false;
      $('.mg-completa').disabled = false;
    }
  }

  chrome.runtime.onMessage.addListener(msg => {
    if (msg?.tipo === 'progresso') status(msg.texto);
  });

  $('.mg-novidades').addEventListener('click', () => executar(baixarNovidades));
  $('.mg-completa').addEventListener('click', () => executar(baixarCompleta));
  $('.mg-limpar').addEventListener('click', e => {
    e.preventDefault();
    carrinho.clear(); ultimaPagina = null; ultimaAssinatura = '';
    status('');
    atualizarContagem();
  });
  $('.mg-config').addEventListener('click', e => {
    e.preventDefault();
    chrome.runtime.sendMessage({ tipo: 'abrirConfig' });
  });
  $('.mg-min').addEventListener('click', () => painel.classList.toggle('mg-minimizado'));

  function ciclo() {
    const deveMostrar = caminhoValido();
    if (deveMostrar && !painel.isConnected) { document.body.appendChild(painel); mostrarDica(); }
    if (!deveMostrar && painel.isConnected) painel.remove();
    lerSeMudou();
  }

  new MutationObserver(() => { clearTimeout(window.__monitorGeridT); window.__monitorGeridT = setTimeout(ciclo, 400); })
    .observe(document.body, { childList: true, subtree: true });
  setInterval(ciclo, 2000);
  ciclo();
})();
