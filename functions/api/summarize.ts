import { GoogleGenAI, ThinkingLevel, type Part } from '@google/genai';

interface PagesContext {
  request: Request;
  env: {
    GEMINI_API_KEY?: string;
  };
}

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

function validatePublicHttpUrl(
  rawUrl: string
): { ok: true; url: URL } | { ok: false; error: string } {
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

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.includes(':') ||
    host.startsWith('[')
  ) {
    return { ok: false, error: 'Host no permitido' };
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && isBlockedIpv4(host)) {
    return { ok: false, error: 'IP privada no permitida' };
  }

  return { ok: true, url: parsed };
}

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

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const apiKey = context.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: 'Falta configurar GEMINI_API_KEY en Cloudflare (Settings > Environment variables).' },
      { status: 503 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Cuerpo de solicitud inválido.' }, { status: 400 });
  }

  const mode = typeof body.mode === 'string' ? body.mode : '';
  const style =
    typeof body.style === 'string' && ALLOWED_STYLES.has(body.style) ? body.style : 'executive';
  const language =
    typeof body.language === 'string' && ALLOWED_LANGUAGES.has(body.language)
      ? body.language
      : 'es';
  const customFocus =
    typeof body.customFocus === 'string' ? body.customFocus.trim().slice(0, 300) : '';

  if (!ALLOWED_MODES.has(mode)) {
    return Response.json({ error: 'Modo de resumen no válido.' }, { status: 400 });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const stylePrompt = buildStylePrompt(style, language);
  const focusNote = customFocus ? ` Enfoque adicional pedido por el usuario: ${customFocus}` : '';

  try {
    if (mode === 'pdf' || mode === 'media-file') {
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
      const fileName =
        typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 120) : 'archivo';

      if (mode === 'pdf' && mimeType !== 'application/pdf') {
        return Response.json({ error: 'El archivo debe ser un PDF válido.' }, { status: 400 });
      }
      if (mode === 'media-file' && !ALLOWED_MEDIA_MIMES.has(mimeType)) {
        return Response.json(
          { error: 'Formato multimedia no compatible. Usa MP4, WebM, MOV, MP3, WAV, M4A u OGG.' },
          { status: 400 }
        );
      }
      if (!base64Data || !/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
        return Response.json({ error: 'Contenido del archivo inválido.' }, { status: 400 });
      }
      const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
      if (estimatedBytes > MAX_INLINE_FILE_BYTES) {
        return Response.json({ error: 'El archivo supera el límite de 14 MB.' }, { status: 400 });
      }

      const parts: Part[] = [
        { inlineData: { mimeType, data: base64Data } },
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
        return Response.json(
          { error: 'La IA no devolvió texto para este archivo.' },
          { status: 502 }
        );
      }
      return Response.json({ summary });
    }

    if (mode === 'video-url') {
      const rawUrl = typeof body.url === 'string' ? body.url : '';
      const check = validatePublicHttpUrl(rawUrl);
      if (!check.ok) {
        return Response.json({ error: check.error }, { status: 400 });
      }
      if (!isYoutubeHost(check.url.hostname)) {
        return Response.json(
          {
            error:
              'Para enlaces directos de video usa una URL pública de YouTube, o sube un archivo MP4/WebM.',
          },
          { status: 400 }
        );
      }

      const parts: Part[] = [
        { fileData: { fileUri: check.url.toString() } },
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
        return Response.json(
          { error: 'No se pudo obtener un resumen del video.' },
          { status: 502 }
        );
      }
      return Response.json({ summary });
    }

    if (mode === 'web-url') {
      const rawUrl = typeof body.url === 'string' ? body.url : '';
      const check = validatePublicHttpUrl(rawUrl);
      if (!check.ok) {
        return Response.json({ error: check.error }, { status: 400 });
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
        return Response.json(
          { error: 'No se pudo extraer contenido resumible de esa página.' },
          { status: 502 }
        );
      }
      return Response.json({ summary });
    }

    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      return Response.json({ error: 'Escribe o pega un texto para resumir.' }, { status: 400 });
    }
    if (rawText.length > 60000) {
      return Response.json(
        { error: 'El texto supera el límite de 60,000 caracteres.' },
        { status: 400 }
      );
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
      return Response.json({ error: 'La IA no devolvió un resumen.' }, { status: 502 });
    }
    return Response.json({ summary });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    console.error('Cloudflare Summarize API error:', rawMsg);
    if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
      return Response.json(
        {
          error:
            'Se alcanzó el límite temporal de solicitudes de Gemini. Espera unos segundos e intenta de nuevo.',
        },
        { status: 429 }
      );
    }
    if (
      rawMsg.includes('API_KEY_INVALID') ||
      rawMsg.includes('PERMISSION_DENIED') ||
      rawMsg.includes('403')
    ) {
      return Response.json(
        {
          error:
            'La clave GEMINI_API_KEY configurada en Cloudflare no es válida o no tiene permisos.',
        },
        { status: 403 }
      );
    }
    return Response.json(
      {
        error:
          'No se pudo completar el resumen con este archivo o enlace. Verifica que sea público y legible.',
      },
      { status: 502 }
    );
  }
}
