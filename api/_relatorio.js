// Full SEO report for a lead: a plain-text email plus a Word file that explains it (files starting with _ are not routes on Vercel).
// The CRM calls report() when a «Pedir o relatório completo» request arrives; by hand: node api/_relatorio.js site.pt
const { analyse, analyseExtra, internals: { get, robotsAndSitemap, probes } } = require('./analisar.js');
const D = require('docx');

const NAMES = { tecnico: 'Técnico', conteudo: 'Conteúdo', velocidade: 'Velocidade', seguranca: 'Segurança', local: 'Presença local e legal', conversao: 'Contactos e conversão', ia: 'Pesquisa com IA (GEO)' };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const MARK = { ok: '✅', aviso: '⚠️', erro: '❌' };

// The site named in the form text of «Pedir o relatório completo» (pt/en/de/es, see extraSummary in assets/js), or null.
const requestedSite = (text) => /(?:relat[óo]rio completo|full report|vollst[äa]ndigen Bericht|informe completo)[\s\S]{0,80}?\s(?:para|for|f[üu]r)\s+(\S+?)\s+\(/i.exec(text || '')?.[1] || null;

async function report(site) {
  const page = await get('https://' + String(site).replace(/^https?:\/\//i, '').replace(/\/+$/, ''));
  const [{ robots, sitemap }, pr] = await Promise.all([robotsAndSitemap(page.url.origin), probes(page.url)]);
  const base = analyse(page, !!robots, !!sitemap, 'pt');
  const extra = analyseExtra(page, robots, sitemap, pr);
  const all = [...base.checks, ...extra];
  const n = (s) => all.filter((c) => c.status === s).length;
  const line = (c) => `${MARK[c.status]} ${c.label}: ${c.detail}${c.fix && c.status !== 'ok' ? `\n   Correção: ${c.fix}` : ''}`;
  const host = page.url.hostname;
  const text = [
    'Olá,', '',
    `Obrigado pelo pedido. Segue o relatório completo da análise ao site ${host}, feito a ${new Date().toLocaleDateString('pt-PT', { timeZone: 'Europe/Lisbon' })}.`, '',
    `Nota da análise rápida: ${base.score}/100. Fizemos ${all.length} verificações e encontrámos ${plural(n('erro'), 'problema', 'problemas')} e ${plural(n('aviso'), 'ponto a melhorar', 'pontos a melhorar')}. Em cada ponto a corrigir está a forma de o resolver.`, '',
    'Em anexo vai o mesmo relatório em Word, com a explicação de cada área em linguagem simples e o que corrigir primeiro.', '',
    `ANÁLISE RÁPIDA (${base.checks.length} verificações)`, ...base.checks.map(line), '',
    ...Object.entries(NAMES).flatMap(([k, name]) => { const l = extra.filter((c) => c.cat === k); return l.length ? [name.toUpperCase(), ...l.map(line), ''] : []; }),
    'Se quiserem, tratamos nós destas correções. Basta responder a este email ou ligar para o 928 428 083.', '',
    'Com os melhores cumprimentos,', 'Destaca', 'destaca.site',
  ].join('\n');
  const docx = await word({ host, score: base.score, base: base.checks, extra, all });
  return { host, subject: `Relatório completo do site ${host}`, text, docx, filename: `Relatorio-SEO-${host}.docx`, checks: all.length, problems: n('erro') + n('aviso') };
}

// Why each area matters, in plain words for the owner of the site (not for a developer).
const WHY = {
  base: 'São os pontos que o Google vê primeiro quando visita o site: se a página abre em segurança, como se chama nos resultados de pesquisa, se tem um título claro e se está preparada para telemóvel. Quando algum falha, o site aparece pior no Google ou nem aparece.',
  tecnico: 'É a parte que não se vê, mas que diz ao Google que páginas existem e como as deve ler: o mapa do site, as regras para os robôs de pesquisa e os endereços certos. Erros aqui fazem com que páginas fiquem de fora dos resultados.',
  conteudo: 'É o que está escrito no site. O Google precisa de texto claro para perceber o que a empresa faz e onde. Títulos repetidos, pouco texto ou palavras importantes em falta fazem o site perder para a concorrência.',
  velocidade: 'Um site lento faz as pessoas desistirem antes de o ver, sobretudo no telemóvel, e o Google prefere mostrar sites rápidos.',
  seguranca: 'Protege quem visita o site e a reputação da empresa. Os navegadores avisam os visitantes quando um site não é seguro, e isso afasta clientes.',
  local: 'Ajuda a aparecer a quem procura na sua zona (por exemplo, «serviço + cidade») e cumpre o que a lei pede a um site de empresa em Portugal, como o livro de reclamações e a política de privacidade.',
  conversao: 'Mede se é fácil a um visitante tornar-se cliente: encontrar o telefone, o email, a morada ou um botão para pedir orçamento.',
  ia: 'Cada vez mais pessoas perguntam ao ChatGPT, ao Gemini ou à pesquisa com IA da Google qual a empresa a escolher. Estes pontos ajudam essas ferramentas a perceber o seu site e a recomendá-lo.',
};
const ORANGE = 'FF7A1F', DARK = '050F16', GREY = '4A5560';
const ST = { erro: ['Problema', 'C62828'], aviso: ['A melhorar', 'B26A00'], ok: ['Está bem', '2E7D32'] };
const P = (text, o = {}) => new D.Paragraph({ spacing: { after: 120 }, ...o, children: [].concat(text).map((t) => typeof t === 'string' ? new D.TextRun({ text: t, color: o.color }) : t) });
const H = (text, level = 1) => new D.Paragraph({ heading: level === 1 ? D.HeadingLevel.HEADING_1 : D.HeadingLevel.HEADING_2, spacing: { before: 280, after: 120 }, children: [new D.TextRun({ text, bold: true, color: level === 1 ? DARK : ORANGE, size: level === 1 ? 32 : 26 })] });
const cell = (children, o = {}) => new D.TableCell({ margins: { top: 80, bottom: 80, left: 100, right: 100 }, ...o, children: [].concat(children).map((c) => typeof c === 'string' ? P(c, { spacing: { after: 0 } }) : c) });
const status = (c) => new D.Paragraph({ children: [new D.TextRun({ text: ST[c.status][0], bold: true, color: ST[c.status][1] })] });
function table(rows, head) {
  const w = [22, 18, 30, 30];
  return new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: [
    new D.TableRow({ tableHeader: true, children: head.map((h, i) => cell(new D.Paragraph({ children: [new D.TextRun({ text: h, bold: true, color: 'FFFFFF' })] }), { width: { size: w[i], type: D.WidthType.PERCENTAGE }, shading: { type: D.ShadingType.CLEAR, fill: DARK } })) }),
    ...rows.map((c) => new D.TableRow({ children: [cell(new D.Paragraph({ children: [new D.TextRun({ text: c.label, bold: true })] })), cell(status(c)), cell(c.detail || ''), cell(c.status === 'ok' ? '—' : c.fix || '')] })),
  ] });
}

// The Word file: summary, how to read it, what to fix first, then every area with why it matters.
async function word({ host, score, base, extra, all }) {
  const bad = all.filter((c) => c.status !== 'ok').sort((a, b) => (a.status === 'erro' ? 0 : 1) - (b.status === 'erro' ? 0 : 1));
  const count = (s) => all.filter((c) => c.status === s).length;
  const date = new Date().toLocaleDateString('pt-PT', { timeZone: 'Europe/Lisbon' });
  const areas = [['base', `Análise rápida (${base.length} verificações)`, base], ...Object.entries(NAMES).map(([k, n]) => [k, n, extra.filter((c) => c.cat === k)]).filter(([, , l]) => l.length)];
  const head = ['Verificação', 'Estado', 'O que encontrámos', 'Como corrigir'];
  const doc = new D.Document({
    creator: 'Destaca', title: `Relatório SEO: ${host}`,
    styles: { default: { document: { run: { font: 'Calibri', size: 21, color: '1F2A33' } } } },
    sections: [{
      properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } },
      footers: { default: new D.Footer({ children: [P([new D.TextRun({ text: 'Destaca · destaca.site · contacto@destaca.site · 928 428 083', color: GREY, size: 16 })], { alignment: D.AlignmentType.CENTER })] }) },
      children: [
        P([new D.TextRun({ text: 'DESTACA', bold: true, color: ORANGE, size: 22 }), new D.TextRun({ text: '  ·  Relatório SEO completo', color: GREY, size: 22 })]),
        new D.Paragraph({ spacing: { before: 200, after: 80 }, children: [new D.TextRun({ text: host, bold: true, size: 52, color: DARK })] }),
        P(`Análise feita a ${date}`, { color: GREY }),
        new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: [new D.TableRow({ children: [
          [`${score}/100`, 'nota da análise rápida'], [String(all.length), 'verificações'], [String(count('erro')), 'problemas'], [String(count('aviso')), 'pontos a melhorar'],
        ].map(([big, small]) => cell([new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: big, bold: true, size: 36, color: ORANGE })] }), new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: [new D.TextRun({ text: small, color: GREY, size: 18 })] })], { shading: { type: D.ShadingType.CLEAR, fill: 'F2F0ED' } })) })] }),
        H('Como ler este relatório'),
        P('Analisámos o site da mesma forma que o Google e as ferramentas de pesquisa com IA o veem. Cada verificação tem um de três estados:'),
        ...Object.values(ST).map(([t, col], i) => P([new D.TextRun({ text: t + ': ', bold: true, color: col }), new D.TextRun(['impede ou prejudica claramente o site de aparecer ou de converter visitantes em clientes. Convém corrigir primeiro.', 'não impede, mas está a fazer o site perder posições ou clientes. Vale a pena tratar a seguir.', 'está como deve estar. Não é preciso mexer.'][i])], { bullet: { level: 0 } })),
        P('A nota de 0 a 100 diz respeito às verificações da análise rápida, as mesmas que se veem em destaca.site. As restantes verificações aprofundam cada área.'),
        H('O que corrigir primeiro'),
        bad.length ? table(bad, head) : P('Não encontrámos problemas nem pontos a melhorar. O site está em muito boa forma.'),
        ...areas.flatMap(([k, name, list]) => [H(name), P(WHY[k], { color: GREY }), table(list, head)]),
        H('Próximos passos'),
        P('Algumas correções são simples e podem ser feitas por quem gere o site. Outras exigem mexer no código ou no alojamento.'),
        P([new D.TextRun('Se preferir que tratemos nós de tudo, o '), new D.TextRun({ text: 'Melhoramento', bold: true }), new D.TextRun(' custa 290 € (sem IVA): corrigimos os pontos deste relatório e enviamos um relatório antes e depois para ver a diferença.')]),
        P('Basta responder ao email ou ligar para o 928 428 083. Temos todo o gosto em explicar qualquer ponto.'),
      ],
    }],
  });
  return D.Packer.toBuffer(doc);
}

module.exports = { report, requestedSite };

if (require.main === module) {
  if (!process.argv[2]) { console.error('Uso: node api/_relatorio.js site.pt'); process.exit(1); }
  report(process.argv[2]).then((r) => { require('fs').writeFileSync(r.filename, r.docx); console.log(`Assunto: ${r.subject}\n\n${r.text}\n\n(Word guardado em ${r.filename})`); })
    .catch((e) => { console.error('Falhou:', e.key || e.message); process.exit(1); });
}
