// Localiza o número de benefício (NB) dentro do PDF do processo administrativo gerado pelo Gerid.
// O relatório da tarefa traz, na 1ª página, "NB 2470750770"; a comunicação de decisão traz
// "Numero do Beneficio: 247.075.077 0". Lemos o texto das páginas (streams de conteúdo) sem
// depender de bibliotecas externas e devolvemos o NB no formato XXX.XXX.XXX-X.
(() => {
  function latin(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return s;
  }

  async function inflar(bytes) {
    const ds = new DecompressionStream('deflate');
    const w = ds.writable.getWriter();
    w.write(bytes).catch(() => {});
    w.close().catch(() => {});
    const r = ds.readable.getReader();
    const partes = [];
    try {
      for (;;) { const { done, value } = await r.read(); if (done) break; partes.push(value); }
    } catch (e) { /* dados extras no fim do stream: aproveita o que já foi descompactado */ }
    let n = 0; partes.forEach(p => { n += p.length; });
    const out = new Uint8Array(n); let k = 0;
    partes.forEach(p => { out.set(p, k); k += p.length; });
    return out;
  }

  function desescapar(s) {
    return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (m, c) => {
      if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8));
      return { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] || c;
    });
  }

  function formatar(d) {
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }

  async function textoDoPdf(bytes, limiteStreams = 4000) {
    const raw = latin(bytes);
    const re = /\d+\s+\d+\s+obj\s*<<((?:(?!endobj)[\s\S]){0,2000}?)>>\s*stream(\r\n|\n)/g;
    let m, n = 0, texto = '';
    while ((m = re.exec(raw)) && n < limiteStreams) {
      const dict = m[1];
      const ini = m.index + m[0].length;
      const tam = (dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/) || [])[1];
      const fim = tam ? ini + Number(tam) : raw.indexOf('endstream', ini);
      if (fim < ini) break;
      re.lastIndex = fim;
      if (/\/Subtype\s*\/Image/.test(dict)) continue;
      n++;
      let s;
      if (/FlateDecode/.test(dict)) s = latin(await inflar(bytes.subarray(ini, fim)));
      else if (!/\/Filter/.test(dict)) s = raw.slice(ini, fim);
      else continue;
      if (!/\bBT\b/.test(s)) continue;
      const lits = s.match(/\((?:\\[\s\S]|[^\\)])*\)/g);
      if (lits) texto += lits.map(l => desescapar(l.slice(1, -1))).join(' ') + '\n';
    }
    return texto.replace(/[ \t]+/g, ' ');
  }

  async function localizarNB(bytes) {
    const t = await textoDoPdf(bytes);
    const padroes = [
      /\bNB\s*:?\s*(\d{3})\.?(\d{3})\.?(\d{3})\s*[-.\s]?\s*(\d)(?!\d)/,
      /N[uú]mero\s+do\s+Benef[ií]cio\s*:?\s*(\d{3})\.?\s*(\d{3})\.?\s*(\d{3})\s*[-.\s]?\s*(\d)(?!\d)/i,
      /\bN\.?\s*B\.?\s*:?\s*(\d{3})\.(\d{3})\.(\d{3})-(\d)\b/
    ];
    for (const re of padroes) {
      const m = t.match(re);
      if (m) return formatar(m.slice(1, 5).join(''));
    }
    return '';
  }

  const api = { localizarNB, textoDoPdf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.monitorGeridNB = api;
})();
