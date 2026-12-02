(async () => {
  const el = id => document.getElementById(id);
  const PADRAO = { subpasta: 'Monitor Gerid', baixarPdfs: true };
  const { config } = await chrome.storage.local.get('config');
  const cfg = { ...PADRAO, ...(config || {}) };

  const limpar = s => String(s || '').split(/[\\/]+/).map(p => p.replace(/[<>:"|?*]/g, '').replace(/^\.+/, '').trim())
    .filter(p => p && p !== '..').join('/');
  const atualizarPrevia = () => { el('previa').textContent = (limpar(el('subpasta').value) || '').replace(/\//g, '\\'); };

  el('subpasta').value = cfg.subpasta;
  el('baixarPdfs').checked = cfg.baixarPdfs;
  atualizarPrevia();
  el('subpasta').addEventListener('input', atualizarPrevia);

  el('salvar').onclick = async () => {
    await chrome.storage.local.set({ config: { subpasta: limpar(el('subpasta').value), baixarPdfs: el('baixarPdfs').checked } });
    el('subpasta').value = limpar(el('subpasta').value);
    atualizarPrevia();
    el('msg').textContent = 'Configurações salvas.';
  };

  let confirmar = false;
  el('zerar').onclick = async () => {
    if (!confirmar) { confirmar = true; el('zerar').textContent = 'Clique de novo para confirmar'; return; }
    await chrome.storage.local.remove(['controle', 'ultimaExportacao']);
    confirmar = false;
    el('zerar').textContent = 'Zerar controle';
    el('msg').textContent = 'Controle zerado: a próxima planilha vai trazer todos os requerimentos como novos.';
  };
})();
