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

// ---- e-mail HTML from plain text, in the look of newsletter 1 (dark header, orange hero, cards, past work, dark footer).
// Text conventions (also what the AI writes):
//   "# Título" on the first line = big hero title (else the subject) · "Olá !fname," then the first paragraph = hero intro
//   blank line = new paragraph · "## Título" = section heading · "- item" lines = checklist box · "BOTÃO: Texto | https://…" = button
//   !fname = subscriber's first name (E-goi fills it). Price cards, past work and the footer with «Remover subscrição» are always added.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#d9590a;font-weight:700;">${u.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>`);
const utm = (u, id) => { // only our own links get campaign tags (for Google Analytics)
  if (!/^https:\/\/destaca\.site/.test(u)) return u;
  const [base, hash] = u.split('#');
  return `${base}${base.includes('?') ? '&' : '?'}utm_source=egoi&utm_medium=email&utm_campaign=${id}${hash ? '#' + hash : ''}`;
};
const FONT = "font-family:'Hanken Grotesk',Arial,Helvetica,sans-serif;";
const pill = (text, href, dark) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:999px;background:${dark ? '#050f16' : '#ff7a1f'};">
  <a href="${esc(href)}" style="display:inline-block;padding:16px 30px;font-size:17px;font-weight:700;color:${dark ? '#ffffff' : '#050f16'};text-decoration:none;border-radius:999px;">${esc(text)}</a></td></tr></table>`;
// past work shown two at a time, a different pair each edition
const WORK = [
  ['https://fernandopereiraconstrucoes.pt/', 'fernando-pereira-2.jpg', 'Fernando Pereira', 'Construção civil, Póvoa de Varzim'],
  ['https://pastelariadingdong.com/', 'ding-dong.jpg', 'Pastelaria Ding Dong', 'Pastelaria, Braga'],
  ['https://batonrougeestetica.com/', 'baton-rouge.jpg', 'Baton Rouge', 'Estética, Braga'],
  ['https://www.nksuspension.pt/', 'nk-suspension.jpg', 'NK Suspension', 'Suspensões de motas'],
];
function html(subject, text, { kind = 'periodica', seed = 0, campaign = 'newsletter' } = {}) {
  let paras = String(text || '').trim().split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  let title = subject;
  if (/^#\s/.test(paras[0] || '')) { const first = paras.shift().split('\n'); title = first[0].replace(/^#\s*/, ''); if (first.length > 1) paras.unshift(first.slice(1).join('\n')); }
  let hello = '';
  if (/^ol[áa][\s,!]/i.test(paras[0] || '') && paras[0].length < 60) hello = paras.shift(); // (\b doesn't work after «á»)
  const lede = paras[0] && !/^(##\s|[-•]\s|BOT[ÃA]O:)/i.test(paras[0]) ? paras.shift() : '';
  const preheader = (lede || paras.find((p) => !/^(##|[-•]|BOT)/.test(p)) || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').slice(0, 140);
  let cta = null;
  const sections = paras.map((t) => {
    const btn = t.match(/^BOT[ÃA]O:\s*(.+?)\s*\|\s*(https?:\/\/\S+)$/i);
    if (btn) { cta = cta || [btn[1], btn[2]]; return `<tr><td class="pad" style="padding:6px 36px 26px;">${pill(btn[1], utm(btn[2], campaign))}</td></tr>`; }
    if (/^##\s/.test(t)) return `<tr><td class="pad" style="padding:22px 36px 8px;"><h2 style="margin:0;font-size:24px;line-height:28px;font-weight:600;letter-spacing:-0.5px;">${inline(t.replace(/^##\s*/, ''))}</h2></td></tr>`;
    if (t.split('\n').every((l) => /^[-•\d]+[.)]?\s/.test(l.trim())))
      return `<tr><td class="pad" style="padding:10px 36px 22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f0ed;border-radius:14px;"><tr><td style="padding:22px 24px;">
        ${t.split('\n').map((l, i, a) => `<p style="margin:0 0 ${i === a.length - 1 ? 0 : 12}px;font-size:16px;line-height:24px;"><span style="color:#d9590a;font-weight:700;">&#10003;</span>&nbsp; ${inline(l.trim().replace(/^[-•\d]+[.)]?\s*/, ''))}</p>`).join('')}
      </td></tr></table></td></tr>`;
    return `<tr><td class="pad" style="padding:0 36px 16px;"><p style="margin:0;font-size:16px;line-height:25px;">${inline(t).replace(/\n/g, '<br>')}</p></td></tr>`;
  }).join('\n');
  const heroBtn = cta ? pill(cta[0], utm(cta[1], campaign), true) : pill('Pedir uma consultoria', utm('https://destaca.site/#consultoria', campaign), true);
  const pair = [WORK[seed % WORK.length], WORK[(seed + 1) % WORK.length]];
  const kicker = kind === 'boas_vindas' ? 'Bem-vindo à newsletter' : 'Newsletter Destaca';
  return `<!doctype html>
<html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<title>${esc(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600;700&display=swap" rel="stylesheet">
<style>body{margin:0;padding:0;background:#f2f0ed;}a{color:#050f16;}
@media screen and (max-width:620px){.wrap{width:100%!important;}.pad{padding-left:22px!important;padding-right:22px!important;}.h1{font-size:34px!important;line-height:38px!important;}.col{display:block!important;width:100%!important;padding:0 0 14px!important;}}</style>
</head><body style="margin:0;padding:0;background:#f2f0ed;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f0ed;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;${FONT}color:#050f16;">
  <tr><td class="pad" style="background:#050f16;padding:20px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td valign="middle"><a href="${utm('https://destaca.site/', campaign)}" style="text-decoration:none;color:#ffffff;"><img src="https://destaca.site/email-logo.png" width="40" height="40" alt="destaca.site" style="display:inline-block;vertical-align:middle;width:40px;height:40px;border:0;border-radius:9px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:20px;font-weight:600;letter-spacing:-0.5px;color:#ffffff;">destaca.site</span></a></td>
    <td align="right" valign="middle" style="font-size:13px;color:#a9b4bc;">Sites e SEO</td></tr></table></td></tr>
  <tr><td class="pad" style="background:#ff7a1f;padding:42px 36px 40px;">
    ${hello ? `<p style="margin:0 0 16px;font-size:22px;line-height:28px;font-weight:700;">${inline(hello.replace(/,$/, '!'))}</p>` : ''}
    <p style="margin:0 0 12px;font-size:14px;font-weight:700;">${kicker}</p>
    <h1 class="h1" style="margin:0 0 16px;font-size:42px;line-height:45px;font-weight:600;letter-spacing:-1.5px;">${inline(title)}</h1>
    ${lede ? `<p style="margin:0 0 26px;font-size:18px;line-height:27px;">${inline(lede)}</p>` : ''}
    ${heroBtn}
  </td></tr>
  ${kind === 'boas_vindas' ? `<tr><td style="padding:0;"><img src="https://destaca.site/email/fachada.jpg" width="600" alt="Fachada com dezenas de janelas iguais, onde só um toldo laranja se destaca" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
  <tr><td class="pad" style="padding:12px 36px 0;"><p style="margin:0;font-size:14px;line-height:20px;color:#4a5560;">Num prédio de janelas iguais, só um toldo se destaca. É isso que fazemos pelo teu negócio no Google.</p></td></tr>` : ''}
  <tr><td style="padding:22px 0 0;"></td></tr>
  ${sections}
  <tr><td class="pad" style="background:#050f16;padding:38px 36px;color:#ffffff;">
    <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#ff7a1f;">Precisas de ajuda com isto?</p>
    <h2 style="margin:0 0 10px;font-size:28px;line-height:32px;font-weight:600;letter-spacing:-0.8px;color:#ffffff;">Nós tratamos do teu site e do Google</h2>
    <p style="margin:0 0 22px;font-size:16px;line-height:24px;color:#d5dce1;">Preço fechado, sem surpresas. Valores sem IVA.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td class="col" width="50%" valign="top" style="padding-right:8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border-radius:14px;"><tr><td style="padding:22px;color:#050f16;">
        <p style="margin:0 0 4px;font-size:15px;font-weight:700;">Página de apresentação</p><p style="margin:0 0 12px;font-size:30px;font-weight:700;letter-spacing:-1px;">490 €</p>
        <p style="margin:0 0 6px;font-size:14px;line-height:20px;">&#10003; Design à medida e textos por nós</p><p style="margin:0 0 6px;font-size:14px;line-height:20px;">&#10003; Botões para ligar, WhatsApp e mapa</p><p style="margin:0;font-size:14px;line-height:20px;">&#10003; Alojamento no 1.º ano</p></td></tr></table></td>
      <td class="col" width="50%" valign="top" style="padding-left:8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border-radius:14px;"><tr><td style="padding:22px;color:#050f16;">
        <p style="margin:0 0 4px;font-size:15px;font-weight:700;">SEO Mensal</p><p style="margin:0 0 12px;font-size:30px;font-weight:700;letter-spacing:-1px;">desde 90 €<span style="font-size:15px;font-weight:600;">/mês</span></p>
        <p style="margin:0 0 6px;font-size:14px;line-height:20px;">&#10003; SEO local e Google Business Profile</p><p style="margin:0 0 6px;font-size:14px;line-height:20px;">&#10003; Artigos para o teu site</p><p style="margin:0;font-size:14px;line-height:20px;">&#10003; Sem fidelização</p></td></tr></table></td>
    </tr></table>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;"><tr><td style="border-radius:999px;background:#ff7a1f;"><a href="${utm('https://destaca.site/#precos', campaign)}" style="display:inline-block;padding:15px 28px;font-size:16px;font-weight:700;color:#050f16;text-decoration:none;border-radius:999px;">Ver todos os planos</a></td></tr></table>
  </td></tr>
  <tr><td class="pad" style="padding:36px 36px 8px;">
    <h2 style="margin:0 0 6px;font-size:24px;line-height:28px;font-weight:600;letter-spacing:-0.5px;">Sites que já fizemos</h2>
    <p style="margin:0 0 18px;font-size:15px;line-height:22px;color:#4a5560;">Negócios portugueses que já se destacam. Carrega para ver cada site.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      ${pair.map(([href, img, name, what], i) => `<td class="col" width="50%" valign="top" style="padding:0 ${i ? 0 : 7}px 16px ${i ? 7 : 0}px;"><a href="${href}" style="text-decoration:none;color:#050f16;"><img src="https://destaca.site/email/${img}" width="257" alt="Site da ${esc(name)}" style="display:block;width:100%;height:auto;border-radius:10px;border:1px solid #e3e7ea;"><p style="margin:8px 0 0;font-size:14px;font-weight:700;">${esc(name)}</p><p style="margin:0;font-size:13px;color:#4a5560;">${esc(what)}</p></a></td>`).join('')}
    </tr></table>
  </td></tr>
  <tr><td class="pad" align="center" style="padding:24px 36px 38px;">
    <p style="margin:0 0 6px;font-size:20px;font-weight:700;">Não sabes por onde começar?</p>
    <p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#4a5560;">Pede uma consultoria sem compromisso e dizemos-te o que está a travar novos clientes.</p>
    ${pill('Pedir consultoria', utm('https://destaca.site/#consultoria', campaign))}
  </td></tr>
  <tr><td class="pad" align="center" style="background:#050f16;padding:28px 36px;color:#a9b4bc;font-size:13px;line-height:20px;">
    <p style="margin:0 0 8px;"><b style="color:#ffffff;">Destaca</b> · Sites e SEO para empresas · <a href="mailto:contacto@destaca.site" style="color:#ffffff;">contacto@destaca.site</a></p>
    <p style="margin:0 0 14px;">Recebes este email porque te inscreveste na newsletter da Destaca.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border:1px solid #4a5560;border-radius:999px;"><a href="!remove" style="display:inline-block;padding:9px 20px;font-size:13px;font-weight:600;color:#ffffff;text-decoration:none;">Remover subscrição</a></td></tr></table>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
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
const FORMAT = `Formato do texto (texto simples, nada de HTML nem markdown além disto). O email é paginado automaticamente num design com cabeçalho, bloco laranja de destaque, caixas e cartões de preços:
- 1.ª linha: "# " + título grande e forte para o bloco de destaque (até 8 palavras, sem ponto final);
- linha em branco, depois "Olá !fname," sozinho numa linha (o E-goi troca !fname pelo nome do subscritor);
- linha em branco, depois um parágrafo curto de introdução (1 ou 2 frases) que aparece em destaque e serve de pré-visualização na caixa de entrada;
- depois o conteúdo: parágrafos curtos separados por linha em branco; "## " = subtítulo de secção; os passos/dicas numa lista de linhas começadas por "- " (aparece numa caixa com vistos);
- **negrito** só para 1 ou 2 expressões;
- um botão, numa linha sozinha: "BOTÃO: Texto do botão | https://destaca.site/#consultoria" (ou outro link de destaca.site);
- não escrevas despedida, assinatura, preços, «sites que fizemos» nem o link de remover subscrição: o design já os tem.`;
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
    ? { by: 'modelo', subject: 'Bem-vindo à newsletter da Destaca', body: '# Obrigado por te juntares a nós\n\nOlá !fname,\n\nDe 15 em 15 dias vais receber dicas práticas para o teu negócio aparecer no Google e ganhar mais clientes através do site.\n\n## Para começar já hoje\n\n- Confirma que a tua ficha no Google tem o horário certo\n- Junta fotos recentes do teu espaço e do teu trabalho\n- Responde às avaliações, mesmo às boas\n\nSão das coisas que mais pesam quando alguém procura o teu serviço na tua zona. Se quiseres que olhemos para o teu site e para a tua presença no Google, oferecemos uma consultoria sem compromisso.\n\nBOTÃO: Pedir a consultoria | https://destaca.site/#consultoria' }
    : { by: 'modelo', subject: '(escreve o assunto)', body: '# (escreve o título grande)\n\nOlá !fname,\n\n(Introdução curta: 1 ou 2 frases que aparecem no bloco laranja.)\n\n## (Subtítulo)\n\n(Parágrafos separados por uma linha em branco.)\n\n- (passo 1)\n- (passo 2)\n- (passo 3)\n\nBOTÃO: Pedir uma consultoria | https://destaca.site/#consultoria' };
}

module.exports = { LIST, EVERY_DAYS, FORBIDDEN, egoiReady, aiReady, sendCampaign, subscribers, html, sample, nextTuesday, draft };
