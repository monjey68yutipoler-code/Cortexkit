# CortexKit — Segundo Cerebro y Navaja Suiza Web

Espacio de trabajo ultrarrápido y PWA instalable que combina un **Segundo Cerebro** (notas con Markdown, enlaces, snippets, tareas y `#etiquetas`, búsqueda `Ctrl+K`, respaldo JSON y sincronización opcional con Firebase) con una **Navaja Suiza Web** de 13 herramientas:

- Compresor, redimensionador y conversor de imágenes
- Estudio PDF (unir, dividir y extraer páginas)
- Generador de códigos QR (SVG y PNG, URLs y Wi-Fi)
- Texto limpio y formato
- Formateador JSON, Base64 y decodificador JWT
- Generador de contraseñas, UUID y hash SHA-256
- Colores HEX/RGB, contraste y fechas
- Temporizador de enfoque Pomodoro conectado a tus tareas
- Calculadora rápida (porcentajes, regla de 3 y división de cuentas)
- Comparador de textos línea por línea (Diff)
- Limpiador de enlaces sin rastreadores + creador de links de WhatsApp
- Conversor de tablas entre Excel/TSV, CSV, JSON y Markdown
- Resumidor IA de PDFs, videos de YouTube, clips/audios, artículos web y texto largo

## Publicar en Cloudflare Pages (recomendado — con Resumidor IA completo y gratis)

No necesitas PC ni consola; todo se compila en la nube:

1. Sube este proyecto a un repositorio en GitHub (puede ser **privado**).
2. En **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, elige tu repositorio:
   - **Build command:** `npx vite build`
   - **Build output directory:** `dist`
3. En la configuración del proyecto en Cloudflare (**Settings → Variables and Secrets**), agrega la variable secreta **`GEMINI_API_KEY`** (tu clave de Google AI Studio) para activar el **Resumidor IA** (las rutas en `functions/api/*` se despliegan automáticamente).
4. **Si usas sincronización con Google (Firebase Auth):** agrega tu dominio `*.pages.dev` (o tu dominio personalizado) en **Firebase Console → Authentication → Settings → Authorized domains**.

## Publicar en GitHub Pages (`https://cortexkit.github.io/`, solo herramientas locales)

1. Crea una organización en GitHub (por ejemplo `cortexkit`) y dentro crea un repositorio público llamado exactamente **`cortexkit.github.io`**.
2. Sube este proyecto a la rama `main`.
3. En el repositorio ve a **Settings → Pages → Build and deployment** y selecciona **Source: GitHub Actions**.
4. Agrega `cortexkit.github.io` en **Firebase Console → Authentication → Settings → Authorized domains** si usas login con Google.

## Desarrollo local

```bash
npm install
npm run dev
```
