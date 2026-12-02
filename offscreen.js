// Documento invisível usado só para transformar o arquivo recebido (em base64) num link temporário,
// que o serviço de fundo entrega ao gerenciador de downloads do Chrome. O link é descartado depois.
chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (msg?.alvo !== 'offscreen' || msg.tipo !== 'criarUrl') return false;
  try {
    const s = atob(msg.base64 || '');
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: msg.mime || 'application/octet-stream' }));
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    responder({ url });
  } catch (e) {
    responder({ erro: String(e.message || e) });
  }
  return false;
});
