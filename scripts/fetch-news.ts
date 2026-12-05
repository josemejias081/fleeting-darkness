/**
 * Recoge las noticias del día y la imagen astronómica del día (APOD),
 * las clasifica por tema y traduce al español lo nuevo.
 * Escribe src/data/news.json, que el sitio lee al compilar.
 *
 *   npm run news
 *
 * Variables de entorno (opcionales):
 * Traducción: se usa el primer motor disponible (o el que indique TRANSLATOR):
 *   AZURE_TRANSLATOR_KEY (+ AZURE_TRANSLATOR_REGION)  Microsoft Translator, plan F0 gratis (2 M caracteres/mes)
 *   GOOGLE_TRANSLATE_API_KEY                           Google Cloud Translation (500.000 caracteres/mes gratis)
 *   (sin claves)                                       Argos Translate, local y gratis (scripts/translate_argos.py)
 *   TRANSLATOR=none                                    no traducir
 *   ARGOS_PYTHON   intérprete de Python con ctranslate2 y sentencepiece (por defecto "python3")
 *
 * Derechos: solo se guarda el titular, un resumen breve y el enlace al original.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Variables de un archivo .env local, si existe (no se sube a git)
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const OUT = 'src/data/news.json';
const KEEP_DAYS = 60;
const MAX_ITEMS = 400;
// Noticias traducidas por ejecución: con servicios de pago por uso cuidamos el
// límite gratuito; con Argos (local) solo limitamos el tiempo de la tarea.
const MAX_TRANSLATE_API = 30;
const MAX_TRANSLATE_LOCAL = 80;
const SUMMARY_MAX = 280;
const UA = 'fleeting-darkness-news/1.0 (+https://github.com)';

export type Topic = 'solar-system' | 'exoplanets' | 'sun' | 'cosmos' | 'exploration' | 'other';
export interface NewsItem {
  id: string; url: string; source: string; published: string; topic: Topic;
  title: string; summary: string; title_es?: string; summary_es?: string;
  /** Motor que hizo la traducción */
  tr?: Engine;
}
export interface Apod {
  date: string; title: string; explanation: string; url: string; hdurl?: string;
  media_type: string; copyright?: string; title_es?: string; explanation_es?: string; tr?: Engine;
  page?: string; alt?: string;
}
interface NewsFile { updated: string; apod: Apod | null; items: NewsItem[] }

// ---------- Utilidades ----------
const hash = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 12);
/** Convierte entidades HTML (&lt; &amp; &#8217;…) en caracteres. */
const entities = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

/**
 * HTML → texto plano. Algunos RSS (NOIRLab, ESA/Webb) envían el HTML escapado
 * (&lt;img …&gt;): por eso primero convertimos entidades y LUEGO quitamos
 * etiquetas, dos veces por si venía doblemente escapado.
 */
const decode = (s: string) => {
  let t = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  for (let i = 0; i < 2; i++) t = entities(t).replace(/<[^>]*>/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
};

/** "Photo Release: X" / "Science Release: X" → "X" (prefijos de las notas de prensa) */
const stripPrefix = (t: string) => t.replace(/^(Photo|Science|Organi[sz]ation|Image|Picture of the Week|Announcement)\s+Release:\s*/i, '');

/** Quita coletillas de WordPress ("The post X appeared first on Y.") y recorta. */
const clean = (s: string) => s.replace(/\s*The post .{0,300}? appeared first on .+$/i, '').replace(/\s*\[(…|\.\.\.)\]\s*$/, '…').trim();
const clip = (s: string, n = SUMMARY_MAX) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)) + '…');

async function get(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r;
}

// ---------- Temas por palabras clave (el orden importa) ----------
const RULES: [Topic, RegExp][] = [
  ['exoplanets', /exoplanet|planets? (around|orbiting)|habitable zone|trappist|super-earth|hot jupiter|tess\b/i],
  ['sun', /\bsun\b|solar (flare|wind|storm|cycle|maximum|activity|orbiter)|aurora|space weather|coronal|\bcme\b|parker solar|sunspot/i],
  ['cosmos', /galax|black hole|universe|cosmic|cosmolog|dark (matter|energy)|big bang|quasar|supernova|nebula|star cluster|neutron star|pulsar|gravitational wave|milky way|\bstars?\b|webb|hubble|euclid|eso\b|telescope/i],
  ['solar-system', /\bmars\b|martian|\bmoon\b|lunar|jupiter|saturn|venus|mercury|uranus|neptune|pluto|asteroid|comet|meteor|europa|titan|enceladus|ganymede|io\b|ceres|kuiper|eclipse/i],
  ['exploration', /launch|rocket|starship|falcon|crew|astronaut|space station|\biss\b|satellite|mission|spacecraft|lander|rover|orbit|artemis|spacex|blue origin|esa\b|nasa\b|isro|jaxa|cnsa/i],
];
const classify = (text: string): Topic => RULES.find(([, re]) => re.test(text))?.[0] ?? 'other';

// ---------- Fuentes ----------
async function spaceflightNews(): Promise<NewsItem[]> {
  const r = await get('https://api.spaceflightnewsapi.net/v4/articles/?limit=40&ordering=-published_at');
  const d = (await r.json()) as { results: { title: string; url: string; summary: string; news_site: string; published_at: string }[] };
  return d.results.filter((a) => !/^APOD:/i.test(a.title)).map((a) => ({
    id: hash(a.url), url: a.url, source: a.news_site, published: a.published_at,
    title: decode(a.title), summary: clip(clean(decode(a.summary))), topic: classify(`${a.title} ${a.summary}`),
  }));
}

/** En fuentes de astronomía, lo que no encaja en otro tema es "cosmos", no "exploración". */
const astro = (t: Topic): Topic => (t === 'exploration' || t === 'other' ? 'cosmos' : t);

/** RSS 2.0 mínimo (sin dependencias). */
async function rss(url: string, source: string): Promise<NewsItem[]> {
  const xml = await (await get(url)).text();
  const items = xml.split('<item>').slice(1).map((chunk) => {
    const tag = (n: string) => chunk.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1] ?? '';
    const link = decode(tag('link'));
    let summary = decode(tag('description'));
    // Si <description> viene vacía o es un texto genérico, tomamos el primer párrafo real del contenido
    if (!summary || /appeared first on/i.test(summary)) {
      const paras = [...tag('content:encoded').matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => decode(m[1])).filter((p) => p.length > 80 && !/appeared first on/i.test(p));
      summary = paras[0] ?? '';
    }
    const title = stripPrefix(decode(tag('title')));
    return {
      id: hash(link), url: link, source, published: new Date(decode(tag('pubDate'))).toISOString(),
      title, summary: clip(clean(summary)), topic: astro(classify(`${title} ${summary}`)),
    } as NewsItem;
  });
  // APOD ya tiene su propio bloque
  // APOD tiene su propio bloque; sin resumen no aporta (p. ej. listados de artículos).
  // Máximo 12 por fuente para que ninguna inunde el listado.
  return items.filter((i) => i.url && i.summary.length > 60 && !/^APOD:/i.test(i.title)).slice(0, 12);
}

/**
 * Imagen astronómica del día. La API antigua (api.nasa.gov/planetary/apod) se
 * archivó el 1 dic 2026; la nueva es un endpoint de science.nasa.gov sin clave.
 */
async function apod(): Promise<Apod | null> {
  const r = await get('https://science.nasa.gov/wp-json/wp/v2/apod-basic');
  const list = (await r.json()) as { date: string; title: string; permalink: string; media_type: string; explanation: string; credit?: string; copyright?: string; alt?: string; hdurl?: string }[];
  const a = list.find((x) => x.media_type === 'image' && x.hdurl) ?? list[0];
  if (!a) return null;
  // Texto: quitamos el "Explanation:" inicial y el avance de "Tomorrow's picture"
  const explanation = decode(a.explanation.replace(/<strong>\s*Explanation:\s*<\/strong>/i, '').replace(/<br\s*\/?>\s*<br\s*\/?>\s*<strong>\s*Tomorrow[\s\S]*$/i, ''));
  // Imagen a 1400 px de ancho (suficiente para la web y mucho más ligera que la original)
  const img = a.hdurl?.replace(/([?&])w=\d+/, '$1w=1400').replace(/([?&])h=\d+&?/, '$1');
  return {
    date: a.date, title: decode(a.title), explanation, url: img ?? '', hdurl: a.hdurl, page: a.permalink,
    media_type: a.media_type, copyright: decode(a.copyright || a.credit || ''), alt: decode(a.alt ?? ''),
  };
}

// ---------- Traducción ----------
type Engine = 'azure' | 'google' | 'argos';

function pickEngine(): Engine | null {
  const forced = process.env.TRANSLATOR?.toLowerCase();
  if (forced === 'none') return null;
  if (forced === 'azure' || forced === 'google' || forced === 'argos') return forced;
  if (process.env.AZURE_TRANSLATOR_KEY) return 'azure';
  if (process.env.GOOGLE_TRANSLATE_API_KEY) return 'google';
  return 'argos';
}
const ENGINE = pickEngine();
let engineDown = false; // si un motor falla (cuota, clave), no insistimos en esta ejecución

async function azure(batch: string[]) {
  const headers: Record<string, string> = { 'Ocp-Apim-Subscription-Key': process.env.AZURE_TRANSLATOR_KEY!, 'Content-Type': 'application/json' };
  if (process.env.AZURE_TRANSLATOR_REGION) headers['Ocp-Apim-Subscription-Region'] = process.env.AZURE_TRANSLATOR_REGION;
  const r = await fetch('https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=es', {
    method: 'POST', headers, body: JSON.stringify(batch.map((Text) => ({ Text }))),
  });
  if (!r.ok) throw new Error(`Azure ${r.status}`);
  return ((await r.json()) as { translations: { text: string }[] }[]).map((x) => x.translations[0]?.text);
}

async function google(batch: string[]) {
  const r = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(process.env.GOOGLE_TRANSLATE_API_KEY!)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: batch, source: 'en', target: 'es', format: 'text' }),
  });
  if (!r.ok) throw new Error(`Google ${r.status}`);
  return ((await r.json()) as { data: { translations: { translatedText: string }[] } }).data.translations.map((x) => x.translatedText);
}

function argos(batch: string[]) {
  const py = process.env.ARGOS_PYTHON || 'python3';
  const res = spawnSync(py, ['-I', 'scripts/translate_argos.py'], { input: JSON.stringify({ texts: batch }), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 15 * 60000 });
  if (res.status !== 0) throw new Error(`Argos: ${(res.stderr || res.error?.message || '').trim().split('\n').pop()}`);
  return JSON.parse(res.stdout) as string[];
}

async function translate(texts: string[]): Promise<(string | undefined)[]> {
  if (!ENGINE || engineDown || !texts.length) return texts.map(() => undefined);
  const size = ENGINE === 'azure' ? 100 : ENGINE === 'google' ? 100 : 200;
  const out: (string | undefined)[] = [];
  for (let i = 0; i < texts.length; i += size) {
    const batch = texts.slice(i, i + size);
    try {
      out.push(...(ENGINE === 'azure' ? await azure(batch) : ENGINE === 'google' ? await google(batch) : argos(batch)));
    } catch (e) {
      console.warn(`Traducción (${ENGINE}) falló: ${(e as Error).message}. Lo pendiente queda en inglés.`);
      engineDown = true;
      out.push(...texts.slice(i).map(() => undefined));
      break;
    }
  }
  return out;
}

// ---------- Principal ----------
async function main() {
  const prev: NewsFile = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { updated: '', apod: null, items: [] };
  // Repasamos lo ya guardado con la limpieza actual; si algo cambia, se retraduce
  for (const it of prev.items) {
    const title = stripPrefix(decode(it.title)), summary = clip(clean(decode(it.summary)));
    if (title !== it.title || summary !== it.summary) {
      Object.assign(it, { title, summary });
      delete it.title_es; delete it.summary_es; delete it.tr;
    }
  }
  const known = new Map(prev.items.map((i) => [i.id, i]));

  const sources: [string, Promise<NewsItem[]>][] = [
    ['Spaceflight News', spaceflightNews()],
    // Observatorios y revistas de astronomía con RSS limpio (contenido CC BY 4.0)
    ['ESO', rss('https://www.eso.org/public/news/feed/', 'ESO')],
    ['NOIRLab', rss('https://noirlab.edu/public/news/feed/', 'NOIRLab')],
    ['ESA/Webb', rss('https://esawebb.org/news/feed/', 'ESA/Webb')],
    ['ESA/Hubble', rss('https://esahubble.org/news/feed/', 'ESA/Hubble')],
    ['AAS Nova', rss('https://aasnova.org/feed/', 'AAS Nova')],
  ];
  const fresh: NewsItem[] = [];
  for (const [name, p] of sources) {
    try { const got = await p; fresh.push(...got); console.log(`${name}: ${got.length}`); }
    catch (e) { console.warn(`${name}: falló (${(e as Error).message}); se conservan las anteriores.`); }
  }

  // Fusionar: lo ya conocido conserva su traducción
  // Lo nuevo se añade; lo conocido conserva su traducción salvo que el texto
  // original haya cambiado (p. ej. tras mejorar la limpieza), y entonces se retraduce.
  for (const it of fresh) {
    const old = known.get(it.id);
    if (!old || old.title !== it.title || old.summary !== it.summary) known.set(it.id, it);
  }
  const cutoff = Date.now() - KEEP_DAYS * 86400000;
  let items = [...known.values()]
    .filter((i) => new Date(i.published).getTime() > cutoff)
    .sort((a, b) => b.published.localeCompare(a.published))
    .slice(0, MAX_ITEMS);

  // Traducir lo nuevo, priorizando astronomía sobre exploración/otros
  const prio: Record<Topic, number> = { cosmos: 0, exoplanets: 0, 'solar-system': 1, sun: 1, exploration: 2, other: 3 };
  const max = ENGINE === 'argos' ? MAX_TRANSLATE_LOCAL : MAX_TRANSLATE_API;
  const pending = items.filter((i) => !i.title_es).sort((a, b) => prio[a.topic] - prio[b.topic] || b.published.localeCompare(a.published)).slice(0, max);
  const tr = await translate(pending.flatMap((i) => [i.title, i.summary || ' ']));
  pending.forEach((it, k) => { if (tr[k * 2]) { it.title_es = tr[k * 2]; it.summary_es = (tr[k * 2 + 1] ?? '').trim(); it.tr = ENGINE!; } });
  console.log(`Traducidas (${ENGINE ?? 'ninguno'}): ${pending.filter((i) => i.title_es).length}/${pending.length}`);

  // APOD: si falla, se mantiene la anterior
  let ap = prev.apod;
  try {
    const a = await apod();
    if (a && a.date !== prev.apod?.date) {
      const [t, x] = await translate([a.title, a.explanation]);
      ap = { ...a, title_es: t, explanation_es: x, tr: t ? ENGINE! : undefined };
    }
  } catch (e) { console.warn(`APOD: falló (${(e as Error).message}); se conserva la anterior.`); }

  const out: NewsFile = { updated: new Date().toISOString(), apod: ap, items };
  writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log(`${items.length} noticias guardadas en ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
