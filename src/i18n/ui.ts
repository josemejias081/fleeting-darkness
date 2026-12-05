import { withBase } from '../lib/base';

/**
 * Textos de la interfaz en los dos idiomas.
 * Para añadir un texto: agrégalo en `es` y en `en` con la misma clave.
 */
export const languages = { es: 'Español', en: 'English' } as const;
export type Lang = keyof typeof languages;

/** Secciones del sitio, en el orden en que aparecen en el menú. */
export const sections = [
  { key: 'home', path: '' },
  { key: 'sky', path: 'sky' },
  { key: 'events', path: 'events' },
  { key: 'eclipses', path: 'eclipses' },
  { key: 'news', path: 'news' },
  { key: 'learn', path: 'learn' },
  { key: 'mysky', path: 'my-sky' },
] as const;

export const ui = {
  es: {
    'site.tagline': 'Almanaque del cielo, calculado al momento',
    'nav.home': 'Esta noche',
    'nav.sky': 'Cielo',
    'nav.events': 'Fenómenos',
    'nav.eclipses': 'Atlas de eclipses',
    'nav.news': 'Noticias',
    'nav.learn': 'Aprende',
    'nav.mysky': 'Mi cielo',
    'night.on': 'Visión nocturna',
    'night.hint': 'Pasa el sitio a rojo para no perder la adaptación a la oscuridad',
    'clock.utc': 'UTC',
    'clock.jd': 'DJ',
    'type.solar': 'Eclipse solar',
    'type.lunar': 'Eclipse lunar',
    'type.meteor': 'Lluvia de estrellas',
    'type.conjunction': 'Conjunción',
    'type.alignment': 'Alineación',
    'body.Sun': 'Sol', 'body.Moon': 'Luna', 'body.Mercury': 'Mercurio', 'body.Venus': 'Venus',
    'body.Mars': 'Marte', 'body.Jupiter': 'Júpiter', 'body.Saturn': 'Saturno',
    'side.evening': 'al anochecer', 'side.morning': 'al amanecer', 'side.night': 'casi toda la noche',
    'sep': 'separación',
    'kind.total': 'total',
    'kind.annular': 'anular',
    'kind.partial': 'parcial',
    'kind.penumbral': 'penumbral',
    'home.next': 'Próximo eclipse total de Sol',
    'home.in': 'Faltan',
    'home.days': 'días',
    'home.greatest': 'Máximo eclipse en',
    'home.moon': 'La Luna hoy',
    'home.illum': 'iluminada',
    'home.nextFull': 'Próxima llena',
    'home.nextNew': 'Próxima nueva',
    'home.upcoming': 'Próximos fenómenos',
    'home.all': 'Ver el calendario completo',
    'home.news': 'Del día',
    'col.date': 'Fecha (UTC)',
    'col.type': 'Tipo',
    'col.what': 'Fenómeno',
    'col.detail': 'Dato clave',
    'zhr': 'meteoros/h en el máximo',
    'soon': 'En construcción',
    'soon.phase': 'Llega en la fase',
    'footer.data': 'Cálculos: astronomy-engine · Estrellas: Hipparcos vía d3-celestial · Lluvias: IMO · Noticias: Spaceflight News API, NASA, ESA',
    'footer.built': 'Sin anuncios, sin rastreadores.',
  },
  en: {
    'site.tagline': 'A sky almanac, computed on the spot',
    'nav.home': 'Tonight',
    'nav.sky': 'Sky',
    'nav.events': 'Events',
    'nav.eclipses': 'Eclipse atlas',
    'nav.news': 'News',
    'nav.learn': 'Learn',
    'nav.mysky': 'My sky',
    'night.on': 'Night vision',
    'night.hint': 'Turns the site red to preserve your dark adaptation',
    'clock.utc': 'UTC',
    'clock.jd': 'JD',
    'type.solar': 'Solar eclipse',
    'type.lunar': 'Lunar eclipse',
    'type.meteor': 'Meteor shower',
    'type.conjunction': 'Conjunction',
    'type.alignment': 'Alignment',
    'body.Sun': 'Sun', 'body.Moon': 'Moon', 'body.Mercury': 'Mercury', 'body.Venus': 'Venus',
    'body.Mars': 'Mars', 'body.Jupiter': 'Jupiter', 'body.Saturn': 'Saturn',
    'side.evening': 'after sunset', 'side.morning': 'before sunrise', 'side.night': 'most of the night',
    'sep': 'separation',
    'kind.total': 'total',
    'kind.annular': 'annular',
    'kind.partial': 'partial',
    'kind.penumbral': 'penumbral',
    'home.next': 'Next total solar eclipse',
    'home.in': 'In',
    'home.days': 'days',
    'home.greatest': 'Greatest eclipse at',
    'home.moon': 'The Moon today',
    'home.illum': 'illuminated',
    'home.nextFull': 'Next full',
    'home.nextNew': 'Next new',
    'home.upcoming': 'Coming up',
    'home.all': 'See the full calendar',
    'home.news': 'Today',
    'col.date': 'Date (UTC)',
    'col.type': 'Type',
    'col.what': 'Event',
    'col.detail': 'Key figure',
    'zhr': 'meteors/h at peak',
    'soon': 'Under construction',
    'soon.phase': 'Arrives in phase',
    'footer.data': 'Computation: astronomy-engine · Stars: Hipparcos via d3-celestial · Showers: IMO · News: Spaceflight News API, NASA, ESA',
    'footer.built': 'No ads, no trackers.',
  },
} as const;

export type UIKey = keyof (typeof ui)['es'];

/** Devuelve la función de traducción para un idioma: t('nav.sky') */
export function useT(lang: Lang) {
  return (key: UIKey) => ui[lang][key] ?? ui.es[key];
}

/** Rutas estáticas para páginas bajo /[lang]/ */
export const langPaths = () => (Object.keys(languages) as Lang[]).map((lang) => ({ params: { lang } }));

/** Construye una URL interna en el idioma dado: href('es', 'sky') → /es/sky/ */
export const href = (lang: Lang, path = '') => withBase(`/${lang}/${path ? path.replace(/^\/|\/$/g, '') + '/' : ''}`);
