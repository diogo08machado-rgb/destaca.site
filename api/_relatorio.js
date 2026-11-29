// Full SEO report for a lead (not deployed: files starting with _ are ignored by Vercel).
// Usage: node api/_relatorio.js o-site-do-cliente.pt > relatorio.md
const { analyse, analyseExtra, internals: { get, robotsAndSitemap, probes } } = require('./analisar.js');

const NAMES = { tecnico: 'Técnico', conteudo: 'Conteúdo', velocidade: 'Velocidade', seguranca: 'Segurança', local: 'Presença local e legal', conversao: 'Contactos e conversão', ia: 'Pesquisa com IA (GEO)' };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const MARK = { ok: '✅', aviso: '⚠️', erro: '❌' };

(async () => {
  const input = process.argv[2];
  if (!input) { console.error('Uso: node api/_relatorio.js site.pt'); process.exit(1); }
  const page = await get('https://' + input.replace(/^https?:\/\//i, ''));
  const [{ robots, sitemap }, pr] = await Promise.all([robotsAndSitemap(page.url.origin), probes(page.url)]);
  const base = analyse(page, !!robots, !!sitemap, 'pt');
  const extra = analyseExtra(page, robots, sitemap, pr);
  const all = [...base.checks.map((c) => ({ ...c, cat: 'base' })), ...extra];
  const bad = all.filter((c) => c.status !== 'ok');
  const line = (c) => `- ${MARK[c.status]} **${c.label}**: ${c.detail}${c.fix ? `\n  - Correção: ${c.fix}` : ''}`;
  const out = [
    `# Relatório SEO: ${page.url.hostname}`, '',
    `Analisado em ${new Date().toLocaleDateString('pt-PT')} pela Destaca (destaca.site).`, '',
    `**Nota da análise rápida: ${base.score}/100.** Fizemos ${all.length} verificações e encontrámos ${plural(bad.filter((c) => c.status === 'erro').length, 'problema', 'problemas')} e ${plural(bad.filter((c) => c.status === 'aviso').length, 'ponto a melhorar', 'pontos a melhorar')}.`, '',
    '## Análise rápida (19 verificações)', ...base.checks.map(line), '',
    ...Object.entries(NAMES).flatMap(([k, n]) => { const l = extra.filter((c) => c.cat === k); return l.length ? [`## ${n}`, ...l.map(line), ''] : []; }),
    '---', 'Quer que tratemos destas correções? contacto@destaca.site · 928 428 083',
  ];
  console.log(out.join('\n'));
})().catch((e) => { console.error('Falhou:', e.key || e.message); process.exit(1); });
