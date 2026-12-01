// Self-check: node api/_crm.test.js
const assert = require('node:assert');
const { nextStage, keyOf } = require('./crm.js');

assert.strictEqual(nextStage('lead', 'email_out', ''), 'contactado');
assert.strictEqual(nextStage('lead', 'rascunho', ''), 'lead');
assert.strictEqual(nextStage('contactado', 'email_in', 'Obrigado, enviem proposta'), 'respondeu');
assert.strictEqual(nextStage('contactado', 'email_in', '  REMOVER por favor'), 'nao_contactar');
assert.strictEqual(nextStage('nao_contactar', 'email_in', 'olá'), 'nao_contactar');
assert.strictEqual(nextStage('respondeu', 'proposta', ''), 'proposta');
assert.strictEqual(nextStage('cliente', 'email_in', 'REMOVER'), 'cliente');
assert.strictEqual(keyOf({ domain: 'www.Exemplo.pt' }), 'exemplo.pt');
assert.strictEqual(keyOf({ phone: '351 965 337 578' }), 'tel:965337578');
assert.strictEqual(keyOf({ phone: '965337578' }), 'tel:965337578');
assert.strictEqual(keyOf({ name: ' Casa X ' }), 'nome:casa x');
console.log('crm ok');

// TOTP against the RFC 6238 test vector (SHA-1, secret "12345678901234567890", T=59 s -> 94287082, last 6 digits)
const { totp, checkTotp, hashPassword, checkPassword } = require('./crm.js');
const rfc = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
assert.strictEqual(totp(rfc, 1), '287082');
assert.strictEqual(checkTotp(rfc, '287082', 0, 59000), 1);
assert.strictEqual(checkTotp(rfc, '287082', 1, 59000), 0, 'a code works only once');
assert.strictEqual(checkTotp(rfc, '000000', 0, 59000), 0);
const h = hashPassword('uma-palavra-passe-longa');
assert.ok(checkPassword('uma-palavra-passe-longa', h));
assert.ok(!checkPassword('errada', h));
assert.ok(!checkPassword('x', undefined));
console.log('auth ok');

const mail = require('./_mail.js');
assert.strictEqual(mail.trimQuoted('Obrigado, enviem proposta.\n\nEm qua., 5/11/2026 às 09:54, Destaca escreveu:\n> Olá'), 'Obrigado, enviem proposta.');
assert.strictEqual(mail.trimQuoted('REMOVER\n\nDe: contacto primario <contacto@destaca.site>\nEnviada: 30 de outubro'), 'REMOVER');
assert.deepStrictEqual(mail.formLead('Nome: Joana Silva\nEmail: joana@empresa.pt\nMensagem: quero site'), { email: 'joana@empresa.pt', name: 'Joana Silva' });
assert.ok(mail.AUTO.test('Resposta automática: Re: Sobre o site'));
assert.ok(mail.AUTO.test('«e-mail automático» ') && !mail.AUTO.test('Re: Sobre o site sameiro.com'));
console.log('mail ok');

// scheduling: 2030-01-04 is a Friday
const { plan } = require('./crm.js');
const slots = [{ time: '14:00', count: 5 }, { time: '09:00', count: 5 }];
const p10 = plan(10, { start_date: '2030-01-04', slots, gap: [2, 5] });
assert.deepStrictEqual(p10.map((x) => `${x.date} ${x.time}`), [...Array(5).fill('2030-01-04 09:00'), ...Array(5).fill('2030-01-04 14:00')]);
assert.ok(p10[1].secs >= 120 && p10[1].secs <= 300, 'emails a few minutes apart');
const p12 = plan(12, { start_date: '2030-01-04', slots });
assert.strictEqual(p12[10].date, '2030-01-07', 'weekend skipped');
assert.strictEqual(plan(12, { start_date: '2030-01-04', slots, weekdays_only: false })[10].date, '2030-01-05');
assert.throws(() => plan(3, { start_date: '2030-01-04', slots: [] }));
console.log('schedule ok');

const built = mail.build('Olá,\n\nVejam https://destaca.site/#consultoria.\n\nCom os melhores cumprimentos,\n\n—\nAviso REMOVER <teste>');
assert.ok(built.html.includes('<a href="https://destaca.site/#consultoria"'), 'link clickable, without the final dot');
assert.ok(built.html.includes('Equipa Destaca') && built.html.includes('font-size:12px'), 'signature and small footer');
assert.ok(built.html.includes('&lt;teste&gt;'), 'text is escaped');
assert.ok(built.text.indexOf('Equipa Destaca') < built.text.indexOf('Aviso REMOVER'), 'signature before footer');
console.log('preview ok');

// Web Push: the derived VAPID key and the payload encryption work against a fake phone subscription
{
  process.env.DATABASE_URL ||= 'postgres://teste';
  const webpush = require('web-push'), { createECDH, randomBytes } = require('node:crypto');
  const crmPush = require('./crm.js');
  const pub = crmPush.vapid();
  assert.strictEqual(Buffer.from(pub, 'base64url').length, 65, 'uncompressed P-256 public key');
  const phone = createECDH('prime256v1'); phone.generateKeys();
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/teste', keys: { p256dh: phone.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } };
  const req = webpush.generateRequestDetails(sub, JSON.stringify({ title: 't', body: 'b' }));
  assert.ok(req.headers.Authorization.startsWith('vapid t='), 'VAPID header');
  assert.strictEqual(req.headers['Content-Encoding'], 'aes128gcm');
  console.log('push ok');
}

// Newsletter: the HTML keeps E-goi's unsubscribe link, renders headings/lists/button, and spam words are caught
{
  const nl = require('./_newsletter.js');
  const h = nl.html('Assunto', 'Olá !fname,\n\nTexto com https://destaca.site.\n\n## Passos\n\n- um\n- dois\n\nBOTÃO: Pedir | https://destaca.site/#consultoria');
  assert.ok(h.includes('href="!remove"') && h.includes('Remover subscrição'), 'unsubscribe link');
  assert.ok(h.includes('<h2') && h.includes('&#10003;</span>&nbsp; um') && h.includes('>Pedir</a>'), 'blocks');
  assert.ok(h.includes('utm_campaign=newsletter#consultoria'), 'utm before the hash');
  assert.ok(nl.sample(h).includes('Olá Diogo') && !nl.sample(h).includes('!remove'), 'sample fills tags');
  assert.ok(nl.FORBIDDEN.test('oferta grátis') && nl.FORBIDDEN.test('serviço gratuito') && !nl.FORBIDDEN.test('sem compromisso'));
  assert.strictEqual(nl.nextTuesday('2026-11-29'), '2026-12-01');
  console.log('newsletter ok');
}

// Full SEO report request from the site form: the site comes out of every language's text, other forms are ignored
{
  const { requestedSite } = require('./_relatorio.js');
  assert.strictEqual(requestedSite('Mensagem: Quero o relatório completo das 50 verificações para https://exemplo.pt/ (7 pontos encontrados).'), 'https://exemplo.pt/');
  assert.strictEqual(requestedSite("I'd like the full report of the 50 checks for loja.com (2 issues found)."), 'loja.com');
  assert.strictEqual(requestedSite('Quiero el informe completo de las 50 comprobaciones para a.es (0 puntos encontrados).'), 'a.es');
  assert.strictEqual(requestedSite('Olá, quero um site novo para a minha loja (urgente).'), null);
  console.log('relatorio ok');
}
