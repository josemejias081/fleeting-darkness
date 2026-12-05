# Fleeting Darkness

Almanaque astronómico interactivo y bilingüe (español/inglés): eclipses, lluvias
de estrellas, conjunciones y noticias, con **datos calculados**, no copiados.

## Puesta en marcha
```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # genera el sitio estático en dist/
```
Requiere Node 18.17+ (recomendado Node 22, ver `.nvmrc`).
Astro está fijado en 5.7.14 porque es el último que funciona con Node 18.19;
al actualizar a Node 22 se puede subir.

## Cómo está organizado
| Carpeta | Qué hay |
|---|---|
| `src/pages/[lang]/` | Una página por sección. `[lang]` se convierte en `es` o `en`. |
| `src/pages/[lang]/events/[id].astro` | Ficha de cada fenómeno (eclipses 2020–2035, lluvias 2025–2030). |
| `src/lib/events.ts` | **Motor astronómico**: eclipses y lluvias con astronomy-engine. |
| `src/lib/format.ts` | Fechas, coordenadas y nombres en cada idioma. |
| `src/lib/moon.ts` | Dibujo SVG de la fase lunar. |
| `src/data/meteor-showers.json` | Parámetros de las lluvias (IMO). |
| `src/i18n/ui.ts` | Todos los textos de la interfaz en ES/EN y la lista de secciones. |
| `src/components/` | Cabecera, pie, encabezados de capítulo, huecos "en construcción". |
| `src/styles/global.css` | Colores, tipografía y utilidades. Reglas en `DESIGN.md`. |

## Cómo funcionan los datos
- Los fenómenos se calculan **dos veces**: al compilar (para que la página tenga
  contenido sin JavaScript y Google la indexe) y en el navegador (para que la
  lista siempre empiece "hoy", aunque el sitio se compilara hace días).
- Lluvias de estrellas: el máximo ocurre cuando el Sol alcanza cierta longitud
  eclíptica; `SearchSunLongitude` encuentra ese instante para cada año.
- Verificado: el eclipse total del 2 ago 2027 sale con máximo en
  25.5° N 33.2° E a las 10:06–10:07 UTC, igual que el catálogo de la NASA.

## Añadir un texto traducido
1. Añade la clave en `ui.es` y `ui.en` dentro de `src/i18n/ui.ts`.
2. Úsala en una página: `t('mi.clave')`.

## Fases
1. ✅ Diseño, estructura bilingüe, portada con datos reales, calendario con filtros
2. Motor: conjunciones, alineaciones, salida/puesta, ubicación del usuario
3. Cielo interactivo (planetario)
4. Eclipses: mapa con franja, animación de la sombra, atlas 2000–2100
5. Buscador avanzado, "Mi cielo", exportar a calendario
6. Noticias diarias (GitHub Actions + Spaceflight News API + DeepL)
7. Accesibilidad, rendimiento y publicación en Cloudflare Pages
