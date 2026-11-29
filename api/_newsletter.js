// Newsletter for the CRM: E-goi client, the e-mail HTML, AI drafts (Claude) and the 14-day calendar.
// Only goes to E-goi list 1 (people who subscribed with consent on the site) — never to prospecting contacts.
// Every e-mail keeps E-goi's «Remover subscrição» link (!remove) and never says grátis/gratuito/sem custo.
const { createHmac } = require('node:crypto');

const LIST = 1, SENDER = 1, EVERY_DAYS = 14;
const FORBIDDEN = /gr[aá]tis|gratuit[oa]s?|sem custo/i;
const MODEL = 'claude-opus-5-5';

// ---- E-goi API v3 (same signing as api/newsletter.js: short-lived HS256 JWT, kid = public key)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'HS256', typ: 'JWT', kid: process.env.EGOI_PUBLIC_KEY })}.${b64({ iat: now, exp: now + 120 })}`;
  return `${body}.${createHmac('sha256', process.env.EGOI_PRIVATE_KEY).update(body).digest('base64url')}`;
}
const egoiReady = () => !!(process.env.EGOI_PUBLIC_KEY && process.env.EGOI_PRIVATE_KEY);
async function egoi(method, path, body) {
  const r = await fetch('https://api.egoiapp.com/' + path, {
    method, signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${token()}`, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!r.ok) throw Object.assign(new Error(`E-goi ${r.status}: ${String(data?.detail || data?.title || text).slice(0, 200)}`), { code: 502 });
  return data;
}
// One campaign = one e-mail. to: 'all' (whole list) or one subscriber's e-mail (welcome / test).
async function sendCampaign({ subject, html, name, to = 'all' }) {
  const { campaign_hash } = await egoi('POST', 'campaigns/email', { list_id: LIST, internal_name: name.slice(0, 60), subject, sender_id: SENDER, content: { type: 'html', body: html } });
  await egoi('POST', `campaigns/email/${campaign_hash}/actions/send`, { list_id: LIST, segments: to === 'all' ? { type: 'none' } : { type: 'contact', data: to } });
  return campaign_hash;
}
// Active subscribers of list 1 (newest pages are enough for the welcome check)
async function subscribers(limit = 100) {
  const out = [];
  for (let offset = 0; offset < 2000; offset += limit) {
    const j = await egoi('GET', `lists/${LIST}/contacts?limit=${limit}&offset=${offset}`);
    out.push(...(j.items || []).map((x) => x.base).filter((b) => b.status === 'active' && b.email));
    if (!j.items || j.items.length < limit) break;
  }
  return out;
}

// ---- e-mail HTML from plain text. Text conventions (also what the AI writes):
//   blank line = new paragraph · "## Título" = heading · "- item" = bullet · "BOTÃO: Texto | https://…" = orange button
//   !fname = subscriber's first name (E-goi fills it). Footer with «Remover subscrição» is always added.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const links = (s) => s.replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#d9590a;">${u.replace(/^https?:\/\//, '')}</a>`).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const F = 'font-family:Arial,Helvetica,sans-serif;color:#050f16;';
function html(subject, text) {
  const blocks = String(text || '').trim().split(/\n\s*\n/).map((b) => {
    const t = b.trim();
    const btn = t.match(/^BOT[ÃA]O:\s*(.+?)\s*\|\s*(https?:\/\/\S+)$/i);
    if (btn) return `<p style="margin:26px 0;"><a href="${btn[2]}" style="display:inline-block;background:#ff5a14;color:#ffffff;${F.replace('color:#050f16;', '')}font-size:15px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:999px;">${esc(btn[1])} →</a></p>`;
    if (/^##\s/.test(t)) return `<h2 style="${F}font-size:20px;line-height:26px;margin:26px 0 10px;">${links(esc(t.replace(/^##\s*/, '')))}</h2>`;
    if (t.split('\n').every((l) => /^[-•]\s/.test(l.trim()))) return `<ul style="${F}font-size:15px;line-height:23px;margin:0 0 16px;padding-left:20px;">${t.split('\n').map((l) => `<li style="margin:0 0 6px;">${links(esc(l.trim().replace(/^[-•]\s*/, '')))}</li>`).join('')}</ul>`;
    return `<p style="${F}font-size:15px;line-height:23px;margin:0 0 16px;">${links(esc(t)).replace(/\n/g, '<br>')}</p>`;
  }).join('\n');
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f2f0ed;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f0ed;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;">
<tr><td style="padding:26px 32px 6px;"><a href="https://destaca.site" style="text-decoration:none;"><img src="https://destaca.site/email-logo.png" width="36" height="36" alt="Destaca" style="vertical-align:middle;border:0;border-radius:8px;"> <span style="${F}font-size:18px;font-weight:700;vertical-align:middle;">Destaca<span style="color:#ff5a14;">.</span></span></a></td></tr>
<tr><td style="padding:14px 32px 18px;">
${blocks}
<p style="${F}font-size:15px;line-height:23px;margin:22px 0 0;">Até breve,<br><b>Equipa Destaca</b><br><a href="https://destaca.site" style="color:#d9590a;">destaca.site</a></p>
</td></tr></table>
<p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#6b7680;margin:16px 0 0;max-width:560px;">Recebes este email porque te inscreveste na newsletter em destaca.site.<br><a href="!remove" style="color:#6b7680;">Remover subscrição</a></p>
</td></tr></table></body></html>`;
}
// preview / test: what a subscriber called «Diogo» would see (E-goi tags filled by hand)
const sample = (h) => h.replace(/!fname/g, 'Diogo').replace(/href="!remove"/g, 'href="#"');

// ---- calendar: one newsletter every 14 days on a Tuesday at 10:00 (Lisbon)
function nextTuesday(fromIso) {
  const d = new Date(`${fromIso}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 2);
  return d.toISOString().slice(0, 10);
}

// ---- AI drafts (Anthropic SDK). Without ANTHROPIC_API_KEY a fixed template is returned to edit by hand.
const aiReady = () => !!process.env.ANTHROPIC_API_KEY;
const ABOUT = `A Destaca (destaca.site) é uma agência portuguesa de sites e SEO para pequenos negócios em Portugal (construção, oficinas, clínicas, lojas, contabilistas, restauração…).
Serviços: Página de apresentação (site à medida) desde 490 €; Melhoramento de site existente 290 €; SEO mensal de 90 a 290 €/mês (SEO local, Google Business Profile, artigos). Consultoria sem compromisso ao site e à presença no Google: https://destaca.site/#consultoria . Ferramenta de análise do site: https://destaca.site`;
const FORMAT = `Formato do texto (texto simples, nada de HTML nem markdown além disto):
- parágrafos separados por uma linha em branco; "## " no início de uma linha = subtítulo; linhas começadas por "- " = lista;
- **negrito** só para 1 ou 2 expressões;
- no máximo um botão, numa linha sozinha: "BOTÃO: Texto do botão | https://destaca.site/#consultoria" (ou outro link de destaca.site);
- começa com "Olá !fname," (o E-goi troca !fname pelo nome do subscritor). Não escrevas despedida nem assinatura (são acrescentadas automaticamente) nem o link de remover subscrição.`;
const RULES = `Regras: português de Portugal (nunca do Brasil), trata o leitor por "tu", tom próximo e prático, sem exageros nem promessas de resultados garantidos.
NUNCA uses as palavras "grátis", "gratuito", "gratuita" nem "sem custo" (filtros de spam); se precisares, diz "sem compromisso" ou "oferecemos".
Não inventes clientes, números, estatísticas nem testemunhos.`;
async function draft(kind, previousSubjects = []) {
  const ask = kind === 'boas_vindas'
    ? `Escreve o email de boas-vindas que recebe quem se acaba de inscrever na newsletter da Destaca. Agradece a inscrição, diz em 2 ou 3 frases o que vai receber (de 15 em 15 dias, dicas práticas para aparecer no Google e ter mais clientes), dá logo uma dica útil e curta, e convida para a consultoria sem compromisso com um botão. 120 a 200 palavras.`
    : `Escreve a próxima edição da newsletter quinzenal da Destaca (dicas para pequenos negócios portugueses terem mais clientes através do Google e do site). Um só tema, útil e concreto (por exemplo: Google Business Profile, avaliações, velocidade do site no telemóvel, fotos, SEO local, época do ano), com 3 a 5 passos que o leitor consegue fazer sozinho, e no fim uma ligação suave aos serviços da Destaca com um botão. 250 a 400 palavras. O assunto tem de ser curto (até 60 caracteres), concreto e sem clickbait.
Edições anteriores (não repitas o tema): ${previousSubjects.length ? previousSubjects.map((s) => `«${s}»`).join(', ') : 'nenhuma ainda'}.`;
  if (!aiReady()) return fallback(kind);
  const Anthropic = require('@anthropic-ai/sdk').default;
  const client = new Anthropic();
  const res = await client.messages.create({
    model: MODEL, max_tokens: 16000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['subject', 'body'], properties: { subject: { type: 'string' }, body: { type: 'string' } } } } },
    system: `${ABOUT}\n\n${RULES}\n\n${FORMAT}\n\nResponde só com o JSON pedido: subject (assunto do email) e body (texto no formato acima).`,
    messages: [{ role: 'user', content: ask }],
  });
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('A IA recusou escrever este rascunho; escreve-o à mão.'), { code: 502 });
  const text = res.content.find((b) => b.type === 'text')?.text || '';
  const j = JSON.parse(text);
  const subject = String(j.subject || '').trim().slice(0, 120), body = String(j.body || '').trim();
  if (!subject || !body || FORBIDDEN.test(subject + body)) return fallback(kind); // never let a spam word through
  return { subject, body, by: 'IA' };
}
function fallback(kind) {
  return kind === 'boas_vindas'
    ? { by: 'modelo', subject: 'Bem-vindo à newsletter da Destaca', body: 'Olá !fname,\n\nObrigado por te inscreveres na newsletter da Destaca.\n\nDe 15 em 15 dias vais receber dicas práticas para o teu negócio aparecer no Google e ganhar mais clientes através do site.\n\nPara começar: confirma que a tua ficha no Google (Google Business Profile) tem o horário certo e fotos recentes. É das coisas que mais pesam quando alguém procura o teu serviço na tua zona.\n\nSe quiseres que olhemos para o teu site e para a tua presença no Google, oferecemos uma consultoria sem compromisso.\n\nBOTÃO: Pedir a consultoria | https://destaca.site/#consultoria' }
    : { by: 'modelo', subject: '(escreve o assunto)', body: 'Olá !fname,\n\n(Escreve aqui o texto desta edição. Parágrafos separados por uma linha em branco, "## " para subtítulos, "- " para listas.)\n\nBOTÃO: Pedir uma consultoria | https://destaca.site/#consultoria' };
}

module.exports = { LIST, EVERY_DAYS, FORBIDDEN, egoiReady, aiReady, sendCampaign, subscribers, html, sample, nextTuesday, draft };
