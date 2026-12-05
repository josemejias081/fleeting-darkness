/**
 * Acceso a las noticias (src/data/news.json, generado por `npm run news`).
 */
import data from '../data/news.json';
import type { Lang } from '../i18n/ui';

export type Topic = 'solar-system' | 'exoplanets' | 'sun' | 'cosmos' | 'exploration' | 'other';
export interface NewsItem {
  id: string; url: string; source: string; published: string; topic: Topic;
  title: string; summary: string; title_es?: string; summary_es?: string;
  tr?: 'argos' | 'azure' | 'google';
}
export interface Apod {
  date: string; title: string; explanation: string; url: string; hdurl?: string;
  media_type: string; copyright?: string; title_es?: string; explanation_es?: string;
  page?: string; alt?: string;
}

export const news = data as unknown as { updated: string; apod: Apod | null; items: NewsItem[] };

export const TOPICS: Topic[] = ['cosmos', 'solar-system', 'exoplanets', 'sun', 'exploration', 'other'];
export const topicLabel: Record<Lang, Record<Topic, string>> = {
  es: { cosmos: 'Estrellas y galaxias', 'solar-system': 'Sistema Solar', exoplanets: 'Exoplanetas', sun: 'El Sol', exploration: 'Exploración', other: 'Otros' },
  en: { cosmos: 'Stars & galaxies', 'solar-system': 'Solar System', exoplanets: 'Exoplanets', sun: 'The Sun', exploration: 'Exploration', other: 'Other' },
};

/** Texto en el idioma pedido; si falta la traducción, el original y una marca. */
export function localized(it: NewsItem, lang: Lang) {
  if (lang === 'es' && it.title_es) return { title: it.title_es, summary: it.summary_es || it.summary, original: false };
  return { title: it.title, summary: it.summary, original: lang === 'es' };
}

/** Portada: lo más reciente, dando prioridad a la astronomía sobre la industria espacial. */
export function headlines(n = 4): NewsItem[] {
  const astro = news.items.filter((i) => i.topic !== 'exploration' && i.topic !== 'other');
  return [...astro.slice(0, n), ...news.items.filter((i) => !astro.includes(i))].slice(0, n)
    .sort((a, b) => b.published.localeCompare(a.published));
}

/** Enlace a la página de APOD de ese día: apod.nasa.gov/apod/apAAMMDD.html */
export const apodPage = (date: string) => `https://apod.nasa.gov/apod/ap${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}.html`;

export const engineName = { argos: 'Argos Translate', azure: 'Microsoft Translator', google: 'Google Translate' } as const;
/** Motores que han traducido las noticias actuales (para el pie de la página). */
export const engines = () => [...new Set(news.items.map((i) => i.tr).filter(Boolean))].map((e) => engineName[e!]);
