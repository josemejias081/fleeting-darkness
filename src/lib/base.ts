/**
 * Ruta base del sitio. En GitHub Pages el sitio vive en una subcarpeta
 * (p. ej. usuario.github.io/fleeting-darkness/), así que todas las rutas
 * internas deben pasar por withBase(). Con dominio propio, BASE queda vacía.
 */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** "/data/sky.json" → "/fleeting-darkness/data/sky.json" */
export const withBase = (path: string) => `${BASE}${path.startsWith('/') ? path : `/${path}`}`;

/** "/fleeting-darkness/es/sky/" → "/es/sky/" */
export const stripBase = (pathname: string) => (BASE && pathname.startsWith(BASE) ? pathname.slice(BASE.length) || '/' : pathname);
