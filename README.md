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
| `src/lib/events.ts` | **Motor astronómico**: reúne eclipses, lluvias, conjunciones y alineaciones por año. |
| `src/lib/events-types.ts` | Tipos de los fenómenos (ligero, sin el motor). |
| `src/lib/events-client.ts` | En el navegador: descarga `/data/events/AAAA.json`. |
| `src/lib/conjunctions.ts` | Conjunciones (planeta–planeta < 3°, Luna–planeta < 1,5°) y alineaciones. |
| `src/lib/tonight.ts` | Qué se ve esta noche desde un lugar: Sol, crepúsculos, Luna y planetas. |
| `src/lib/location.ts` | Ubicación del usuario (guardada, deducida por zona horaria o GPS). |
| `src/lib/sky/sky-view.ts` | **Planetario**: proyección estereográfica en Canvas, arrastre, zoom y clic. |
| `src/lib/sky/catalog.ts` | Carga `public/data/sky.json` (estrellas, líneas, constelaciones). |
| `src/lib/sky/targets.ts` | Buscador, objetivos (`?q=`) y horas especiales (`?t=evening:…`). |
| `src/components/SkyView.astro` | Planetario completo (página Cielo) o compacto (fichas). |
| `src/lib/eclipse/solar-path.ts` | **Sombra de la Luna**: franja, límites, contorno animado y circunstancias locales. |
| `src/lib/eclipse/world-map.ts` | Mapa/globo del mundo en Canvas (d3-geo, Natural Earth 1:110m). |
| `src/components/SolarEclipseMap.astro` | Mapa del eclipse solar con animación y clic. |
| `src/components/LunarEclipse.astro` | Diagrama, contactos y globo de visibilidad del eclipse lunar. |
| `scripts/build-eclipse-atlas.ts` | Genera `public/data/eclipse-atlas.json` (`npm run data:atlas`). |
| `scripts/build-sky-data.py` | Regenera `public/data/sky.json` desde d3-celestial (BSD-3). |
| `src/lib/favorites.ts` | Favoritos en `localStorage` y generación de `.ics` (RFC 5545). |
| `src/lib/visibility.ts` | ¿Se ve este fenómeno desde un lugar? (criterios documentados en el archivo). |
| `src/components/LineChart.astro` | Gráfico de línea SVG con tooltip y tabla accesible. |
| `src/pages/[lang]/search.astro` | Buscador global de fenómenos y objetos (`?q=`). |
| `src/data/cities.json` | Ciudades del selector, con zona horaria. |
| `src/pages/data/events/[year].json.ts` | Genera un JSON por año (2020–2035) al compilar. |
| `src/lib/format.ts` | Fechas, coordenadas y nombres en cada idioma. |
| `src/lib/moon.ts` | Dibujo SVG de la fase lunar. |
| `src/data/meteor-showers.json` | Parámetros de las lluvias (IMO). |
| `src/i18n/ui.ts` | Todos los textos de la interfaz en ES/EN y la lista de secciones. |
| `src/components/` | Cabecera, pie, encabezados de capítulo, huecos "en construcción". |
| `src/styles/global.css` | Colores, tipografía y utilidades. Reglas en `DESIGN.md`. |

## Cómo funcionan los datos
- Los fenómenos se calculan **al compilar** y se guardan en
  `/data/events/AAAA.json`. El navegador descarga esos archivos y filtra
  desde "hoy". Así no tiene que recalcular conjunciones (≈1 s por año).
- Lo que depende del lugar (esta noche, salida/puesta) se calcula **en el
  navegador**, porque cada visitante tiene su ubicación.
- La ubicación nunca sale del navegador: se guarda en `localStorage`.
- Conjunción: mínimo de la separación angular real vista desde el centro de la
  Tierra; se descartan las que ocurren a menos de 12° del Sol (invisibles).
- Alineación: días en que ≥ 4 planetas a simple vista, a más de 15° del Sol y
  del mismo lado (anochecer o amanecer), caben en ≤ 100° de eclíptica.
- Lluvias de estrellas: el máximo ocurre cuando el Sol alcanza cierta longitud
  eclíptica; `SearchSunLongitude` encuentra ese instante para cada año.
- Verificado: el eclipse total del 2 ago 2027 sale con máximo en
  25.5° N 33.2° E a las 10:06–10:07 UTC, igual que el catálogo de la NASA.
  La conjunción Venus–Júpiter del 9 jun 2026 sale a 1,6°, como en los anuarios.
- Franjas verificadas: 2027-08-02 ancho 259 km (NASA 258); 2024-04-08 200 km
  (NASA 198). Cádiz 2 min 53 s de totalidad (IGN: 2 min 54 s); Sevilla parcial
  98 % (IGN/fuentes: 98 %). Eclipse lunar 2026-03-03: contactos al minuto con NASA.
- Limitación: astronomy-engine no distingue eclipses híbridos; aparecen como
  total o anular según su tipo en el máximo.

## Noticias
- `npm run news` descarga y actualiza `src/data/news.json` (últimos 60 días).
- Fuentes: Spaceflight News API (incluye NASA, ESA, SpaceNews…), y los RSS
  de ESO, NOIRLab, ESA/Webb, ESA/Hubble y AAS Nova. Imagen del día: NASA APOD (endpoint nuevo de science.nasa.gov, sin clave).
- Se guarda solo titular, resumen breve (≤ 280 caracteres) y enlace al original.
- Temas: por palabras clave en `scripts/fetch-news.ts` (`RULES`).

### Traducción
Se usa el primer motor configurado:
1. `AZURE_TRANSLATOR_KEY` (+ `AZURE_TRANSLATOR_REGION`): Microsoft Translator, plan F0 (2 M caracteres/mes gratis).
2. `GOOGLE_TRANSLATE_API_KEY`: Google Cloud Translation (500.000 caracteres/mes gratis).
3. Sin claves: **Argos Translate**, local y gratis (`scripts/translate_argos.py`).
   Necesita `pip install -r scripts/requirements-argos.txt`; el modelo (~90 MB)
   se descarga solo la primera vez. Si no está instalado, las noticias quedan en inglés.

En local las claves pueden ir en un archivo `.env` (ver `.env.example`; nunca se sube a git).

## Publicación (GitHub Pages)
- `.github/workflows/deploy.yml` compila y publica en cada push, y cada día a
  las 06:00 UTC recoge noticias, las traduce, las guarda y vuelve a publicar.
- En GitHub: **Settings → Pages → Source: GitHub Actions** (una sola vez).
- Claves opcionales de traducción en **Settings → Secrets and variables → Actions**.
- El sitio vive en `usuario.github.io/fleeting-darkness/`: todas las rutas
  internas pasan por `withBase()` (`src/lib/base.ts`). Para compilar en local
  con esa ruta: `BASE_PATH=/fleeting-darkness npm run build`.

## Contador de visitas
- GoatCounter (`fleeting-darkness.goatcounter.com`): sin cookies, no identifica
  a nadie. Script en `src/components/Footer.astro`, lógica en `src/lib/visits.ts`.
- El pie muestra solo la cifra total. Requiere en GoatCounter: Settings →
  "Allow adding visitor counts on your website". Si no está activo, no se muestra.
- No cuenta las visitas desde `localhost`.

## Enlazar al planetario
`/es/sky/?q=OBJETIVO&t=HORA&fov=GRADOS`
- `q`: `Jupiter`, `Moon`, `star:Sirius`, `con:Ori`, `radiant:PER`, `group:Venus,Jupiter`
- `t`: una fecha ISO, o `evening:ISO`, `morning:ISO`, `night:ISO`, `predawn:ISO`
  (relativas a la puesta/salida del Sol en la ubicación de quien mira)

## Datos de estrellas
`public/data/sky.json` sale del proyecto d3-celestial (licencia BSD-3-Clause,
datos de Hipparcos y la IAU). Para regenerarlo, ver la cabecera de
`scripts/build-sky-data.py`.

## Añadir un texto traducido
1. Añade la clave en `ui.es` y `ui.en` dentro de `src/i18n/ui.ts`.
2. Úsala en una página: `t('mi.clave')`.

## Fases
1. ✅ Diseño, estructura bilingüe, portada con datos reales, calendario con filtros
2. ✅ Conjunciones, alineaciones, "esta noche" con salida/puesta y ubicación
3. ✅ Planetario interactivo y vistas del cielo en las fichas
4. ✅ Eclipses: mapa con franja, animación de la sombra, atlas 2000–2100
5. ✅ Buscador global, "Mi cielo" (favoritos), exportar a calendario (.ics),
   filtro "visible desde mi ubicación" y gráficas de actividad/separación
6. ✅ Noticias diarias (GitHub Actions + Spaceflight News API + RSS de observatorios + Argos Translate)
7. Accesibilidad, rendimiento y publicación en GitHub Pages
