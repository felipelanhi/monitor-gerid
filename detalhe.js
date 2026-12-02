// Roda na página de detalhe de um requerimento (detalhar_tarefa/...).
// Só trabalha quando a própria extensão abriu esta aba ao gerar a planilha de novidades:
// lê o despacho (abas Comentários/Exigência) e, se o requerimento estiver concluído,
// aciona "Baixar Processo", recebe o PDF em memória (sem salvar no computador),
// localiza o NB e devolve tudo ao background, que salva o arquivo na pasta escolhida.
(async () => {
  if (window.__monitorGeridDetalhe) return;
  window.__monitorGeridDetalhe = true;

  const protocolo = (location.pathname.match(/detalhar_tarefa\/(\d+)/) || [])[1];
  if (!protocolo) return;

  let job;
  try { job = await chrome.runtime.sendMessage({ tipo: 'detalheCarregado', protocolo }); } catch (e) { return; }
  if (!job || !job.ativo) return;

  const dormir = ms => new Promise(r => setTimeout(r, ms));
  async function esperar(cond, ms) {
    const fim = Date.now() + ms;
    while (Date.now() < fim) { const v = cond(); if (v) return v; await dormir(400); }
    return null;
  }

  function textoDoBloco(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const partes = [];
    let n;
    while ((n = w.nextNode())) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t) partes.push(t); }
    return partes.join('\n');
  }

  function lerDespacho() {
    const paineis = [...document.querySelectorAll('[role="tabpanel"]')].filter(p => /exig|coment|despach/i.test(p.id || ''));
    const textos = paineis.map(textoDoBloco)
      .map(t => t.replace(/\n?Voltar\s*$/, '').trim())
      .filter(t => t.replace(/Despachos|Coment[áa]rios|Exig[êe]ncias?|Nenhum[^\n]*/gi, '').replace(/\s+/g, '').length > 20);
    return textos.join('\n\n').slice(0, 12000);
  }

  function paraBase64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(s);
  }

  async function baixarPdf() {
    const botao = await esperar(() => document.getElementById('btn-dt-baixar-processo'), 15000);
    if (!botao) return { erro: 'o botão "Baixar Processo" não apareceu no requerimento' };
    if (botao.disabled) return { erro: 'o botão "Baixar Processo" está desabilitado' };
    const resposta = new Promise(resolve => {
      const ouvir = ev => {
        if (ev.source !== window || !ev.data || !ev.data.monitorGeridPdf) return;
        window.removeEventListener('message', ouvir);
        resolve(ev.data);
      };
      window.addEventListener('message', ouvir);
      setTimeout(() => { window.removeEventListener('message', ouvir); resolve({ erro: 'o Gerid não entregou o PDF em 2 minutos' }); }, 120000);
    });
    document.documentElement.dataset.monitorGeridCaptura = '1';
    try {
      botao.click();
      const r = await resposta;
      if (r.erro) return { erro: r.erro };
      const cab = new Uint8Array(r.buf, 0, Math.min(5, r.buf.byteLength));
      if (String.fromCharCode(...cab) !== '%PDF-') return { erro: 'o arquivo entregue pelo Gerid não é um PDF' };
      return { buf: r.buf, nomeOriginal: r.nome };
    } finally {
      delete document.documentElement.dataset.monitorGeridCaptura;
    }
  }

  const resultado = { protocolo, despacho: '', pdfBase64: '', pdfBytes: 0, nb: '', pdfErro: '' };
  try {
    const pronto = await esperar(() => document.getElementById('detalhamento') || document.getElementById('btn-dt-baixar-processo'), 45000);
    if (!pronto) throw new Error('a página do requerimento não carregou (sessão do Gerid expirada?)');
    await dormir(1500); // dá tempo de os comentários/despachos renderizarem
    resultado.despacho = lerDespacho();
    if (job.baixarPdf) {
      const pdf = await baixarPdf();
      if (pdf.erro) {
        resultado.pdfErro = pdf.erro;
      } else {
        resultado.pdfBytes = pdf.buf.byteLength;
        try { resultado.nb = await monitorGeridNB.localizarNB(new Uint8Array(pdf.buf)); } catch (e) { resultado.nb = ''; }
        resultado.pdfBase64 = paraBase64(pdf.buf);
      }
    }
  } catch (e) {
    resultado.erro = String((e && e.message) || e);
  }
  chrome.runtime.sendMessage({ tipo: 'detalheResultado', resultado });
})();
