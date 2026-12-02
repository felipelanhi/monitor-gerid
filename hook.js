// Roda no "mundo" da própria página do Gerid (MAIN), antes do código do portal.
// Só age quando a extensão liga a captura (data-monitor-gerid-captura="1" no <html>), o que acontece
// apenas nas abas de requerimento que a própria extensão abre durante a sincronização.
// Nesse momento, o PDF gerado pelo botão "Baixar Processo" é entregue à extensão em memória,
// em vez de ser salvo na pasta de downloads. Fora disso, o portal funciona normalmente.
(() => {
  if (window.__monitorGeridHook) return;
  window.__monitorGeridHook = true;

  const ativo = () => document.documentElement && document.documentElement.dataset.monitorGeridCaptura === '1';
  const ehArquivo = h => /^(blob:|data:application\/pdf)/i.test(String(h || ''));

  async function entregar(url, nome) {
    try {
      const buf = await (await fetch(url)).arrayBuffer();
      window.postMessage({ monitorGeridPdf: true, nome: nome || '', buf }, location.origin, [buf]);
    } catch (e) {
      window.postMessage({ monitorGeridPdf: true, erro: String((e && e.message) || e) }, location.origin);
    }
  }

  const clickOriginal = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (ativo() && ehArquivo(this.href)) { entregar(this.href, this.download); return; }
    return clickOriginal.apply(this, arguments);
  };

  const dispatchOriginal = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (ev) {
    if (ativo() && this instanceof HTMLAnchorElement && ev && ev.type === 'click' && ehArquivo(this.href)) {
      entregar(this.href, this.download);
      return true;
    }
    return dispatchOriginal.apply(this, arguments);
  };

  const openOriginal = window.open;
  window.open = function (u) {
    if (ativo() && ehArquivo(u)) { entregar(String(u), ''); return null; }
    return openOriginal.apply(this, arguments);
  };
})();
