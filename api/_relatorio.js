// Full SEO report for a lead, as a plain-text email (files starting with _ are not routes on Vercel).
// The CRM calls report() when a «Pedir o relatório completo» request arrives; by hand: node api/_relatorio.js site.pt
const { analyse, analyseExtra, internals: { get, robotsAndSitemap, probes } } = require('./analisar.js');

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
    `ANÁLISE RÁPIDA (${base.checks.length} verificações)`, ...base.checks.map(line), '',
    ...Object.entries(NAMES).flatMap(([k, name]) => { const l = extra.filter((c) => c.cat === k); return l.length ? [name.toUpperCase(), ...l.map(line), ''] : []; }),
    'Se quiserem, tratamos nós destas correções. Basta responder a este email ou ligar para o 928 428 083.', '',
    'Com os melhores cumprimentos,', 'Destaca', 'destaca.site',
  ].join('\n');
  return { host, subject: `Relatório completo do site ${host}`, text, checks: all.length, problems: n('erro') + n('aviso') };
}

module.exports = { report, requestedSite };

if (require.main === module) {
  if (!process.argv[2]) { console.error('Uso: node api/_relatorio.js site.pt'); process.exit(1); }
  report(process.argv[2]).then((r) => console.log(`Assunto: ${r.subject}\n\n${r.text}`))
    .catch((e) => { console.error('Falhou:', e.key || e.message); process.exit(1); });
}
