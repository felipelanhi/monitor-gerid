// Monitor Gerid – serviço de fundo.
// Abre, em abas que fecham sozinhas, os requerimentos concluídos para baixar o PDF do processo,
// e salva os arquivos (PDFs e planilha) na subpasta escolhida dentro da pasta de Downloads do Chrome.
// Nada é enviado para fora do computador.

const PADRAO = { subpasta: 'Monitor Gerid', baixarPdfs: true };

async function getConfig() {
  const { config } = await chrome.storage.local.get('config');
  return { ...PADRAO, ...(config || {}) };
}

// O Chrome só permite que extensões salvem dentro da pasta de Downloads; aqui limpamos o nome da subpasta.
function limparSubpasta(s) {
  return String(s || '')
    .split(/[\\/]+/)
    .map(p => p.replace(/[<>:"|?*\u0000-\u001F]/g, '').replace(/^\.+/, '').trim())
    .filter(p => p && p !== '.' && p !== '..')
    .join('/');
}

function limparNomeArquivo(s) {
  return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
}

function caminhoFinal(subpasta, nome) {
  const pasta = limparSubpasta(subpasta);
  const arq = limparNomeArquivo(nome);
  return pasta ? `${pasta}/${arq}` : arq;
}

// ---------- Salvar arquivos (via documento "offscreen", que cria o link temporário do arquivo) ----------
async function garantirOffscreen() {
  try {
    if (chrome.runtime.getContexts) {
      const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
      if (ctx.length) return;
    }
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Montar o arquivo (PDF ou planilha) para salvar na pasta de Downloads.'
    });
  } catch (e) {
    if (!/single offscreen|already/i.test(String(e && e.message))) throw e;
  }
}

async function salvarArquivo(base64, mime, subpasta, nome) {
  await garantirOffscreen();
  const r = await chrome.runtime.sendMessage({ alvo: 'offscreen', tipo: 'criarUrl', base64, mime });
  if (!r || !r.url) throw new Error('não foi possível preparar o arquivo para salvar');
  const caminho = caminhoFinal(subpasta, nome);
  await chrome.downloads.download({ url: r.url, filename: caminho, saveAs: false, conflictAction: 'uniquify' });
  return caminho;
}

// ---------- Abrir o requerimento no Gerid (aba em segundo plano) ----------
const trabalhos = new Map(); // tabId -> { protocolo, baixarPdf, fim }

function abrirDetalhe(protocolo, baixarPdf) {
  return new Promise(resolve => {
    let tabId = null;
    let encerrado = false;
    const fim = resultado => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(relogio);
      if (tabId != null) { trabalhos.delete(tabId); chrome.tabs.remove(tabId).catch(() => {}); }
      resolve(resultado || {});
    };
    const relogio = setTimeout(() => fim({ erro: 'tempo esgotado: o requerimento não abriu no Gerid (a sessão pode ter expirado)', sessao: true }), 170000);
    chrome.tabs.create({ url: `https://atendimento.inss.gov.br/tarefas/detalhar_tarefa/${protocolo}`, active: false })
      .then(tab => { tabId = tab.id; trabalhos.set(tabId, { protocolo, baixarPdf, fim }); })
      .catch(e => fim({ erro: 'não foi possível abrir a aba do requerimento: ' + e.message }));
  });
}

function nomeDoPdf(item, nb) {
  const nome = String(item.nome || 'SEGURADO').toUpperCase().replace(/\s+/g, ' ').trim();
  return nb ? `${nome} - NB ${nb}.pdf` : `${nome} - PROTOCOLO ${item.protocolo}.pdf`;
}

const LIMITE_POR_CLIQUE = 30;

// Recebe os requerimentos concluídos da planilha de novidades, baixa o PDF de cada um e devolve
// o NB, o nome do arquivo salvo e o texto do despacho (ou o motivo de não ter conseguido).
async function processarConcluidos(itens, origemTabId) {
  const config = await getConfig();
  const progresso = texto => {
    if (origemTabId != null) chrome.tabs.sendMessage(origemTabId, { tipo: 'progresso', texto }).catch(() => {});
  };
  const manterVivo = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  const resultados = {};
  const adiados = [];
  let aviso = '';
  try {
    const lista = itens.slice(0, LIMITE_POR_CLIQUE);
    itens.slice(LIMITE_POR_CLIQUE).forEach(i => adiados.push(i.protocolo));
    for (let k = 0; k < lista.length; k++) {
      const item = lista[k];
      if (aviso) { adiados.push(item.protocolo); continue; }
      progresso(`Baixando o processo ${k + 1} de ${lista.length} (${item.nome})…`);
      const r = await abrirDetalhe(item.protocolo, true);
      if (r.erro && (r.sessao || /não carregou/.test(r.erro))) { aviso = r.erro; adiados.push(item.protocolo); continue; }
      const res = { nb: r.nb || '', arquivo: '', erro: '', despacho: r.despacho || '' };
      if (r.pdfBase64) {
        try {
          res.arquivo = await salvarArquivo(r.pdfBase64, 'application/pdf', config.subpasta, nomeDoPdf(item, r.nb));
        } catch (e) {
          res.erro = 'não foi possível salvar o PDF: ' + (e.message || e);
        }
      } else {
        res.erro = r.pdfErro || r.erro || 'o Gerid não entregou o PDF';
      }
      resultados[item.protocolo] = res;
    }
  } finally {
    clearInterval(manterVivo);
  }
  return { resultados, adiados, aviso };
}

// ---------- Mensagens ----------
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (msg?.alvo === 'offscreen') return false; // mensagem destinada ao documento offscreen
  if (msg?.tipo === 'abrirConfig') {
    chrome.runtime.openOptionsPage();
    return false;
  }
  if (msg?.tipo === 'config') {
    getConfig().then(responder);
    return true;
  }
  if (msg?.tipo === 'processarConcluidos') {
    processarConcluidos(msg.itens || [], sender?.tab?.id).then(responder).catch(e => responder({ erroGeral: String(e.message || e) }));
    return true;
  }
  if (msg?.tipo === 'salvarPlanilha') {
    getConfig()
      .then(c => salvarArquivo(msg.base64, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', c.subpasta, msg.nome))
      .then(caminho => responder({ ok: true, caminho }))
      .catch(e => responder({ ok: false, erro: String(e.message || e) }));
    return true;
  }
  if (msg?.tipo === 'detalheCarregado') {
    const t = trabalhos.get(sender?.tab?.id);
    responder(t && t.protocolo === msg.protocolo ? { ativo: true, baixarPdf: t.baixarPdf } : { ativo: false });
    return false;
  }
  if (msg?.tipo === 'detalheResultado') {
    const t = trabalhos.get(sender?.tab?.id);
    if (t) t.fim(msg.resultado);
    return false;
  }
  return false;
});

chrome.runtime.onInstalled.addListener(d => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
