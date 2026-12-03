import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import http from 'http';
import net from 'net';
import dns from 'dns/promises';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, type Part } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
const PORT = !Number.isNaN(cliPort) && cliPort > 0 ? cliPort : 3000;

app.use('/api/summarize', express.json({ limit: '22mb' }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

async function validatePublicHttpUrl(
  rawUrl: string
): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, error: 'URL inválida' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Formato de URL inválido' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Solo se permiten enlaces HTTP o HTTPS' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    net.isIPv6(hostname)
  ) {
    return { ok: false, error: 'Host no permitido' };
  }

  if (net.isIPv4(hostname)) {
    if (isBlockedIpv4(hostname)) {
      return { ok: false, error: 'IP privada no permitida' };
    }
    return { ok: true, url: parsed };
  }

  try {
    const resolved = await dns.lookup(hostname, { family: 4 });
    if (isBlockedIpv4(resolved.address)) {
      return { ok: false, error: 'Host resuelve a IP privada' };
    }
  } catch {
    return { ok: false, error: 'No se pudo resolver el dominio de la URL' };
  }

  return { ok: true, url: parsed };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

app.post('/api/url-meta', async (req: Request, res: Response) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
  const check = await validatePublicHttpUrl(rawUrl);
  if (!check.ok) {
    res.status(400).json({ error: check.error });
    return;
  }

  const parsed = check.url;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const response = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'CortexKit-LinkPreview/1.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    if (!response.ok) {
      res.json({ title: parsed.hostname, description: '' });
      return;
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      res.json({ title: parsed.hostname, description: '' });
      return;
    }

    const html = (await response.text()).slice(0, 64000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const ogTitleMatch = html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    );
    const descMatch = html.match(
      /<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']+)["']/i
    );

    const title = decodeHtmlEntities(ogTitleMatch?.[1] || titleMatch?.[1] || parsed.hostname).slice(
      0,
      140
    );
    const description = decodeHtmlEntities(descMatch?.[1] || '').slice(0, 260);
    res.json({ title: title || parsed.hostname, description });
  } catch {
    res.json({ title: parsed.hostname, description: '' });
  }
});

const ALLOWED_MODES = new Set(['pdf', 'video-url', 'media-file', 'web-url', 'text']);
const ALLOWED_STYLES = new Set(['executive', 'bullets', 'study', 'actions']);
const ALLOWED_LANGUAGES = new Set(['es', 'en', 'auto']);

const ALLOWED_MEDIA_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/mp4',
  'audio/x-m4a',
  'audio/webm',
  'audio/ogg',
]);

const MAX_INLINE_FILE_BYTES = 14 * 1024 * 1024;

function isYoutubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'music.youtube.com'
  );
}

function buildStylePrompt(style: string, language: string): string {
  const langLine =
    language === 'en'
      ? 'Responde completamente en inglés claro y natural.'
      : language === 'auto'
        ? 'Responde en el mismo idioma principal del contenido recibido.'
        : 'Responde completamente en español claro y natural.';

  const formatLine =
    style === 'bullets'
      ? 'Entrega únicamente una lista concisa de 6 a 10 puntos clave directos y fáciles de escanear en Markdown.'
      : style === 'study'
        ? 'Estructura el resultado en Markdown con: 1) Resumen general breve, 2) Conceptos clave explicados de forma simple, y 3) 3 preguntas de autoevaluación con su respuesta corta.'
        : style === 'actions'
          ? 'Estructura el resultado en Markdown con: 1) Contexto en 2 líneas, y 2) Checklist de acciones o pasos concretos usando `- [ ] ...`.'
          : 'Estructura el resultado en Markdown con: 1) Idea principal en 2-3 líneas, 2) Puntos clave en viñetas, y 3) Conclusión práctica.';

  return `${langLine} ${formatLine} No inventes datos que no estén en el contenido; si algo no es legible o no se puede acceder, indícalo con honestidad.`;
}

app.post('/api/summarize', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Falta configurar GEMINI_API_KEY en el servidor (Settings > Secrets).',
    });
    return;
  }

  const mode = typeof req.body?.mode === 'string' ? req.body.mode : '';
  const style =
    typeof req.body?.style === 'string' && ALLOWED_STYLES.has(req.body.style)
      ? req.body.style
      : 'executive';
  const language =
    typeof req.body?.language === 'string' && ALLOWED_LANGUAGES.has(req.body.language)
      ? req.body.language
      : 'es';
  const customFocus =
    typeof req.body?.customFocus === 'string'
      ? req.body.customFocus.trim().slice(0, 300)
      : '';

  if (!ALLOWED_MODES.has(mode)) {
    res.status(400).json({ error: 'Modo de resumen no válido.' });
    return;
  }

  const stylePrompt = buildStylePrompt(style, language);
  const focusNote = customFocus ? ` Enfoque adicional pedido por el usuario: ${customFocus}` : '';

  try {
    if (mode === 'pdf' || mode === 'media-file') {
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data.trim() : '';
      const fileName =
        typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 120) : 'archivo';

      if (mode === 'pdf' && mimeType !== 'application/pdf') {
        res.status(400).json({ error: 'El archivo debe ser un PDF válido.' });
        return;
      }
      if (mode === 'media-file' && !ALLOWED_MEDIA_MIMES.has(mimeType)) {
        res.status(400).json({
          error: 'Formato multimedia no compatible. Usa MP4, WebM, MOV, MP3, WAV, M4A u OGG.',
        });
        return;
      }

      if (!base64Data || !/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
        res.status(400).json({ error: 'Contenido del archivo inválido.' });
        return;
      }

      const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
      if (estimatedBytes > MAX_INLINE_FILE_BYTES) {
        res.status(400).json({ error: 'El archivo supera el límite de 14 MB.' });
        return;
      }

      const parts: Part[] = [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `${
            mode === 'pdf'
              ? `Analiza y resume el documento PDF "${fileName}".`
              : `Analiza y resume el contenido audiovisual del archivo "${fileName}" (incluyendo lo que se dice y lo que se muestra si es video).`
          }${focusNote}`,
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: stylePrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const summary = response.text?.trim();
      if (!summary) {
        res.status(502).json({ error: 'La IA no devolvió texto para este archivo.' });
        return;
      }

      res.json({ summary });
      return;
    }

    if (mode === 'video-url') {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      const check = await validatePublicHttpUrl(rawUrl);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      if (!isYoutubeHost(check.url.hostname)) {
        res.status(400).json({
          error: 'Para enlaces directos de video usa una URL pública de YouTube, o sube un archivo MP4/WebM.',
        });
        return;
      }

      const parts: Part[] = [
        {
          fileData: {
            fileUri: check.url.toString(),
          },
        },
        {
          text: `Resume este video de YouTube de forma clara y precisa, cubriendo los temas y puntos principales en orden.${focusNote}`,
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: stylePrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const summary = response.text?.trim();
      if (!summary) {
        res.status(502).json({ error: 'No se pudo obtener un resumen del video.' });
        return;
      }

      res.json({ summary });
      return;
    }

    if (mode === 'web-url') {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      const check = await validatePublicHttpUrl(rawUrl);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Lee y resume el contenido principal de la página web ${check.url.toString()}.${focusNote}`,
        config: {
          systemInstruction: stylePrompt,
          tools: [{ urlContext: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const summary = response.text?.trim();
      if (!summary) {
        res.status(502).json({ error: 'No se pudo extraer contenido resumible de esa página.' });
        return;
      }

      res.json({ summary });
      return;
    }

    // mode === 'text'
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Escribe o pega un texto para resumir.' });
      return;
    }
    if (rawText.length > 60000) {
      res.status(400).json({ error: 'El texto supera el límite de 60,000 caracteres.' });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Resume el siguiente texto de forma precisa:${focusNote}\n\n${rawText}`,
      config: {
        systemInstruction: stylePrompt,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const summary = response.text?.trim();
    if (!summary) {
      res.status(502).json({ error: 'La IA no devolvió un resumen.' });
      return;
    }

    res.json({ summary });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    console.error('Summarize API error:', rawMsg);
    if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
      res.status(429).json({
        error: 'Se alcanzó el límite temporal de solicitudes de Gemini. Espera unos segundos e intenta de nuevo.',
      });
      return;
    }
    if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403')) {
      res.status(403).json({
        error: 'La clave GEMINI_API_KEY del servidor no es válida o no tiene permisos. Revísala en Settings > Secrets.',
      });
      return;
    }
    res.status(502).json({
      error: 'No se pudo completar el resumen con este archivo o enlace. Verifica que sea público y legible.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CortexKit server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
