# Fleeting Darkness — sistema de diseño

## Idea
Un **cuaderno de observatorio**: la página es una hoja de almanaque impresa
sobre tinta. Datos precisos en tipografía monoespaciada, titulares editoriales
en serif, filetes finos en lugar de tarjetas y sombras.

## Reglas que no se rompen
1. **Cero degradados.** Ni en fondos, ni en botones, ni en texto. (La única
   excepción técnica es la retícula de `.blueprint`, que son líneas duras de 1px.)
2. **Sin tarjetas flotantes**, sombras difusas ni efecto cristal (blur).
   La estructura se marca con filetes de 1px y con la retícula.
3. **Un solo color de acento** (ámbar sodio). Si todo es ámbar, nada lo es:
   se usa para lo que está "vivo" (cuenta atrás, hora, enlace activo, el máximo).
4. **Los números van en mono** con cifras tabulares (`font-variant-numeric: tabular-nums`).
5. **Sin emojis ni iconos de librería.** Los símbolos son dibujos propios en SVG
   (fase lunar, discos de eclipse) o tipografía.
6. Todo debe funcionar en **modo visión nocturna** (rojo puro sobre negro).

## Color (tokens en `src/styles/global.css`)
| Token | Valor | Uso |
|---|---|---|
| `--ink` | `#0d1014` | Fondo de página |
| `--ink-2` | `#141921` | Zonas destacadas (tabla en hover, bloques de dato) |
| `--rule` | `#2a313b` | Filetes y retícula |
| `--paper` | `#e9e4d8` | Texto principal |
| `--paper-dim` | `#9c978b` | Texto secundario, etiquetas |
| `--amber` | `#f2a93b` | Acento único |
| `--signal` | `#d9654a` | Avisos (p. ej. seguridad al mirar el Sol) |

**Visión nocturna** (`html[data-night]`): todos los tokens pasan a rojos
(`#ff3b30`, `#e62d22`, `#4a0f0b`; todos los textos ≥ 4,5:1) sobre `#000`. Las imágenes se tiñen con un filtro.

## Tipografía
- **Newsreader** (serif variable): titulares y cifras protagonistas.
  Tamaños grandes, peso 300–400, interlineado apretado.
- **IBM Plex Sans**: texto corrido e interfaz (16px base).
- **IBM Plex Mono**: fechas, horas, coordenadas, magnitudes, etiquetas en
  versalitas con espaciado amplio (`.label`).

Escala: 0.75 · 0.875 · 1 · 1.25 · 1.75 · 2.5 · 4 · 6.5 rem.

## Retícula
- 12 columnas, máximo 1240px, márgenes de 16px en móvil y 32px en escritorio.
- Cada sección abre con un **encabezado numerado** (`01 — Esta noche`) en mono,
  como los capítulos de un almanaque.
- Las tablas son "libros de registro": filas separadas por filete, fecha a la
  izquierda en mono, sin cebra.

## Movimiento
- Solo donde explica algo (sombra de un eclipse avanzando, cielo girando).
- Respeta `prefers-reduced-motion`.

## Voz
Precisa y cercana. Cifras con unidades y fuente. Nada de "¡Descubre el universo!".
