// DEST: the Destaca assistant bubble. Talks to /api/dest; the robot's pose follows what it is doing.
(() => {
  const d = document, root = d.documentElement;
  if (d.getElementById('dest-open')) return;
  const lang = ['en', 'es', 'de'].find((l) => root.lang.startsWith(l)) || 'pt';
  const T = {
    pt: { open: 'Falar com o DEST, o assistente da Destaca', close: 'Fechar', sub: 'Assistente da Destaca · IA', hi: 'Olá! 👋 Sou o DEST, o assistente da Destaca. Pergunta-me o que quiseres sobre sites, preços ou como aparecer no Google.', tip: 'Olá! Sou o DEST. Tens alguma pergunta?', ph: 'Escreve a tua pergunta…', send: 'Enviar', chips: ['Quanto custa um site?', 'Como apareço no Google?', 'Quanto tempo demora?'], note: 'O DEST é uma IA e pode enganar-se. Não partilhes dados pessoais.', err: 'Ups, tropecei num fio. 😵 Tenta outra vez ou fala connosco no WhatsApp: https://wa.me/351928428083', limit: 'Já falámos muito por agora. 😴 Para continuar, fala com a equipa: https://wa.me/351928428083 ou https://destaca.site/#pedido', handoff: 'Essa é melhor responder a equipa. Fala connosco no WhatsApp: https://wa.me/351928428083 ou pelo formulário: https://destaca.site/#pedido', typing: 'O DEST está a escrever…', reset: 'Nova conversa' },
    en: { open: 'Chat with DEST, the Destaca assistant', close: 'Close', sub: 'Destaca assistant · AI', hi: 'Hi! 👋 I\'m DEST, the Destaca assistant. Ask me anything about websites, prices or showing up on Google.', tip: 'Hi! I\'m DEST. Any questions?', ph: 'Type your question…', send: 'Send', chips: ['How much is a website?', 'How do I show up on Google?', 'How long does it take?'], note: 'DEST is an AI and can make mistakes. Do not share personal data.', err: 'Oops, I tripped over a cable. 😵 Try again or message us on WhatsApp: https://wa.me/351928428083', limit: 'We have chatted a lot for now. 😴 To carry on, talk to the team: https://wa.me/351928428083 or https://destaca.site/en/#pedido', handoff: 'The team is better placed to answer that. Message us on WhatsApp: https://wa.me/351928428083', typing: 'DEST is typing…', reset: 'New chat' },
    es: { open: 'Habla con DEST, el asistente de Destaca', close: 'Cerrar', sub: 'Asistente de Destaca · IA', hi: '¡Hola! 👋 Soy DEST, el asistente de Destaca. Pregúntame lo que quieras sobre webs, precios o cómo aparecer en Google.', tip: '¡Hola! Soy DEST. ¿Tienes alguna pregunta?', ph: 'Escribe tu pregunta…', send: 'Enviar', chips: ['¿Cuánto cuesta una web?', '¿Cómo aparezco en Google?', '¿Cuánto tiempo tarda?'], note: 'DEST es una IA y puede equivocarse. No compartas datos personales.', err: 'Ups, me tropecé con un cable. 😵 Inténtalo otra vez o escríbenos por WhatsApp: https://wa.me/351928428083', limit: 'Ya hemos hablado mucho por ahora. 😴 Para seguir, habla con el equipo: https://wa.me/351928428083', handoff: 'Eso mejor te lo responde el equipo. Escríbenos por WhatsApp: https://wa.me/351928428083', typing: 'DEST está escribiendo…', reset: 'Nueva conversación' },
    de: { open: 'Mit DEST chatten, dem Destaca-Assistenten', close: 'Schließen', sub: 'Destaca-Assistent · KI', hi: 'Hallo! 👋 Ich bin DEST, der Assistent von Destaca. Frag mich alles zu Websites, Preisen oder wie du bei Google erscheinst.', tip: 'Hallo! Ich bin DEST. Fragen?', ph: 'Deine Frage…', send: 'Senden', chips: ['Was kostet eine Website?', 'Wie erscheine ich bei Google?', 'Wie lange dauert es?'], note: 'DEST ist eine KI und kann sich irren. Teile keine persönlichen Daten.', err: 'Hoppla, ich bin über ein Kabel gestolpert. 😵 Versuch es nochmal oder schreib uns auf WhatsApp: https://wa.me/351928428083', limit: 'Wir haben jetzt viel geschrieben. 😴 Schreib dem Team: https://wa.me/351928428083', handoff: 'Das beantwortet besser das Team. Schreib uns auf WhatsApp: https://wa.me/351928428083', typing: 'DEST schreibt…', reset: 'Neuer Chat' },
  }[lang];
  const IMG = (n) => `/assets/dest/${n}.webp`;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };

  const css = `
.dest-btn{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:calc(max(16px,env(safe-area-inset-bottom)) + 70px);z-index:60;width:64px;height:64px;padding:0;border:3px solid #ff5a14;border-radius:50%;overflow:hidden;background:#141428;cursor:pointer;box-shadow:0 10px 28px rgba(0,0,0,.35);transition:transform .25s cubic-bezier(.23,1,.32,1)}
.dest-btn img{width:100%;height:100%;object-fit:cover;display:block;transform:scale(1.18)}
.dest-btn:hover{transform:scale(1.07) rotate(-4deg)}
.dest-btn:focus-visible,.dest-box :focus-visible{outline:3px solid #ff5a14;outline-offset:3px}
.dest-tip{position:fixed;right:calc(max(16px,env(safe-area-inset-right)) + 76px);bottom:calc(max(16px,env(safe-area-inset-bottom)) + 84px);z-index:60;max-width:220px;padding:10px 32px 10px 14px;border-radius:16px 16px 4px 16px;background:#fff;color:#101010;font-size:14px;line-height:1.35;box-shadow:0 10px 28px rgba(0,0,0,.2);animation:dest-pop .35s cubic-bezier(.23,1,.32,1)}
.dest-tip button{position:absolute;top:4px;right:6px;border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:#625e59}
.dest-box{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:62;display:flex;flex-direction:column;width:min(380px,calc(100vw - 32px));height:min(600px,calc(100dvh - 32px));border-radius:22px;overflow:hidden;background:#f4f3f0;color:#101010;box-shadow:0 22px 60px rgba(0,0,0,.35);font-size:15px;transform-origin:bottom right;transition:transform .25s cubic-bezier(.23,1,.32,1),opacity .2s}
.dest-box[hidden]{display:flex;opacity:0;transform:scale(.9) translateY(12px);pointer-events:none;visibility:hidden}
.dest-open .dest-btn,.dest-open .wa-float,.dest-open .dest-tip,.ck .dest-btn,.ck .dest-tip,.ck .dest-box{display:none}
.dest-top{display:flex;align-items:center;gap:12px;padding:12px 14px;background:#101010 var(--grain-l,none);color:#ecebe7}
.dest-av{flex:none;width:46px;height:46px;border-radius:50%;overflow:hidden;background:#141428;border:2px solid #ff5a14}
.dest-av img{width:100%;height:100%;object-fit:cover;transform:scale(1.18);display:block}
.dest-top b{display:block;font-size:17px;letter-spacing:.02em}.dest-top small{color:#b3aea6}
.dest-top .dest-act{margin-left:auto;display:flex;gap:2px}
.dest-top button{background:none;border:0;color:#ecebe7;cursor:pointer;padding:6px;border-radius:8px;font-size:22px;line-height:1}
.dest-top button.dest-new{font-size:12px;color:#b3aea6;white-space:nowrap}
.dest-log{flex:1;overflow-y:auto;padding:16px 14px 8px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
.dest-row{display:flex;gap:8px;align-items:flex-end;max-width:92%}
.dest-row.me{align-self:flex-end;flex-direction:row-reverse}
.dest-row .dest-mini{flex:none;width:28px;height:28px;border-radius:50%;overflow:hidden;background:#141428}
.dest-row .dest-mini img{width:100%;height:100%;object-fit:cover;transform:scale(1.2)}
.dest-msg{padding:10px 13px;border-radius:16px 16px 16px 4px;background:#fff;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 1px 2px rgba(0,0,0,.06);animation:dest-in .3s cubic-bezier(.23,1,.32,1)}
.dest-row.me .dest-msg{background:#101010;color:#ecebe7;border-radius:16px 16px 4px 16px}
.dest-msg a{color:#d9480a;font-weight:600}
.dest-row.me .dest-msg a{color:#ff8a52}
.dest-dots{display:inline-flex;gap:4px;padding:4px 2px}.dest-dots i{width:7px;height:7px;border-radius:50%;background:#9a958e;animation:dest-dot 1s infinite}.dest-dots i:nth-child(2){animation-delay:.15s}.dest-dots i:nth-child(3){animation-delay:.3s}
.dest-chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 14px 10px}
.dest-chips button{border:1.5px solid #101010;background:transparent;color:#101010;border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}
.dest-chips button:hover{background:#101010;color:#ecebe7}
.dest-form{display:flex;gap:8px;padding:10px;border-top:1px solid #e2dfd9;background:#fff}
.dest-form textarea{flex:1;min-height:44px;max-height:120px;resize:none;border:1.5px solid #e2dfd9;border-radius:22px;padding:11px 14px;font:inherit;background:#f4f3f0;color:#101010}
.dest-form textarea:focus{outline:none;border-color:#ff5a14}
.dest-form button{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:#ff5a14;color:#101010;cursor:pointer;display:grid;place-items:center}
.dest-form button:disabled{opacity:.5;cursor:default}
.dest-note{padding:0 14px 10px;background:#fff;font-size:11px;color:#625e59;text-align:center}
.dest-hero{align-self:center;width:132px;height:132px;border-radius:50%;overflow:hidden;background:#141428;border:3px solid #ff5a14;margin:4px 0 2px;box-shadow:0 10px 30px rgba(20,20,40,.25)}.dest-hero img{width:100%;height:100%;object-fit:cover;transform:scale(1.18);display:block}
.dest-float{animation:dest-float 3.2s ease-in-out infinite}
@keyframes dest-float{50%{transform:scale(1.18) translateY(-3px)}}
@keyframes dest-in{from{opacity:0;transform:translateY(6px)}}
@keyframes dest-pop{from{opacity:0;transform:translateY(8px) scale(.95)}}
@keyframes dest-dot{50%{opacity:.25;transform:translateY(-2px)}}
@media (prefers-reduced-motion:reduce){.dest-btn,.dest-box,.dest-msg,.dest-tip{transition:none;animation:none}.dest-float,.dest-dots i{animation:none}}`;
  const st = d.createElement('style'); st.textContent = css; d.head.append(st);

  const el = (tag, cls, text) => { const n = d.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const img = (n, alt = '') => { const i = el('img'); i.src = IMG(n); i.alt = alt; i.width = 256; i.height = 256; i.decoding = 'async'; return i; };
  // turn URLs in a reply into links without ever injecting HTML
  const linkify = (node, text) => {
    const re = /(https?:\/\/[^\s)]+[^\s).,;!?])|(contacto@destaca\.site)/g; let last = 0, m;
    while ((m = re.exec(text))) {
      node.append(text.slice(last, m.index));
      const a = el('a', null, m[0]);
      a.href = m[2] ? 'mailto:' + m[2] : m[1];
      if (!/^https:\/\/destaca\.site/.test(a.href)) { a.target = '_blank'; a.rel = 'noopener'; }
      node.append(a); last = re.lastIndex;
    }
    node.append(text.slice(last));
  };

  const btn = el('button', 'dest-btn'); btn.id = 'dest-open'; btn.type = 'button';
  btn.setAttribute('aria-label', T.open); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'dest-box');
  const btnImg = img('ola'); btn.append(btnImg);
  const box = el('div', 'dest-box'); box.id = 'dest-box'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'DEST');
  const top = el('div', 'dest-top'), av = el('span', 'dest-av'), avImg = img('ola'); avImg.classList.add('dest-float'); av.append(avImg);
  const who = el('span'); who.append(el('b', null, 'DEST'), el('small', null, T.sub));
  const act = el('span', 'dest-act'), newBtn = el('button', 'dest-new', T.reset), x = el('button', null, '×');
  newBtn.type = x.type = 'button'; x.setAttribute('aria-label', T.close); act.append(newBtn, x);
  top.append(av, who, act);
  const log = el('div', 'dest-log'); log.setAttribute('aria-live', 'polite');
  const chips = el('div', 'dest-chips');
  const form = el('form', 'dest-form'), ta = el('textarea'), sendBtn = el('button');
  ta.rows = 1; ta.maxLength = 800; ta.placeholder = T.ph; ta.setAttribute('aria-label', T.ph);
  sendBtn.type = 'submit'; sendBtn.setAttribute('aria-label', T.send);
  sendBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"/></svg>';
  form.append(ta, sendBtn);
  const note = el('p', 'dest-note', T.note);
  box.append(top, log, chips, form, note);
  d.body.append(btn, box);

  // poses: each state of the conversation has its own picture
  let poseTimer = 0;
  const pose = (n, back) => { clearTimeout(poseTimer); avImg.src = IMG(n); if (back) poseTimer = setTimeout(() => { avImg.src = IMG(back); }, 1600); };
  const idle = ['contente', 'ola', 'grafico', 'binoculos'];
  setInterval(() => { if (!box.hidden && !busy && !reduce) btnImg.src = avImg.src = IMG(idle[(Math.random() * idle.length) | 0]); }, 9000);

  let history = []; try { history = JSON.parse(store.get('dest-chat') || '[]'); } catch { history = []; }
  let busy = false;
  const add = (role, text, face) => {
    const row = el('div', 'dest-row' + (role === 'user' ? ' me' : ''));
    if (role !== 'user') { const mini = el('span', 'dest-mini'); mini.append(img(face || 'contente')); row.append(mini); }
    const msg = el('div', 'dest-msg'); linkify(msg, text); row.append(msg);
    log.append(row); log.scrollTop = log.scrollHeight; return row;
  };
  const drawChips = () => {
    chips.replaceChildren();
    if (history.length) return;
    T.chips.forEach((c) => { const b = el('button', null, c); b.type = 'button'; b.addEventListener('click', () => ask(c)); chips.append(b); });
  };
  const draw = () => {
    log.replaceChildren();
    if (!history.length) { const h = el('div', 'dest-hero'), hi = img('ola', 'DEST'); hi.classList.add('dest-float'); h.append(hi); log.append(h); }
    add('assistant', T.hi, 'ola');
    history.forEach((m) => add(m.role, m.content, m.role === 'assistant' ? 'contente' : null));
    drawChips();
  };

  async function ask(text) {
    text = text.trim().slice(0, 800);
    if (!text || busy) return;
    busy = true; sendBtn.disabled = true; chips.replaceChildren();
    history.push({ role: 'user', content: text }); add('user', text); ta.value = '';
    pose('pensar');
    const typing = el('div', 'dest-row'), mini = el('span', 'dest-mini'), bubble = el('div', 'dest-msg');
    mini.append(img('escrever')); bubble.innerHTML = `<span class="dest-dots" role="img" aria-label="${T.typing}"><i></i><i></i><i></i></span>`;
    typing.append(mini, bubble);
    const tTyping = setTimeout(() => { pose('escrever'); log.append(typing); log.scrollTop = log.scrollHeight; }, 500);
    let reply, face;
    try {
      const r = await fetch('/api/dest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang, messages: history.slice(-12) }) });
      const data = await r.json().catch(() => ({}));
      if (r.status === 429) { reply = T.limit; face = 'dormir'; }
      else if (!r.ok) { reply = T.err; face = 'tonto'; }
      else if (data.handoff || !data.reply) { reply = T.handoff; face = 'feito'; }
      else { reply = data.reply; face = /wa\.me|#pedido|mailto|contacto@/.test(reply) ? 'feito' : /google|seo|pesquis|search|suche|búsqueda/i.test(reply) ? 'grafico' : 'ideia'; }
    } catch { reply = T.err; face = 'tonto'; }
    clearTimeout(tTyping); typing.remove();
    if (face !== 'tonto' && face !== 'dormir') { history.push({ role: 'assistant', content: reply }); store.set('dest-chat', JSON.stringify(history.slice(-12))); }
    else history.pop();
    add('assistant', reply, face); pose(face, face === 'dormir' ? null : 'contente');
    busy = false; sendBtn.disabled = false; if (!matchMedia('(pointer:coarse)').matches) ta.focus();
    if (window.dataLayer && dataLayer.gtmLoaded && window.gtag) gtag('event', 'dest_pergunta');
  }

  const set = (open) => {
    box.hidden = !open; btn.setAttribute('aria-expanded', open); root.classList.toggle('dest-open', open);
    tip?.remove(); tip = null;
    if (open) {
      const wa = d.getElementById('wa-box'); if (wa && !wa.hidden) d.getElementById('wa-x')?.click();
      if (!log.children.length) draw();
      pose('ola', 'contente');
      setTimeout(() => ta.focus(), 60);
    }
  };
  btn.addEventListener('click', () => set(true));
  x.addEventListener('click', () => { set(false); btn.focus(); });
  newBtn.addEventListener('click', () => { history = []; store.set('dest-chat', '[]'); draw(); pose('ola', 'contente'); ta.focus(); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) { set(false); btn.focus(); } });
  d.addEventListener('click', (e) => { if (e.target.closest('#wa-open') && !box.hidden) set(false); });
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(ta.value); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } });

  // a small hello next to the bubble, once per visit, after the visitor has had a look around
  let tip = null;
  if (!store.get('dest-tip')) setTimeout(() => {
    if (!box.hidden || root.classList.contains('ck')) return;
    store.set('dest-tip', '1');
    tip = el('div', 'dest-tip'); tip.append(el('span', null, T.tip));
    const tx = el('button', null, '×'); tx.type = 'button'; tx.setAttribute('aria-label', T.close);
    tx.addEventListener('click', () => { tip.remove(); tip = null; });
    tip.addEventListener('click', (e) => { if (e.target !== tx) set(true); });
    tip.style.cursor = 'pointer'; tip.append(tx); d.body.append(tip);
    btnImg.src = IMG('ola');
    setTimeout(() => { tip?.remove(); tip = null; }, 12000);
  }, 8000);
})();
