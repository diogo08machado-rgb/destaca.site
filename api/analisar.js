// Free SEO check: GET /api/analisar?url=https://example.pt[&lang=en|de|es] -> JSON with a 0-100 score and per-check results.
const dns = require('node:dns').promises;
const net = require('node:net');

const TIMEOUT_MS = 8000;
const MAX_BYTES = 3 * 1024 * 1024;
const UA = 'Mozilla/5.0 (compatible; DestacaBot/1.0; +https://destaca.site)';

// Errors shown to the visitor: pt, en, de, es
const ERR = {
  scheme: ['Só analisamos endereços http ou https.', 'We only analyse http or https addresses.', "Wir analysieren nur http- oder https-Adressen.", "Solo analizamos direcciones http o https."],
  port: ['Porta não permitida.', 'Port not allowed.', "Port nicht erlaubt.", "Puerto no permitido."],
  invalid: ['Este endereço não parece válido.', 'This address does not look valid.', "Diese Adresse scheint ungültig zu sein.", "Esta dirección no parece válida."],
  domain: ['Não encontrámos este domínio.', 'We could not find this domain.', "Wir konnten diese Domain nicht finden.", "No encontramos este dominio."],
  blocked: ['Endereço não permitido.', 'Address not allowed.', "Adresse nicht erlaubt.", "Dirección no permitida."],
  redirects: ['Demasiados redirecionamentos.', 'Too many redirects.', "Zu viele Weiterleitungen.", "Demasiadas redirecciones."],
  empty: ['Escreve o endereço do site, por exemplo o-teu-site.pt.', 'Type the website address, for example your-site.com.', "Gib die Adresse der Website ein, zum Beispiel deine-seite.de.", "Escribe la dirección del sitio, por ejemplo tu-sitio.es."],
  html: ['Este endereço não devolve uma página HTML.', 'This address does not return an HTML page.', "Diese Adresse liefert keine HTML-Seite.", "Esta dirección no devuelve una página HTML."],
  timeout: ['O site demorou demasiado a responder.', 'The site took too long to respond.', "Die Website hat zu lange gebraucht, um zu antworten.", "El sitio tardó demasiado en responder."],
  open: ['Não conseguimos abrir este site.', 'We could not open this site.', "Wir konnten diese Website nicht öffnen.", "No pudimos abrir este sitio."],
  shield: ['Este site tem uma proteção anti-robôs que bloqueia análises automáticas. Pede-nos uma análise manual grátis em contacto@destaca.site.', 'This site has bot protection that blocks automatic checks. Ask us for a free manual review at contacto@destaca.site.', "Diese Website hat einen Bot-Schutz, der automatische Prüfungen blockiert. Frag uns nach einer manuellen Prüfung unter contacto@destaca.site.", "Este sitio tiene una protección anti-bots que bloquea los análisis automáticos. Pídenos un análisis manual en contacto@destaca.site."],
  status: ['O site respondeu com um erro ({code}), por isso não há página para analisar.', 'The site answered with an error ({code}), so there is no page to analyse.', "Die Website hat mit einem Fehler ({code}) geantwortet, daher gibt es keine Seite zu analysieren.", "El sitio respondió con un error ({code}), así que no hay página que analizar."],
};
const LANGS = ['pt', 'en', 'de', 'es'];

// German and Spanish come from the English text: [English text or pattern, de, es]
const TR = [
  ['Secure connection (HTTPS)', 'Sichere Verbindung (HTTPS)', 'Conexión segura (HTTPS)'],
  ['The site loads over HTTPS.', 'Die Website lädt über HTTPS.', 'El sitio carga con HTTPS.'],
  ['The site loads without HTTPS.', 'Die Website lädt ohne HTTPS.', 'El sitio carga sin HTTPS.'],
  ['Install an SSL certificate and redirect all traffic to https://.', 'Ein SSL-Zertifikat installieren und den gesamten Verkehr auf https:// umleiten.', 'Instalar un certificado SSL y redirigir todo el tráfico a https://.'],
  ['The page responds', 'Die Seite antwortet', 'La página responde'],
  [/^Response code (\d+)\.$/, 'Antwortcode $1.', 'Código de respuesta $1.'],
  ['The home page should return 200. Check for server errors.', 'Die Startseite sollte 200 zurückgeben. Serverfehler prüfen.', 'La página principal debe responder con 200. Revisar errores del servidor.'],
  ['Can appear on Google', 'Kann bei Google erscheinen', 'Puede aparecer en Google'],
  ['The page has "noindex": Google will not show it.', 'Die Seite hat „noindex“: Google zeigt sie nicht an.', 'La página tiene «noindex»: Google no la muestra.'],
  ['Nothing stops Google from indexing the page.', 'Nichts hindert Google daran, die Seite zu indexieren.', 'Nada impide que Google indexe la página.'],
  ['Remove "noindex" from the robots meta tag.', '„noindex“ aus dem Robots-Meta-Tag entfernen.', 'Quitar «noindex» de la meta robots.'],
  ['Page title', 'Seitentitel', 'Título de la página'],
  [/^"([\s\S]*)" \((\d+) characters\)$/, '„$1“ ($2 Zeichen)', '«$1» ($2 caracteres)'],
  ['No title.', 'Kein Titel.', 'No tiene título.'],
  ['Write a unique title of 30 to 60 characters with your service and location.', 'Einen eindeutigen Titel mit 30 bis 60 Zeichen schreiben, mit Leistung und Ort.', 'Escribir un título único de 30 a 60 caracteres con el servicio y la localidad.'],
  ['Meta description', 'Meta-Beschreibung', 'Meta descripción'],
  [/^(\d+) characters\.$/, '$1 Zeichen.', '$1 caracteres.'],
  ['No meta description.', 'Keine Meta-Beschreibung.', 'No tiene meta descripción.'],
  ['Write a 70 to 160 character description that invites the click.', 'Eine Beschreibung mit 70 bis 160 Zeichen schreiben, die zum Klicken einlädt.', 'Escribir una descripción de 70 a 160 caracteres que invite al clic.'],
  ['One main heading (H1)', 'Eine Hauptüberschrift (H1)', 'Un título principal (H1)'],
  ['Has one H1.', 'Hat eine H1.', 'Tiene un H1.'],
  [/^Has (\d+) H1 tags\.$/, 'Hat $1 H1-Überschriften.', 'Tiene $1 H1.'],
  ['Use exactly one H1 that says what the business does.', 'Genau eine H1 verwenden, die sagt, was das Unternehmen macht.', 'Usar exactamente un H1 que diga a qué se dedica el negocio.'],
  ['Subheadings (H2)', 'Zwischenüberschriften (H2)', 'Subtítulos (H2)'],
  [/^(\d+) H2 subheadings\.$/, '$1 H2-Zwischenüberschriften.', '$1 subtítulos H2.'],
  ['Organise the content into sections with H2 subheadings.', 'Den Inhalt in Abschnitte mit H2-Zwischenüberschriften gliedern.', 'Organizar el contenido en secciones con subtítulos H2.'],
  ['Language declared', 'Sprache angegeben', 'Idioma declarado'],
  ['The lang attribute is missing.', 'Das lang-Attribut fehlt.', 'Falta el atributo lang.'],
  ['Declare the language on <html>, for example lang="en".', 'Die Sprache im <html> angeben, zum Beispiel lang="de".', 'Indicar el idioma en <html>, por ejemplo lang="es".'],
  ['Mobile ready', 'Für Smartphones optimiert', 'Preparado para móvil'],
  ['Has a viewport meta tag.', 'Hat ein Viewport-Meta-Tag.', 'Tiene meta viewport.'],
  ['The viewport meta tag is missing.', 'Das Viewport-Meta-Tag fehlt.', 'Falta la meta viewport.'],
  [/^Add (<meta name="viewport"[^>]*>) and a responsive layout\.$/, '$1 und ein responsives Layout hinzufügen.', 'Añadir $1 y un diseño adaptable.'],
  ['Canonical URL', 'Kanonische URL', 'URL canónica'],
  ['Has a canonical link.', 'Hat einen Canonical-Link.', 'Tiene enlace canonical.'],
  ['No canonical link.', 'Kein Canonical-Link.', 'No tiene enlace canonical.'],
  ['Declare the canonical URL to avoid duplicate content.', 'Die kanonische URL angeben, um doppelte Inhalte zu vermeiden.', 'Indicar la URL canónica para evitar contenido duplicado.'],
  ['Social sharing (Open Graph)', 'Teilen in sozialen Netzwerken (Open Graph)', 'Compartir en redes (Open Graph)'],
  ['Has a share image.', 'Hat ein Vorschaubild.', 'Tiene imagen para compartir.'],
  ['No share image.', 'Kein Vorschaubild.', 'Sin imagen para compartir.'],
  ['Add og:title, og:description and og:image.', 'og:title, og:description und og:image hinzufügen.', 'Añadir og:title, og:description y og:image.'],
  ['Structured data', 'Strukturierte Daten', 'Datos estructurados'],
  ['Has JSON-LD.', 'Hat JSON-LD.', 'Tiene JSON-LD.'],
  ['No structured data.', 'Keine strukturierten Daten.', 'Sin datos estructurados.'],
  ['Add Schema.org (LocalBusiness, opening hours, address) as JSON-LD.', 'Schema.org (LocalBusiness, Öffnungszeiten, Adresse) als JSON-LD hinzufügen.', 'Añadir Schema.org (LocalBusiness, horario, dirección) en JSON-LD.'],
  ['Images with alt text', 'Bilder mit Alt-Text', 'Imágenes con texto alternativo'],
  [/^(\d+) of (\d+) images without alt\.$/, '$1 von $2 Bildern ohne Alt-Text.', '$1 de $2 imágenes sin alt.'],
  ['No images on the page.', 'Keine Bilder auf der Seite.', 'No hay imágenes en la página.'],
  ['Describe every image in its alt attribute.', 'Jedes Bild im alt-Attribut beschreiben.', 'Describir cada imagen en el atributo alt.'],
  ['Enough content', 'Genug Inhalt', 'Contenido suficiente'],
  [/^About (\d+) words\.$/, 'Etwa $1 Wörter.', 'Unas $1 palabras.'],
  ['Explain your services better: at least 300 useful words on the home page.', 'Die Leistungen besser erklären: mindestens 300 hilfreiche Wörter auf der Startseite.', 'Explicar mejor los servicios: al menos 300 palabras útiles en la página principal.'],
  ['Server response time', 'Server-Antwortzeit', 'Tiempo de respuesta del servidor'],
  [/^(\d+) ms to first response\.$/, '$1 ms bis zur ersten Antwort.', '$1 ms hasta la primera respuesta.'],
  ['Improve hosting, enable caching and use a CDN.', 'Hosting verbessern, Caching aktivieren und ein CDN nutzen.', 'Mejorar el alojamiento, activar la caché y usar una CDN.'],
  ['HTML size', 'HTML-Größe', 'Tamaño del HTML'],
  ['Cut inline code and unnecessary scripts.', 'Inline-Code und unnötige Skripte reduzieren.', 'Reducir el código inline y los scripts innecesarios.'],
  ['robots.txt file', 'robots.txt-Datei', 'Archivo robots.txt'],
  ['Found.', 'Gefunden.', 'Encontrado.'],
  ['Not found.', 'Nicht gefunden.', 'No encontrado.'],
  ['Create /robots.txt with the sitemap location.', '/robots.txt mit dem Speicherort der Sitemap anlegen.', 'Crear /robots.txt con la ubicación del sitemap.'],
  ['Sitemap (sitemap.xml)', 'Sitemap (sitemap.xml)', 'Mapa del sitio (sitemap.xml)'],
  ['Create /sitemap.xml and submit it in Google Search Console.', '/sitemap.xml anlegen und in der Google Search Console einreichen.', 'Crear /sitemap.xml y enviarlo en Google Search Console.'],
  ['Site icon', 'Website-Symbol', 'Icono del sitio'],
  ['Has a favicon.', 'Hat ein Favicon.', 'Tiene favicon.'],
  ['No favicon declared.', 'Kein Favicon angegeben.', 'Sin favicon declarado.'],
  ['Add a favicon; Google shows it in mobile results.', 'Ein Favicon hinzufügen; Google zeigt es in den mobilen Ergebnissen.', 'Añadir un favicon; Google lo muestra en los resultados en móvil.'],
];
const tr = (text, lang) => {
  const col = lang === 'de' ? 1 : 2;
  for (const row of TR) {
    if (typeof row[0] === 'string') { if (row[0] === text) return row[col]; }
    else if (row[0].test(text)) return text.replace(row[0], row[col]);
  }
  return text;                                                  // anything not in the table stays in English
};

class Known extends Error { constructor(key) { super(key); this.key = key; } }

// Block anything that is not a public internet address (SSRF guard).
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7));
  return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb');
}

async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Known('scheme');
  if (u.port && !['80', '443'].includes(u.port)) throw new Known('port');
  if (u.username || u.password) throw new Known('invalid');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => { throw new Known('domain'); })).map((r) => r.address);
  // ponytail: checked at lookup time only; DNS rebinding between check and fetch is not covered. Pin the IP with a custom agent if this becomes a target.
  if (!ips.length || ips.some(isPrivateIp)) throw new Known('blocked');
}

// fetch with manual, re-validated redirects, a timeout and a size cap
async function get(url, maxBytes = MAX_BYTES) {
  let u = new URL(url);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    for (let hop = 0; hop < 6; hop++) {
      await assertPublic(u);
      const t0 = Date.now();
      const res = await fetch(u, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': UA, accept: 'text/html,*/*;q=0.8' } });
      const ms = Date.now() - t0;
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { u = new URL(res.headers.get('location'), u); continue; }
      const reader = res.body?.getReader();
      const chunks = []; let size = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxBytes) { await reader.cancel(); break; }
        chunks.push(value);
      }
      const buf = Buffer.concat(chunks);
      // older sites are often ISO-8859-1/Windows-1252: read the charset from the header or the <meta>, default UTF-8
      const cs = ((res.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i) || buf.subarray(0, 4096).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1];
      let text;
      try { text = new TextDecoder(cs || 'utf-8').decode(buf); } catch { text = buf.toString('utf8'); }
      return { url: u, status: res.status, ms, size, headers: res.headers, text };
    }
    throw new Known('redirects');
  } finally { clearTimeout(timer); }
}

const pick = (tag, name) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? (m[1] ?? m[2] ?? m[3]) : undefined; };
const decode = (s = '') => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

// ponytail: regex HTML parsing, good enough for a quick public check; swap for a real parser if reports need to be exact.
function analyse(page, robots, sitemap, ui = 'pt') {
  if (ui === true) ui = 'en';
  const L = (pt, eng) => (ui === 'pt' ? pt : ui === 'en' ? eng : tr(eng, ui));
  const html = page.text;
  const head = (html.match(/<head[\s\S]*?<\/head>/i) || [html])[0];
  const metas = head.match(/<meta\b[^>]*>/gi) || [];
  const links = head.match(/<link\b[^>]*>/gi) || [];
  const meta = (key, val) => metas.find((m) => (pick(m, key) || '').toLowerCase() === val);
  const linkRel = (rel) => links.find((l) => (pick(l, 'rel') || '').toLowerCase().split(/\s+/).includes(rel));

  const title = decode((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  const desc = decode(pick(meta('name', 'description') || '', 'content'));
  const noindex = /noindex/.test((pick(meta('name', 'robots') || '', 'content') || '').toLowerCase());
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const h1s = body.match(/<h1\b[\s\S]*?<\/h1>/gi) || [];
  const h2s = body.match(/<h2\b/gi) || [];
  const imgs = body.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((i) => pick(i, 'alt') === undefined).length;
  const lang = pick((html.match(/<html\b[^>]*>/i) || [''])[0], 'lang');
  const words = decode(body.replace(/<[^>]+>/g, ' ')).split(' ').filter((w) => w.length > 1).length;
  const https = page.url.protocol === 'https:';
  const viewport = !!meta('name', 'viewport');
  const canonical = !!linkRel('canonical');
  const ogTitle = !!meta('property', 'og:title'), ogImage = !!meta('property', 'og:image');
  const schema = /application\/ld\+json/i.test(html);
  const favicon = !!(linkRel('icon') || linkRel('shortcut'));

  const c = (id, label, ok, detail, fix, weight = 1) => ({ id, label, status: ok === true ? 'ok' : ok === 'warn' ? 'aviso' : 'erro', detail, fix: ok === true ? '' : fix, weight });
  const checks = [
    c('https', L('Ligação segura (HTTPS)', 'Secure connection (HTTPS)'), https, https ? L('O site abre em HTTPS.', 'The site loads over HTTPS.') : L('O site abre sem HTTPS.', 'The site loads without HTTPS.'), L('Instalar um certificado SSL e redirecionar todo o tráfego para https://.', 'Install an SSL certificate and redirect all traffic to https://.'), 2),
    c('status', L('A página responde', 'The page responds'), page.status === 200, L(`Código de resposta ${page.status}.`, `Response code ${page.status}.`), L('A página principal deve responder com 200. Verificar erros do servidor.', 'The home page should return 200. Check for server errors.'), 2),
    c('index', L('Pode aparecer no Google', 'Can appear on Google'), !noindex, noindex ? L('A página tem «noindex»: o Google não a mostra.', 'The page has "noindex": Google will not show it.') : L('Nada impede o Google de indexar a página.', 'Nothing stops Google from indexing the page.'), L('Remover «noindex» da meta robots.', 'Remove "noindex" from the robots meta tag.'), 3),
    c('title', L('Título da página', 'Page title'), !title ? false : title.length >= 30 && title.length <= 60 ? true : 'warn', title ? L(`«${title.slice(0, 80)}» (${title.length} caracteres)`, `"${title.slice(0, 80)}" (${title.length} characters)`) : L('Não tem título.', 'No title.'), L('Escrever um título único entre 30 e 60 caracteres, com o serviço e a localidade.', 'Write a unique title of 30 to 60 characters with your service and location.'), 2),
    c('desc', L('Meta descrição', 'Meta description'), !desc ? false : desc.length >= 70 && desc.length <= 160 ? true : 'warn', desc ? L(`${desc.length} caracteres.`, `${desc.length} characters.`) : L('Não tem meta descrição.', 'No meta description.'), L('Escrever uma descrição entre 70 e 160 caracteres que convide ao clique.', 'Write a 70 to 160 character description that invites the click.'), 2),
    c('h1', L('Um título principal (H1)', 'One main heading (H1)'), h1s.length === 1 ? true : h1s.length === 0 ? false : 'warn', h1s.length === 1 ? L('Tem um H1.', 'Has one H1.') : L(`Tem ${h1s.length} H1.`, `Has ${h1s.length} H1 tags.`), L('Usar exatamente um H1 que diga o que o negócio faz.', 'Use exactly one H1 that says what the business does.'), 1.5),
    c('h2', L('Subtítulos (H2)', 'Subheadings (H2)'), h2s.length > 0, L(`${h2s.length} subtítulos H2.`, `${h2s.length} H2 subheadings.`), L('Organizar o conteúdo em secções com subtítulos H2.', 'Organise the content into sections with H2 subheadings.')),
    c('lang', L('Língua declarada', 'Language declared'), !!lang, lang ? `lang="${lang}"` : L('Falta o atributo lang.', 'The lang attribute is missing.'), L('Indicar a língua no <html>, por exemplo lang="pt-PT".', 'Declare the language on <html>, for example lang="en".')),
    c('viewport', L('Preparado para telemóvel', 'Mobile ready'), viewport, viewport ? L('Tem meta viewport.', 'Has a viewport meta tag.') : L('Falta a meta viewport.', 'The viewport meta tag is missing.'), L('Adicionar <meta name="viewport" content="width=device-width, initial-scale=1"> e um layout responsivo.', 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> and a responsive layout.'), 2),
    c('canonical', L('URL canónico', 'Canonical URL'), canonical, canonical ? L('Tem link canonical.', 'Has a canonical link.') : L('Não tem link canonical.', 'No canonical link.'), L('Indicar o URL canónico para evitar conteúdo duplicado.', 'Declare the canonical URL to avoid duplicate content.')),
    c('og', L('Partilha nas redes (Open Graph)', 'Social sharing (Open Graph)'), ogTitle && ogImage ? true : ogTitle || ogImage ? 'warn' : false, ogImage ? L('Tem imagem de partilha.', 'Has a share image.') : L('Sem imagem de partilha.', 'No share image.'), L('Adicionar og:title, og:description e og:image.', 'Add og:title, og:description and og:image.')),
    c('schema', L('Dados estruturados', 'Structured data'), schema, schema ? L('Tem JSON-LD.', 'Has JSON-LD.') : L('Sem dados estruturados.', 'No structured data.'), L('Adicionar Schema.org (LocalBusiness, horários, morada) em JSON-LD.', 'Add Schema.org (LocalBusiness, opening hours, address) as JSON-LD.'), 1.5),
    c('alt', L('Imagens com texto alternativo', 'Images with alt text'), imgs.length === 0 || noAlt === 0 ? true : noAlt / imgs.length < 0.2 ? 'warn' : false, imgs.length ? L(`${noAlt} de ${imgs.length} imagens sem alt.`, `${noAlt} of ${imgs.length} images without alt.`) : L('Sem imagens na página.', 'No images on the page.'), L('Descrever cada imagem no atributo alt.', 'Describe every image in its alt attribute.')),
    c('words', L('Conteúdo suficiente', 'Enough content'), words >= 300 ? true : words >= 150 ? 'warn' : false, L(`Cerca de ${words} palavras.`, `About ${words} words.`), L('Explicar melhor os serviços: pelo menos 300 palavras úteis na página principal.', 'Explain your services better: at least 300 useful words on the home page.')),
    c('speed', L('Tempo de resposta do servidor', 'Server response time'), page.ms < 800 ? true : page.ms < 1800 ? 'warn' : false, L(`${page.ms} ms até à primeira resposta.`, `${page.ms} ms to first response.`), L('Melhorar o alojamento, ativar cache e usar uma CDN.', 'Improve hosting, enable caching and use a CDN.'), 1.5),
    c('weight', L('Peso do HTML', 'HTML size'), page.size < 300 * 1024 ? true : page.size < 1024 * 1024 ? 'warn' : false, `${Math.round(page.size / 1024)} KB.`, L('Reduzir código inline e scripts desnecessários.', 'Cut inline code and unnecessary scripts.')),
    c('robots', L('Ficheiro robots.txt', 'robots.txt file'), robots, robots ? L('Encontrado.', 'Found.') : L('Não encontrado.', 'Not found.'), L('Criar /robots.txt com a localização do sitemap.', 'Create /robots.txt with the sitemap location.'), 0.5),
    c('sitemap', L('Mapa do site (sitemap.xml)', 'Sitemap (sitemap.xml)'), sitemap, sitemap ? L('Encontrado.', 'Found.') : L('Não encontrado.', 'Not found.'), L('Criar /sitemap.xml e submetê-lo no Google Search Console.', 'Create /sitemap.xml and submit it in Google Search Console.'), 1),
    c('favicon', L('Ícone do site', 'Site icon'), favicon, favicon ? L('Tem favicon.', 'Has a favicon.') : L('Sem favicon declarado.', 'No favicon declared.'), L('Adicionar um favicon, que o Google mostra nos resultados em telemóvel.', 'Add a favicon; Google shows it in mobile results.'), 0.5),
  ];
  const total = checks.reduce((s, x) => s + x.weight, 0);
  const got = checks.reduce((s, x) => s + (x.status === 'ok' ? x.weight : x.status === 'aviso' ? x.weight / 2 : 0), 0);
  // title/desc in raw form let the page draw the site's own Google snippet
  return { score: Math.round((got / total) * 100), title: title.slice(0, 120), desc: desc.slice(0, 320), checks: checks.map(({ weight, ...x }) => x) };
}

// a 200 that is really an HTML "not found" page does not count
async function fetchFile(url) {
  try { const r = await get(url, 512 * 1024); return r.status === 200 && r.text && !/<html/i.test(r.text.slice(0, 500)) ? r.text : null; } catch { return null; }
}

async function robotsAndSitemap(origin) {
  const robots = await fetchFile(new URL('/robots.txt', origin).href);
  const declared = robots && (robots.match(/^\s*sitemap:\s*(\S+)/im) || [])[1];
  for (const s of [declared, '/sitemap.xml', '/sitemap_index.xml'].filter(Boolean)) {
    const sitemap = await fetchFile(new URL(s, origin).href);
    if (sitemap) return { robots, sitemap };
  }
  return { robots, sitemap: null };
}

// Extra requests for the full report: http -> https, www vs no-www, a missing page, llms.txt
async function probes(u) {
  const alt = u.hostname.startsWith('www.') ? u.hostname.slice(4) : 'www.' + u.hostname;
  const status = async (href) => { try { const r = await get(href, 64 * 1024); return { status: r.status, url: r.url.href }; } catch { return null; } };
  const [http, other, missing, llms] = await Promise.all([
    status(`http://${u.hostname}/`),
    status(`${u.protocol}//${alt}/`),
    status(new URL('/destaca-pagina-teste-' + Date.now().toString(36), u).href),
    fetchFile(new URL('/llms.txt', u).href),
  ]);
  return { http, other, missing, llms: !!llms, alt };
}

// robots.txt rules per user agent (simplified: a group is consecutive user-agent lines plus their rules)
function robotsBlocks(robots) {
  const blocked = new Set(); let agents = [], inRules = false;
  for (const raw of (robots || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
    const [k, ...v] = line.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim();
    if (key === 'user-agent') { if (inRules) { agents = []; inRules = false; } agents.push(val.toLowerCase()); }
    else { inRules = true; if (key === 'disallow' && val === '/') agents.forEach((a) => blocked.add(a)); }
  }
  return blocked;
}

const CATS = ['tecnico', 'conteudo', 'velocidade', 'seguranca', 'local', 'conversao', 'ia'];
// The checks behind the full report (Portuguese only: the report is written by us for the client)
function analyseExtra(page, robots, sitemap, pr, year = new Date().getFullYear()) {
  const html = page.text, hd = page.headers;
  const head = (html.match(/<head[\s\S]*?<\/head>/i) || [html])[0];
  const metas = head.match(/<meta\b[^>]*>/gi) || [];
  const links = head.match(/<link\b[^>]*>/gi) || [];
  const meta = (key, val) => metas.find((m) => (pick(m, key) || '').toLowerCase() === val);
  const hasRel = (rel) => links.some((l) => (pick(l, 'rel') || '').toLowerCase().split(/\s+/).includes(rel));
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const text = decode(body.replace(/<[^>]+>/g, ' '));
  const anchors = body.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];
  const hrefs = anchors.map((a) => decode(pick(a, 'href') || ''));
  const imgs = body.match(/<img\b[^>]*>/gi) || [];
  const scripts = html.match(/<script\b[^>]*>/gi) || [];
  const https = page.url.protocol === 'https:';
  const host = page.url.hostname.replace(/^www\./, '');
  const has = (re) => hrefs.some((h) => re.test(h));
  const out = [];
  const x = (cat, id, label, ok, detail, fix) => out.push({ cat, id, label, status: ok === true ? 'ok' : ok === 'warn' ? 'aviso' : 'erro', detail, fix: ok === true ? '' : fix });

  // structured data, parsed
  let ldBad = 0, ldText = ''; const types = new Set();
  for (const s of html.match(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []) {
    try {
      const j = JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/gi, '')); ldText += JSON.stringify(j);
      const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { [].concat(o['@type'] || []).forEach((t) => types.add(String(t))); Object.values(o).forEach(walk); } };
      walk(j);
    } catch { ldBad++; }
  }
  const bizType = [...types].find((t) => /Organization|Business|Service|Store|Restaurant|Clinic|Dentist|Physician|Hotel|Shop|Agency|Contractor|Electrician|Plumber|AutoRepair|Accounting|Salon|Bakery|Cafe|Attorney/i.test(t));

  // --- Técnico
  x('tecnico', 'doctype', 'Declaração DOCTYPE', /^\s*(<!--[\s\S]*?-->\s*)*<!doctype html/i.test(html), 'Indica ao browser que a página é HTML moderno.', 'Começar o ficheiro com <!doctype html>.');
  const charset = metas.some((m) => /charset/i.test(m)) || /charset=/i.test(hd.get('content-type') || '');
  x('tecnico', 'charset', 'Codificação de caracteres', charset, charset ? 'Codificação declarada.' : 'Sem codificação declarada: acentos podem aparecer trocados.', 'Adicionar <meta charset="utf-8"> no início do <head>.');
  const canonHref = decode(pick(links.find((l) => /rel=["']?canonical/i.test(l)) || '', 'href') || '');
  let canonOk = !canonHref ? false : true;
  try { if (canonHref) { const cu = new URL(canonHref, page.url); canonOk = cu.hostname.replace(/^www\./, '') === host && (cu.protocol === 'https:' || !https); } } catch { canonOk = false; }
  x('tecnico', 'canonical-ok', 'Canonical aponta para o próprio site', canonOk ? true : 'warn', canonHref ? `Canonical: ${canonHref.slice(0, 80)}` : 'Sem canonical.', 'O canonical deve apontar para o endereço https do próprio site.');
  const http2s = !https ? false : pr.http ? /^https:/.test(pr.http.url) : 'warn';
  x('tecnico', 'redirect-https', 'Redireciona http para https', http2s, pr.http ? `http:// termina em ${pr.http.url.slice(0, 60)}` : 'Não foi possível testar o http://.', 'Redirecionar permanentemente (301) todo o http:// para https://.');
  const wwwOk = !pr.other ? 'warn' : new URL(pr.other.url).hostname === page.url.hostname ? true : 'warn';
  x('tecnico', 'www', 'www e sem www juntos', wwwOk, !pr.other ? `${pr.alt} não abre.` : wwwOk === true ? `${pr.alt} redireciona para ${page.url.hostname}.` : `${pr.alt} abre sem redirecionar: o Google vê dois sites iguais.`, `Fazer ${pr.alt} redirecionar (301) para ${page.url.hostname}.`);
  const soft404 = pr.missing && pr.missing.status === 200;
  x('tecnico', '404', 'Páginas inexistentes dão erro 404', pr.missing ? !soft404 : 'warn', pr.missing ? `Uma página inventada respondeu ${pr.missing.status}.` : 'Não foi possível testar.', 'Páginas que não existem devem responder 404, senão o Google indexa páginas vazias.');
  const blocked = robotsBlocks(robots);
  x('tecnico', 'robots-block', 'robots.txt não bloqueia o site', !blocked.has('*'), blocked.has('*') ? 'O robots.txt bloqueia todos os motores de pesquisa (Disallow: /).' : 'O robots.txt deixa o Google entrar.', 'Remover «Disallow: /» do grupo User-agent: *.');
  const smInRobots = !!robots && /^\s*sitemap:/im.test(robots);
  x('tecnico', 'robots-sitemap', 'robots.txt indica o sitemap', robots ? smInRobots || 'warn' : false, smInRobots ? 'Sitemap declarado.' : 'O robots.txt não diz onde está o sitemap.', 'Acrescentar «Sitemap: https://…/sitemap.xml» ao robots.txt.');
  const locs = sitemap ? (sitemap.match(/<loc>/gi) || []).length : 0;
  x('tecnico', 'sitemap-urls', 'Sitemap com páginas', sitemap ? locs > 0 || 'warn' : false, sitemap ? `${locs} endereços no sitemap.` : 'Sem sitemap.', 'Gerar um sitemap com todas as páginas importantes.');
  const gen = decode(pick(meta('name', 'generator') || '', 'content') || '');
  x('tecnico', 'generator', 'Versão do sistema escondida', !/\d/.test(gen) || 'warn', gen ? `Mostra «${gen.slice(0, 50)}».` : 'Não mostra o sistema usado.', 'Esconder a versão do WordPress ou de outro sistema: facilita ataques.');
  const deprecated = /<(font|center|marquee|frameset|blink)\b|\.swf\b/i.test(body);
  x('tecnico', 'deprecated', 'Sem código obsoleto', !deprecated, deprecated ? 'Usa etiquetas antigas (font, center, marquee ou Flash).' : 'Sem etiquetas obsoletas.', 'Substituir etiquetas antigas por CSS.');
  x('tecnico', 'manifest', 'Ficheiro web manifest', hasRel('manifest') || 'warn', hasRel('manifest') ? 'Tem manifest.' : 'Sem manifest.', 'Adicionar site.webmanifest com o nome e os ícones do site.');
  x('tecnico', 'apple-icon', 'Ícone para iPhone', hasRel('apple-touch-icon') || 'warn', hasRel('apple-touch-icon') ? 'Tem apple-touch-icon.' : 'Sem apple-touch-icon.', 'Adicionar um apple-touch-icon de 180×180.');

  // --- Conteúdo
  const titles = (head.match(/<title\b/gi) || []).length, descs = metas.filter((m) => (pick(m, 'name') || '').toLowerCase() === 'description').length;
  x('conteudo', 'dup-meta', 'Um só título e uma só descrição', titles <= 1 && descs <= 1, `${titles} títulos e ${descs} descrições.`, 'Deixar só um <title> e uma meta description por página.');
  const title = decode((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]).toLowerCase();
  const h1 = decode(((body.match(/<h1\b[\s\S]*?<\/h1>/i) || [''])[0]).replace(/<[^>]+>/g, ' ')).toLowerCase();
  const words = (s) => new Set(s.split(/[^a-zà-ÿ0-9]+/).filter((w) => w.length > 3));
  const tw = words(title), shared = [...words(h1)].filter((w) => tw.has(w)).length;
  x('conteudo', 'title-h1', 'Título e H1 falam do mesmo', !h1 || !title ? 'warn' : shared > 0 || 'warn', shared ? 'O H1 repete palavras do título.' : 'O H1 e o título não têm palavras em comum.', 'Usar no H1 as mesmas palavras principais do título (serviço e zona).');
  const levels = (body.match(/<h[1-6]\b/gi) || []).map((t) => +t[2]);
  const skip = levels.some((l, i) => i > 0 && l > levels[i - 1] + 1);
  x('conteudo', 'headings', 'Hierarquia de títulos', !levels.length ? 'warn' : !skip || 'warn', skip ? 'Há títulos que saltam níveis (por exemplo H2 para H4).' : `${levels.length} títulos bem ordenados.`, 'Usar H1, H2 e H3 por ordem, sem saltar níveis.');
  const ratio = html.length ? text.length / html.length : 0;
  x('conteudo', 'ratio', 'Proporção de texto', ratio >= 0.1 ? true : ratio >= 0.05 ? 'warn' : false, `${Math.round(ratio * 100)}% do código é texto visível.`, 'Mais texto útil e menos código: o Google precisa de texto para perceber a página.');
  const internal = hrefs.filter((h) => h.startsWith('/') && !h.startsWith('//') || h.includes(host)).length;
  x('conteudo', 'internal', 'Ligações internas', internal >= 5 ? true : internal >= 2 ? 'warn' : false, `${internal} ligações para outras páginas do site.`, 'Ligar a página principal às páginas de serviços, contactos e trabalhos.');
  const empty = anchors.filter((a) => !/tabindex=["']?-1|aria-hidden=["']?true/i.test(a) && !decode(a.replace(/<img\b[^>]*alt=["'][^"']+["'][^>]*>/gi, 'img').replace(/<[^>]+>/g, '')) && !/aria-label|title=/i.test(a)).length;
  x('conteudo', 'empty-links', 'Ligações com texto', empty === 0 ? true : empty <= 3 ? 'warn' : false, `${empty} ligações sem texto nem descrição.`, 'Dar texto ou aria-label a cada ligação (ícones incluídos).');
  const ogDesc = !!meta('property', 'og:description'), tw2 = !!meta('name', 'twitter:card');
  x('conteudo', 'og-desc', 'Descrição para as redes', ogDesc || 'warn', ogDesc ? 'Tem og:description.' : 'Sem og:description.', 'Adicionar og:description para a pré-visualização no WhatsApp e no Facebook.');
  x('conteudo', 'twitter', 'Cartão de pré-visualização (X/Twitter)', tw2 || 'warn', tw2 ? 'Tem twitter:card.' : 'Sem twitter:card.', 'Adicionar <meta name="twitter:card" content="summary_large_image">.');
  const kw = !!meta('name', 'keywords');
  x('conteudo', 'keywords', 'Sem meta keywords', !kw || 'warn', kw ? 'Usa meta keywords, que o Google ignora há anos.' : 'Não usa meta keywords.', 'Remover a meta keywords e pôr as palavras no texto da página.');
  const cy = (text.match(/(?:©|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i) || [])[1];
  x('conteudo', 'year', 'Site atualizado', !cy ? 'warn' : +cy >= year - 1 || 'warn', cy ? `O rodapé diz ${cy}.` : 'Não encontrámos o ano no rodapé.', 'Atualizar o ano e o conteúdo: um site parado parece um negócio parado.');

  // --- Velocidade
  const enc = hd.get('content-encoding') || '';
  x('velocidade', 'compress', 'Compressão (gzip/brotli)', /gzip|br|zstd|deflate/i.test(enc), enc ? `Comprimido com ${enc}.` : 'O HTML vai sem compressão.', 'Ativar a compressão gzip ou brotli no servidor.');
  const blocking = (head.match(/<script\b[^>]*\bsrc=[^>]*>/gi) || []).filter((s) => !/\b(async|defer)\b|type=["']?module/i.test(s)).length;
  x('velocidade', 'blocking', 'Scripts que bloqueiam o carregamento', blocking === 0 ? true : blocking <= 2 ? 'warn' : false, `${blocking} scripts no <head> sem async/defer.`, 'Carregar os scripts com defer ou async, ou movê-los para o fim.');
  const ext = scripts.filter((s) => /\bsrc=/i.test(s)).length;
  x('velocidade', 'scripts', 'Número de scripts', ext <= 15 ? true : ext <= 30 ? 'warn' : false, `${ext} ficheiros JavaScript.`, 'Retirar plugins e scripts que não são precisos.');
  const css = links.filter((l) => /stylesheet/i.test(l)).length;
  x('velocidade', 'css', 'Número de folhas de estilo', css <= 6 ? true : css <= 12 ? 'warn' : false, `${css} ficheiros CSS.`, 'Juntar as folhas de estilo e retirar as que não são usadas.');
  const lazy = imgs.filter((i) => /loading=["']?lazy/i.test(i)).length;
  x('velocidade', 'lazy', 'Imagens carregadas quando aparecem', imgs.length <= 4 || lazy > 0 || 'warn', `${lazy} de ${imgs.length} imagens com loading="lazy".`, 'Usar loading="lazy" nas imagens abaixo do primeiro ecrã.');
  const modern = imgs.filter((i) => /\.(webp|avif)\b|format=(webp|avif)/i.test(i)).length + (html.match(/<source[^>]*type=["']image\/(webp|avif)/gi) || []).length;
  x('velocidade', 'formats', 'Imagens em formato moderno', !imgs.length || modern > 0 || 'warn', imgs.length ? `${modern} imagens em WebP ou AVIF.` : 'Sem imagens.', 'Converter as imagens para WebP ou AVIF: ficam muito mais leves.');
  const dims = imgs.filter((i) => /\bwidth=/i.test(i) && /\bheight=/i.test(i)).length;
  x('velocidade', 'dims', 'Imagens com tamanho definido', !imgs.length || dims / imgs.length >= 0.8 ? true : 'warn', imgs.length ? `${dims} de ${imgs.length} imagens com largura e altura.` : 'Sem imagens.', 'Indicar width e height nas imagens para a página não «saltar» ao carregar.');

  // --- Segurança
  const hsts = !!hd.get('strict-transport-security');
  x('seguranca', 'hsts', 'HTTPS obrigatório (HSTS)', !https ? false : hsts || 'warn', hsts ? 'Tem HSTS.' : 'Sem HSTS.', 'Ativar o cabeçalho Strict-Transport-Security.');
  const secH = ['x-content-type-options', 'referrer-policy'].filter((k) => hd.get(k)).length + (hd.get('x-frame-options') || /frame-ancestors/i.test(hd.get('content-security-policy') || '') ? 1 : 0);
  x('seguranca', 'headers', 'Cabeçalhos de segurança', secH === 3 ? true : secH >= 1 ? 'warn' : false, `${secH} de 3 cabeçalhos básicos (nosniff, referrer, frame).`, 'Ativar X-Content-Type-Options, Referrer-Policy e X-Frame-Options.');
  const mixed = https && /<(?:img|script|iframe|source|video|audio)\b[^>]*\bsrc=["']http:\/\/|<link\b[^>]*stylesheet[^>]*href=["']http:\/\//i.test(html);
  x('seguranca', 'mixed', 'Sem conteúdo misto', !mixed, mixed ? 'A página carrega ficheiros por http:// dentro de https.' : 'Tudo carregado por https.', 'Trocar todos os endereços http:// de imagens e scripts por https://.');
  const unsafe = anchors.filter((a) => /target=["']?_blank/i.test(a) && !/noopener|noreferrer/i.test(a)).length;
  x('seguranca', 'noopener', 'Ligações externas seguras', unsafe === 0 || 'warn', `${unsafe} ligações para fora sem rel="noopener".`, 'Acrescentar rel="noopener" às ligações que abrem noutro separador.');

  // --- Presença local e legal
  x('local', 'biz-schema', 'Dados da empresa para o Google', bizType ? true : types.size ? 'warn' : false, bizType ? `Tipo ${bizType}.` : types.size ? `Só tem ${[...types].slice(0, 3).join(', ')}.` : 'Sem dados da empresa.', 'Adicionar LocalBusiness (ou o tipo do negócio) com nome, morada, telefone e horário.');
  x('local', 'ld-valid', 'Dados estruturados sem erros', ldBad === 0 || false, ldBad ? `${ldBad} blocos JSON-LD com erros.` : 'Os dados estruturados leem-se bem.', 'Corrigir o JSON-LD (validar em validator.schema.org).');
  x('local', 'nap', 'Morada e telefone nos dados', /"address"/.test(ldText) && /"telephone"/.test(ldText) ? true : /"address"|"telephone"/.test(ldText) ? 'warn' : false, 'Nome, morada e telefone iguais no site e no Google ajudam no Maps.', 'Pôr morada e telefone nos dados estruturados.');
  x('local', 'hours', 'Horário', /openingHours/i.test(ldText) || /hor[áa]rio|aberto|segunda|seg\s*[-–a]/i.test(text) || 'warn', 'Quem procura «perto de mim» quer saber se está aberto.', 'Mostrar o horário na página e nos dados estruturados.');
  x('local', 'map', 'Mapa ou morada', has(/google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google/i) || /<iframe[^>]*google\.[a-z.]+\/maps/i.test(html) || /\b\d{4}-\d{3}\b/.test(text) || 'warn', 'Um mapa ou a morada completa ajudam o cliente a chegar.', 'Pôr a morada com código postal e um link para o Google Maps.');
  x('local', 'privacy', 'Política de privacidade', has(/privacidad|privacy|rgpd|gdpr|datenschutz/i) || /privacidade|privacy/i.test(text) || false, 'Obrigatória pelo RGPD quando há formulários ou estatísticas.', 'Criar uma página de privacidade e ligá-la no rodapé.');
  x('local', 'complaints', 'Livro de Reclamações', has(/livroreclamacoes/i) || /livro de reclama/i.test(text) || 'warn', 'Obrigatório em Portugal para quem vende ao consumidor.', 'Adicionar o link para livroreclamacoes.pt no rodapé.');

  // --- Contactos e conversão
  x('conversao', 'tel', 'Ligar com um toque', has(/^tel:/i) || false, has(/^tel:/i) ? 'Tem link de telefone.' : 'O telefone não é clicável.', 'Pôr o telefone como link tel:, para ligar direto do telemóvel.');
  x('conversao', 'whatsapp', 'WhatsApp', has(/wa\.me|whatsapp\.com|api\.whatsapp/i) || 'warn', has(/wa\.me|whatsapp/i) ? 'Tem WhatsApp.' : 'Sem botão de WhatsApp.', 'Adicionar um botão de WhatsApp: muitos clientes preferem escrever.');
  x('conversao', 'email', 'Email clicável', has(/^mailto:/i) || 'warn', has(/^mailto:/i) ? 'Tem link de email.' : 'Sem email clicável.', 'Pôr o email como link mailto:.');
  x('conversao', 'form', 'Formulário de contacto', /<form\b/i.test(body) || has(/contact|contato|contacto|orcamento|orçamento/i) || 'warn', /<form\b/i.test(body) ? 'Tem formulário.' : 'Sem formulário na página.', 'Pôr um formulário curto de pedido de contacto ou orçamento.');
  const socials = ['instagram.com', 'facebook.com', 'linkedin.com', 'tiktok.com', 'youtube.com'].filter((s) => hrefs.some((h) => h.includes(s)));
  x('conversao', 'social', 'Ligação às redes sociais', socials.length > 0 || 'warn', socials.length ? `Liga a ${socials.join(', ')}.` : 'Sem ligações às redes.', 'Ligar ao Instagram, Facebook ou LinkedIn do negócio.');
  const analytics = /googletagmanager|google-analytics|gtag\(|plausible|matomo|clarity\.ms|fbq\(/i.test(html);
  x('conversao', 'analytics', 'Estatísticas de visitas', analytics || 'warn', analytics ? 'Mede as visitas.' : 'Não encontrámos estatísticas no código da página.', 'Instalar o Google Analytics (com aviso de cookies) para saber de onde vêm os clientes.');

  // --- Pesquisa com IA
  x('ia', 'llms', 'Ficheiro llms.txt', pr.llms || 'warn', pr.llms ? 'Tem llms.txt.' : 'Sem llms.txt.', 'Criar /llms.txt com o resumo do negócio para o ChatGPT e outros assistentes.');
  const ai = ['gptbot', 'oai-searchbot', 'chatgpt-user', 'claudebot', 'perplexitybot', 'google-extended'].filter((b) => blocked.has(b));
  x('ia', 'ai-bots', 'Assistentes de IA podem ler o site', ai.length === 0 || false, ai.length ? `O robots.txt bloqueia ${ai.join(', ')}.` : 'Nenhum assistente de IA bloqueado.', 'Deixar o GPTBot, o ClaudeBot e o PerplexityBot ler o site, para o negócio poder ser recomendado.');
  x('ia', 'faq', 'Perguntas frequentes', types.has('FAQPage') || /perguntas frequentes|faq/i.test(text) || 'warn', types.has('FAQPage') ? 'Tem FAQ com dados estruturados.' : 'Sem perguntas frequentes marcadas.', 'Responder às perguntas dos clientes numa secção FAQ com dados FAQPage.');
  return out;
}

// What the visitor sees about the full report: how many checks, how many problems, per category
function summary(extra) {
  const cats = {};
  for (const c of extra) if (c.status !== 'ok') cats[c.cat] = (cats[c.cat] || 0) + 1;
  return { total: extra.length, problems: Object.values(cats).reduce((a, b) => a + b, 0), cats };
}

module.exports = async function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  const lang = LANGS.includes(q.get('lang')) ? q.get('lang') : 'pt', li = LANGS.indexOf(lang);
  const send = (code, body) => {
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', code === 200 ? 'public, s-maxage=600' : 'no-store');
    res.end(JSON.stringify(body));
  };
  const fail = (code, key) => send(code, { error: ERR[key][li] });
  let input = (q.get('url') || '').trim();
  if (!input || input.length > 300) return fail(400, 'empty');
  // always try https first (falls back to http below), so an old http:// link isn't scored as "no HTTPS"
  input = 'https://' + input.replace(/^https?:\/\//i, '');
  let target;
  try { target = new URL(input); } catch { return fail(400, 'invalid'); }
  if (!target.hostname.includes('.')) return fail(400, 'invalid');

  try {
    let page;
    try { page = await get(target.href); } catch (e) {
      if (target.protocol === 'https:' && !['blocked', 'domain'].includes(e.key)) { target.protocol = 'http:'; page = await get(target.href); } else throw e;
    }
    // a bot wall or an error page is not the site: say so instead of scoring it
    // some walls answer 200 ("Checking your browser..."), so look at the <title> too
    const title = (page.text.match(/<title[^>]*>([^<]*)/i) || [])[1] || '';
    const wall = page.headers.get('cf-mitigated') || /just a moment|attention required|checking your browser|security checkpoint|captcha/i.test(page.status >= 400 ? page.text.slice(0, 5000) : title);
    if (wall) return fail(422, 'shield');
    if (page.status >= 400) {
      if (page.status === 403 || page.status === 429) return fail(422, 'shield');
      return send(422, { error: ERR.status[li].replace('{code}', page.status) });
    }
    if (!/html/i.test(page.headers.get('content-type') || '')) return fail(422, 'html');
    const [{ robots, sitemap }, pr] = await Promise.all([robotsAndSitemap(page.url.origin), probes(page.url)]);
    const extra = analyseExtra(page, robots, sitemap, pr);
    // the visitor sees the 19 checks plus only the size of the full report; the details come with the report
    send(200, { url: page.url.href, ...analyse(page, !!robots, !!sitemap, lang), extra: summary(extra) });
  } catch (e) {
    fail(502, e.name === 'AbortError' ? 'timeout' : e.key && ERR[e.key] ? e.key : 'open');
  }
};

module.exports.isPrivateIp = isPrivateIp;
module.exports.analyse = analyse;
module.exports.analyseExtra = analyseExtra;
module.exports.summary = summary;
module.exports.CATS = CATS;
module.exports.internals = { get, robotsAndSitemap, probes };
