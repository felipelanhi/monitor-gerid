// Leitura da tabela "Consultar Requerimentos" do Portal de Atendimento do INSS.
// Só lê o que já está na tela do advogado logado; não faz chamadas próprias à API do INSS.
function geridNormalizar(txt) {
  return (txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function geridSituacaoCodigo(txt) {
  const t = geridNormalizar(txt);
  if (t.includes('EXIG')) return 'EXIGENCIA';
  if (t.includes('CONCLU')) return 'CONCLUIDA';
  if (t.includes('CANCEL')) return 'CANCELADA';
  if (t.includes('ANALISE') || t.includes('PENDENTE')) return 'EM_ANALISE';
  return t.replace(/ /g, '_') || 'DESCONHECIDA';
}

function geridDataISO(txt) {
  const m = (txt || '').match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (!m) return null;
  return m[4] ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00-03:00` : `${m[3]}-${m[2]}-${m[1]}`;
}

function geridLerTabela(doc = document) {
  const COLUNAS = {
    'PROTOCOLO': 'protocolo',
    'SERVICO': 'servico',
    'NOME': 'nome',
    'CPF': 'cpf',
    'PROTOCOLADO EM': 'protocoladoEm',
    'UNIDADE': 'unidade',
    'SITUACAO': 'situacao',
    'ULTIMA ATUALIZACAO': 'ultimaAtualizacao'
  };

  const tabelas = [...doc.querySelectorAll('table')].filter(t => {
    const cab = geridNormalizar(t.querySelector('thead')?.innerText);
    return t.offsetParent !== null && cab.includes('PROTOCOLO') && cab.includes('SITUACAO') && cab.includes('ULTIMA ATUALIZACAO');
  });
  if (!tabelas.length) return { erro: 'Tabela de requerimentos não encontrada. Abra Tarefas > Requerimentos e clique em Buscar.' };
  const tabela = tabelas[0];

  const indices = {};
  [...tabela.querySelectorAll('thead th')].forEach((th, i) => {
    const campo = COLUNAS[geridNormalizar(th.innerText)];
    if (campo) indices[campo] = i;
  });
  if (indices.protocolo === undefined || indices.situacao === undefined) {
    return { erro: 'O layout da tabela do INSS mudou (colunas Protocolo/Situação não encontradas). Verifique se há uma versão nova da extensão no GitHub.' };
  }

  const itens = [];
  for (const tr of tabela.querySelectorAll('tbody tr')) {
    const tds = [...tr.children];
    const val = campo => (indices[campo] !== undefined && tds[indices[campo]]) ? tds[indices[campo]].innerText.replace(/\s+/g, ' ').trim() : '';
    const protocolo = val('protocolo').replace(/\D/g, '');
    if (!protocolo) continue;
    const situacao = val('situacao');
    const ultima = val('ultimaAtualizacao');
    itens.push({
      protocolo,
      servico: val('servico'),
      nome: val('nome'),
      cpf: val('cpf'),
      protocoladoEm: geridDataISO(val('protocoladoEm')),
      unidade: val('unidade'),
      situacao,
      situacaoCodigo: geridSituacaoCodigo(situacao),
      ultimaAtualizacao: geridDataISO(ultima) || ultima,
      link: `https://atendimento.inss.gov.br/tarefas/detalhar_tarefa/${protocolo}`
    });
  }

  // Paginação: "1 - 10 de 367 itens"
  const raiz = tabela.closest('[role=tabpanel]') || doc;
  let pagina = null;
  for (const el of raiz.querySelectorAll('span, div')) {
    if (el.children.length) continue;
    const m = el.textContent.match(/(\d+)\s*-\s*(\d+)\s+de\s+(\d+)\s+itens/);
    if (m) { pagina = { de: +m[1], ate: +m[2], total: +m[3] }; break; }
  }

  const filtroSituacao = doc.querySelector('#filtro-entidade-conveniada-status')?.value || '';
  return { itens, pagina, filtroSituacao };
}
