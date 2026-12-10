# Plazafolio

App de **solo lectura y análisis** de la cartera. Lee el archivo de Portfolio Performance (fuente de la verdad) y el Excel de control (Bitcoin, plan) desde Google Drive, y muestra Resumen, Cartera, Dividendos, Ranking, Plan, Movimientos y Análisis. Es una PWA: se puede añadir a la pantalla de inicio del móvil.

## Stack
- Vue 3 + Vite + Pinia + Vue Router · PWA con `vite-plugin-pwa`
- Highcharts (gráficos) · `lucide-vue-next` 0.460.0 (iconos)
- Funciones de Vercel (sincronizador, datos de mercado) · Supabase (Postgres + login)
- Yahoo Finance con `yahoo-finance2` 3.14.0, como en GWAssets (precios, dividendos, fundamentales; sin clave) · CoinGecko (Bitcoin)

## Estructura
| Carpeta | Qué hay |
|---|---|
| `lib/pp/` | Lector del archivo `.portfolio` (protobuf oficial de Portfolio Performance, `client.proto`) |
| `lib/excel/` | Lector del Excel: Bitcoin, clase de activo, frecuencia de pago, plan mensual |
| `lib/model/` | Normalización a euros y fechas ISO; posiciones, coste medio y efectivo |
| `lib/ranking/` | Puntuación de Geraldine Weiss (traída del proyecto anterior) |
| `supabase/schema.sql` | Tablas y seguridad (lectura para el dueño; datos financieros solo los escribe el servidor) |
| `src/` | La app: estilos del sistema de diseño, navegación y secciones |
| `fixtures/` | Copias locales de tus archivos para pruebas (no se suben a git) |

## Comandos
```bash
npm install
npm run dev            # solo la interfaz (sin /api: las secciones con datos no cargan)
npm run dev:api        # interfaz + funciones del servidor en http://localhost:3000 (requiere `npx vercel login` y `npx vercel link` una vez)
npm run import:local   # prueba el importador con fixtures/ y deja out/snapshot.json
npm run build          # compila la PWA en dist/
```

## Instalar en el móvil
La PWA necesita HTTPS, así que se prueba desplegada en Vercel:
- **iPhone (Safari):** Compartir → «Añadir a pantalla de inicio».
- **Android (Chrome):** aparece el botón «Instalar», o menú ⋮ → «Instalar app».
# Plazafolio2
