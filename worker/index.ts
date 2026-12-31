interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  GEMINI_API_KEY?: string;
}

const GEMINI_MODEL = 'gemini-3-flash-preview';
const FIRESTORE_PROJECT_ID = 'game-85ead';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents`;
const SITEMAP_INDEX_DOC_ID = 'site-sitemap-index';
const SITE_FALLBACK_ORIGIN = 'https://gameaov.alifislam.top';
const DEFAULT_OG_IMAGE = 'https://i.ibb.co.com/VpCgY2xr/photo-2026-12-30-23-34-24-Photoroom.png';
const DEFAULT_DESCRIPTION =
  'Game AOV — Discover and browse PC games with featured spotlights, smart search, size filters, franchise collections, saved lists, and direct download mirrors.';

interface WorkerExecutionContext {
  waitUntil?(promise: Promise<unknown>): void;
}

function getEdgeCache(): Cache | null {
  try {
    const maybeCaches = globalThis.caches as unknown as { default?: Cache } | undefined;
    return maybeCaches?.default ?? null;
  } catch {
    return null;
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

function sanitizeHeaderSecret(raw: string | null): string {
  if (!raw) return '';
  return raw.replace(/[\r\n]/g, '').trim().slice(0, 256);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const unfenced = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    try {
      return JSON.parse(unfenced) as Record<string, unknown>;
    } catch {
      const start = unfenced.indexOf('{');
      const end = unfenced.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          return JSON.parse(unfenced.slice(start, end + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
      return null;
    }
  }
}

function cleanSpecs(obj: unknown, fallbackSize: string) {
  const s = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
  return {
    os: String(s.os || 'Windows 10 (64-bit)'),
    processor: String(s.processor || 'Intel Core i5 / AMD Ryzen 5'),
    memory: String(s.memory || '8 GB RAM'),
    graphics: String(s.graphics || 'DirectX 11 compatible GPU'),
    directx: String(s.directx || 'Version 11'),
    storage: String(s.storage || (fallbackSize ? `${fallbackSize} available space` : 'Varies by edition')),
  };
}

interface GeminiGenerateResult {
  text: string;
  sources: { url: string; title: string }[];
}

async function callGeminiGenerate(
  apiKey: string,
  opts: {
    prompt: string;
    systemInstruction?: string;
    useSearch?: boolean;
    jsonMode?: boolean;
  }
): Promise<GeminiGenerateResult> {
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: {
      thinkingConfig: { thinkingBudget: 0 },
      ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (opts.systemInstruction) {
    body.systemInstruction = { parts: [{ text: opts.systemInstruction }] };
  }
  if (opts.useSearch) {
    body.tools = [{ google_search: {} }];
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const payload = (await resp.json().catch(() => null)) as {
    error?: { message?: string; code?: number };
    candidates?: {
      content?: { parts?: { text?: string }[] };
      groundingMetadata?: {
        groundingChunks?: { web?: { uri?: string; title?: string } }[];
      };
    }[];
  } | null;

  if (!resp.ok) {
    const msg = payload?.error?.message || `Gemini API failed (HTTP ${resp.status}).`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = resp.status;
    throw err;
  }

  const candidate = payload?.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();

  const sourceMap = new Map<string, { url: string; title: string }>();
  for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) {
    const uri = chunk.web?.uri;
    if (uri && !sourceMap.has(uri)) {
      sourceMap.set(uri, { url: uri, title: chunk.web?.title || uri });
    }
  }

  return { text, sources: Array.from(sourceMap.values()).slice(0, 5) };
}

async function handleUploadImgbb(request: Request): Promise<Response> {
  try {
    const apiKey = sanitizeHeaderSecret(request.headers.get('x-imgbb-api-key'));
    if (!apiKey) {
      return json(
        { error: 'ImgBB API key is missing. Add it inside Admin > API Vault.' },
        400
      );
    }

    const body = (await request.json().catch(() => null)) as {
      imageBase64?: unknown;
      name?: unknown;
    } | null;
    const rawImage = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawName = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!rawImage) {
      return json({ error: 'Image payload is required.' }, 400);
    }

    const cleanBase64 = rawImage.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    const form = new FormData();
    form.append('key', apiKey);
    form.append('image', cleanBase64);
    if (rawName) {
      form.append('name', rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80));
    }

    const upstream = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      body: form,
    });
    const data = (await upstream.json().catch(() => null)) as {
      success?: boolean;
      error?: { message?: string };
      data?: { url?: string; display_url?: string; delete_url?: string; thumb?: { url?: string } };
    } | null;

    if (!upstream.ok || !data?.success || !data.data) {
      const msg = data?.error?.message || `ImgBB upload failed (HTTP ${upstream.status}).`;
      return json({ error: msg }, upstream.status >= 400 ? upstream.status : 502);
    }

    return json({
      url: data.data.display_url || data.data.url || '',
      deleteUrl: data.data.delete_url || '',
      thumbUrl: data.data.thumb?.url || '',
    });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Failed to upload image to ImgBB.' },
      500
    );
  }
}

async function handleUploadArchive(request: Request): Promise<Response> {
  const accessKey = sanitizeHeaderSecret(request.headers.get('x-ia-access-key'));
  const secretKey = sanitizeHeaderSecret(request.headers.get('x-ia-secret-key'));
  const rawBucket = (request.headers.get('x-ia-bucket') || '').trim();
  const rawFilename = (request.headers.get('x-ia-filename') || '').trim();
  const rawTitle = (request.headers.get('x-ia-title') || '').trim();

  if (!accessKey || !secretKey) {
    return json(
      { error: 'Internet Archive S3 Access Key & Secret Key are required. Save them in Admin > API Vault.' },
      400
    );
  }

  const bucket = rawBucket
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 90);
  const filename = rawFilename
    .replace(/[^a-zA-Z0-9._()-]+/g, '_')
    .replace(/^[._-]+/, '')
    .slice(0, 160);

  if (!bucket || bucket.length < 5 || !/^[a-z0-9][a-z0-9._-]{3,89}$/.test(bucket)) {
    return json(
      { error: 'Invalid Archive identifier/bucket (must be 5-90 lowercase letters, numbers, or dashes).' },
      400
    );
  }
  if (!filename || !/^[a-zA-Z0-9][a-zA-Z0-9._()-]{0,159}$/.test(filename)) {
    return json({ error: 'Invalid upload filename.' }, 400);
  }

  const contentLength = request.headers.get('content-length');
  const safeTitle = rawTitle.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);

  const outHeaders = new Headers({
    Authorization: `LOW ${accessKey}:${secretKey}`,
    'x-archive-auto-make-bucket': '1',
    'x-archive-meta-mediatype': 'software',
    'Content-Type': 'application/octet-stream',
  });
  if (safeTitle) outHeaders.set('x-archive-meta-title', safeTitle);
  if (contentLength) {
    outHeaders.set('Content-Length', contentLength);
    outHeaders.set('x-archive-size-hint', contentLength);
  }

  try {
    const iaRes = await fetch(
      `https://s3.us.archive.org/${encodeURIComponent(bucket)}/${encodeURIComponent(filename)}`,
      {
        method: 'PUT',
        headers: outHeaders,
        body: request.body,
      }
    );

    const bodyText = await iaRes.text().catch(() => '');
    if (iaRes.ok) {
      return json({
        ok: true,
        bucket,
        filename,
        url: `https://archive.org/download/${encodeURIComponent(bucket)}/${encodeURIComponent(filename)}`,
        detailsUrl: `https://archive.org/details/${encodeURIComponent(bucket)}`,
      });
    }

    const msgMatch = bodyText.match(/<Message>([\s\S]*?)<\/Message>/i);
    const reason =
      msgMatch?.[1]?.trim() ||
      bodyText.trim().slice(0, 240) ||
      `Internet Archive returned HTTP ${iaRes.status}`;
    return json({ error: reason }, iaRes.status >= 400 && iaRes.status < 600 ? iaRes.status : 502);
  } catch (err) {
    return json(
      { error: `Internet Archive connection error: ${err instanceof Error ? err.message : 'Unknown error'}` },
      502
    );
  }
}

async function handleGameDetails(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as {
      title?: unknown;
      size?: unknown;
      build?: unknown;
    } | null;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const size = typeof body?.size === 'string' ? body.size.trim() : '';
    const build = typeof body?.build === 'string' ? body.build.trim() : '';

    if (!title || title.length > 200) {
      return json({ error: 'Valid game title is required.' }, 400);
    }

    const apiKey =
      sanitizeHeaderSecret(request.headers.get('x-gemini-api-key')) ||
      sanitizeHeaderSecret(env.GEMINI_API_KEY ?? null);
    if (!apiKey) {
      return json(
        { error: 'Gemini API key is not configured. Save it in Admin > API Vault or set GEMINI_API_KEY.' },
        503
      );
    }

    const prompt = [
      `Verify the exact PC video game titled "${title}"${size ? ` (listed download size: ${size})` : ''}${build ? ` (build/version: ${build})` : ''} using Google Search.`,
      `Distinguish it from similarly named games by matching the full exact title and edition.`,
      `Return ONLY a valid JSON object (no markdown fences, no extra prose) with these exact keys:`,
      `{`,
      `  "description": "Detailed, engaging 2-3 paragraph store-page overview covering story/premise, core gameplay mechanics, world/setting, and what makes this exact edition stand out.",`,
      `  "genre": "e.g. Action RPG / Open World",`,
      `  "developer": "Official developer studio name",`,
      `  "publisher": "Official publisher name",`,
      `  "releaseYear": "YYYY",`,
      `  "mode": "Single-player / Multiplayer / Co-op",`,
      `  "highlights": ["4 to 5 concise gameplay feature bullet strings"],`,
      `  "minSpecs": { "os": "...", "processor": "...", "memory": "...", "graphics": "...", "directx": "...", "storage": "..." },`,
      `  "recSpecs": { "os": "...", "processor": "...", "memory": "...", "graphics": "...", "directx": "...", "storage": "..." }`,
      `}`,
    ].join('\n');

    const result = await callGeminiGenerate(apiKey, { prompt, useSearch: true });
    const parsed = extractJsonObject(result.text);

    if (!parsed || typeof parsed.description !== 'string') {
      return json({ error: 'Could not parse verified game details from search response.' }, 502);
    }

    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 6)
      : [];

    return json({
      description: String(parsed.description).trim(),
      genre: String(parsed.genre || 'PC Game').trim(),
      developer: String(parsed.developer || 'Unknown Developer').trim(),
      publisher: String(parsed.publisher || '').trim(),
      releaseYear: String(parsed.releaseYear || '').trim(),
      mode: String(parsed.mode || 'Single-player').trim(),
      highlights,
      minSpecs: cleanSpecs(parsed.minSpecs, size),
      recSpecs: cleanSpecs(parsed.recSpecs, size),
      verifiedOnline: true,
      sources: result.sources,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Failed to verify game details online.' },
      500
    );
  }
}

async function handleParseGame(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as { rawText?: unknown } | null;
    const rawText = typeof body?.rawText === 'string' ? body.rawText.trim() : '';
    if (!rawText || rawText.length < 3) {
      return json({ error: 'Paste some game details or links first.' }, 400);
    }
    if (rawText.length > 20000) {
      return json({ error: 'Input text is too long (max 20,000 characters).' }, 400);
    }

    const apiKey =
      sanitizeHeaderSecret(request.headers.get('x-gemini-api-key')) ||
      sanitizeHeaderSecret(env.GEMINI_API_KEY ?? null);
    if (!apiKey) {
      return json(
        { error: 'Gemini API key is not configured. Save it in Admin > API Vault or set GEMINI_API_KEY.' },
        503
      );
    }

    let output = '';
    try {
      const searched = await callGeminiGenerate(apiKey, {
        systemInstruction:
          'You are a precise PC game catalog parser and online verifier. Extract every field from the user pasted text (which may mix English and Bengali notes, image URLs, download URLs, sizes, versions, and descriptions), AND use Google Search to verify exact official title, developer, publisher, releaseYear, genre, mode, highlights, and accurate PC minSpecs/recSpecs. Rules: (1) Put direct image/poster URLs ONLY into imageUrl, NEVER into links. (2) Put ALL download/mirror/archive links into links with clean short labels. (3) Preserve any user-supplied size, build, imageUrl, and download URLs accurately. (4) Return ONLY a valid JSON object matching the keys: title, size, build, imageUrl, links ([{label, url}]), description, genre, developer, publisher, releaseYear, mode, highlights (string[]), minSpecs ({os, processor, memory, graphics, directx, storage}), recSpecs ({os, processor, memory, graphics, directx, storage}).',
        prompt: rawText,
        useSearch: true,
      });
      output = searched.text;
    } catch {
      const fallback = await callGeminiGenerate(apiKey, {
        systemInstruction:
          'You are a precise PC game catalog parser. Extract every field accurately from messy, unstructured pasted text. Put direct image/poster links ONLY into imageUrl, NEVER into links. Put ALL download/mirror/archive links into links with clean short labels. Return ONLY valid JSON with keys: title, size, build, imageUrl, links ([{label, url}]), description, genre, developer, publisher, releaseYear, mode, highlights (string[]), minSpecs, recSpecs.',
        prompt: rawText,
        jsonMode: true,
      });
      output = fallback.text;
    }

    const parsed = extractJsonObject(output);
    if (!parsed || typeof parsed.title !== 'string') {
      return json({ error: 'Could not parse structured game data from the AI response.' }, 502);
    }

    const size = String(parsed.size || '').trim();
    const imageUrl = String(parsed.imageUrl || '').trim();
    const links = Array.isArray(parsed.links)
      ? parsed.links
          .map((l, idx) => {
            const item = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>;
            const url = String(item.url || '').trim();
            if (!url || url === imageUrl) return null;
            return {
              label: String(item.label || (idx === 0 ? 'Fast Download' : `Mirror ${idx + 1}`)).trim(),
              url,
            };
          })
          .filter((item): item is { label: string; url: string } => item !== null)
      : [];

    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 6)
      : [];

    return json({
      title: String(parsed.title).trim(),
      size,
      build: String(parsed.build || '').trim(),
      imageUrl,
      links,
      description: String(parsed.description || '').trim(),
      genre: String(parsed.genre || '').trim(),
      developer: String(parsed.developer || '').trim(),
      publisher: String(parsed.publisher || '').trim(),
      releaseYear: String(parsed.releaseYear || '').trim(),
      mode: String(parsed.mode || 'Single-player').trim(),
      highlights,
      minSpecs: cleanSpecs(parsed.minSpecs, size),
      recSpecs: cleanSpecs(parsed.recSpecs, size),
    });
  } catch (err) {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 401 || status === 403
        ? 'API key invalid or denied. Please verify GEMINI_API_KEY in Cloudflare secrets or Admin > API Vault.'
        : status === 429
          ? 'AI rate limit reached. Please wait a moment and try again.'
          : err instanceof Error
            ? err.message
            : 'Failed to auto-fill form with AI.';
    return json({ error: message }, status >= 400 && status < 600 ? status : 500);
  }
}

type LinkCheckStatus = 'working' | 'dead' | 'policy' | 'protected' | 'error';

const POLICY_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\bdmca\b/i, label: 'DMCA takedown' },
  { re: /copyright (?:claim|infringement|complaint|holder|violation)/i, label: 'Copyright violation' },
  { re: /violat(?:es|ed|ing) (?:our )?(?:terms|polic|guidelines)/i, label: 'Policy violation' },
  { re: /removed (?:due to|for|by) (?:a )?(?:policy|terms|dmca|copyright|abuse|report|violation)/i, label: 'Removed for policy/report' },
  { re: /taken down/i, label: 'Taken down' },
  { re: /violat(?:es|ing|ed) (?:our )?terms of service|terms of service violation|removed for terms of service/i, label: 'Terms of service violation' },
  { re: /account (?:has been )?suspended|banned for abuse/i, label: 'Account suspended' },
  { re: /blocked due to/i, label: 'Blocked by host' },
  { re: /reported as (?:abuse|malware|illegal)/i, label: 'Reported / flagged' },
];

const DEAD_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /file (?:not found|was deleted|has been deleted|has been removed|does not exist|no longer exists|is unavailable|is missing)/i, label: 'File deleted/not found' },
  { re: /(?:this )?content (?:is )?(?:no longer available|not available|unavailable|removed|deleted)/i, label: 'Content unavailable/removed' },
  { re: /(?:this )?page (?:could not be found|not found|doesn'?t exist|does not exist|has been removed)/i, label: 'Page not found (404)' },
  { re: /folder (?:not found|is empty|does not exist|was deleted|has been removed)/i, label: 'Folder empty/deleted' },
  { re: /link (?:has )?(?:expired|been removed|been deleted|is invalid|is broken|does not exist)/i, label: 'Link expired/removed' },
  { re: /download (?:expired|not found|unavailable|has been removed)/i, label: 'Download expired/removed' },
  { re: /the file you (?:are looking for|requested) (?:could not be found|was deleted|no longer exists|has been removed)/i, label: 'Requested file missing' },
  { re: /nothing here|oops!?\s*(?:404|we couldn'?t find)|error\s*404|404\s*not\s*found/i, label: '404 Not Found' },
  { re: /deleted by (?:owner|user|admin|author)/i, label: 'Deleted by uploader' },
  { re: /no longer hosted/i, label: 'No longer hosted' },
];

const PROTECTED_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /just a moment\.\.\.|attention required!\s*\|\s*cloudflare|cf-browser-verification|challenges\.cloudflare\.com|checking your browser before accessing/i, label: 'Cloudflare check' },
  { re: /please (?:verify|prove) (?:that )?you are (?:a )?human|complete (?:the )?(?:security )?captcha (?:below )?to (?:proceed|continue|download)|enable javascript and cookies to continue/i, label: 'Captcha wall' },
  { re: /sign in to continue|please log in to view|access denied/i, label: 'Login / access wall' },
];

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || h.endsWith('.local')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^0\./.test(h)) return true;
  if (/^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
}

function stripHtmlForScan(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 25000);
}

async function handleCheckLink(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!rawUrl) {
    return json({ status: 'dead' as LinkCheckStatus, httpCode: 0, reason: 'Empty URL' });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return json({ status: 'dead' as LinkCheckStatus, httpCode: 0, reason: 'Invalid protocol' });
    }
    if (isPrivateHostname(parsedUrl.hostname)) {
      return json({ status: 'error' as LinkCheckStatus, httpCode: 0, reason: 'Blocked local address' });
    }
  } catch {
    return json({ status: 'dead' as LinkCheckStatus, httpCode: 0, reason: 'Malformed URL' });
  }

  const host = parsedUrl.hostname.toLowerCase();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    if (host.includes('pixeldrain.com')) {
      const pdMatch = parsedUrl.pathname.match(/\/(?:u|l)\/([A-Za-z0-9]+)/);
      if (pdMatch) {
        const apiKind = parsedUrl.pathname.startsWith('/l/') ? 'list' : 'file';
        const apiResp = await fetch(`https://pixeldrain.com/api/${apiKind}/${pdMatch[1]}/info`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36' },
        });
        if (apiResp.status === 404) {
          return json({ status: 'dead', httpCode: 404, reason: 'Pixeldrain file deleted (404)' });
        }
        if (apiResp.ok) {
          const info = (await apiResp.json().catch(() => ({}))) as {
            success?: boolean;
            message?: string;
            availability?: string;
          };
          if (info.availability && /dmca|copyright|policy|removed|deleted/i.test(info.availability)) {
            return json({ status: 'policy', httpCode: 200, reason: `Pixeldrain: ${info.availability}` });
          }
          if (info.success === false) {
            return json({ status: 'dead', httpCode: 404, reason: info.message || 'File not found' });
          }
          return json({ status: 'working', httpCode: 200, reason: 'File available (Pixeldrain API)' });
        }
      }
    }

    const resp = await fetch(parsedUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/octet-stream,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const httpCode = resp.status;
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();

    if (httpCode === 404 || httpCode === 410) {
      return json({
        status: 'dead' as LinkCheckStatus,
        httpCode,
        reason: httpCode === 410 ? 'Permanently deleted (410 Gone)' : 'Page/file not found (404)',
      });
    }
    if (httpCode === 451) {
      return json({
        status: 'policy' as LinkCheckStatus,
        httpCode,
        reason: 'Removed for legal / policy reasons (451)',
      });
    }

    if (
      resp.ok &&
      !contentType.includes('text/html') &&
      !contentType.includes('text/plain') &&
      (contentType.includes('application/') || contentType.includes('octet-stream'))
    ) {
      resp.body?.cancel?.().catch(() => {});
      return json({ status: 'working' as LinkCheckStatus, httpCode, reason: 'Direct file reachable' });
    }

    let text = '';
    if (contentType.includes('text/html') || contentType.includes('text/plain')) {
      const reader = resp.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder();
        let bytesRead = 0;
        while (bytesRead < 80000) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            bytesRead += value.byteLength;
            text += decoder.decode(value, { stream: true });
          }
        }
        reader.cancel().catch(() => {});
      } else {
        text = (await resp.text()).slice(0, 80000);
      }
    }

    const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    const scanText = `${pageTitle} ${stripHtmlForScan(text)}`;

    for (const p of POLICY_PATTERNS) {
      if (p.re.test(scanText)) {
        return json({ status: 'policy' as LinkCheckStatus, httpCode, reason: p.label });
      }
    }
    for (const p of DEAD_PATTERNS) {
      if (p.re.test(scanText)) {
        return json({ status: 'dead' as LinkCheckStatus, httpCode, reason: p.label });
      }
    }
    if (httpCode === 403 || httpCode === 429 || httpCode === 503) {
      return json({
        status: 'protected' as LinkCheckStatus,
        httpCode,
        reason: httpCode === 429 ? 'Rate limited by host (429)' : `Protected by host (${httpCode}) — check manually`,
      });
    }
    for (const p of PROTECTED_PATTERNS) {
      if (p.re.test(scanText)) {
        return json({ status: 'protected' as LinkCheckStatus, httpCode, reason: `${p.label} — open to verify` });
      }
    }
    if (httpCode >= 500) {
      return json({ status: 'error' as LinkCheckStatus, httpCode, reason: `Host server error (${httpCode})` });
    }
    if (resp.ok) {
      if (host.includes('mega.nz')) {
        return json({ status: 'protected' as LinkCheckStatus, httpCode, reason: 'MEGA encrypted link — open to verify' });
      }
      return json({
        status: 'working' as LinkCheckStatus,
        httpCode,
        reason: pageTitle ? `Active (${pageTitle.slice(0, 48)})` : 'Link reachable (200 OK)',
      });
    }

    return json({ status: 'error' as LinkCheckStatus, httpCode, reason: `Unexpected status (${httpCode})` });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return json({
      status: 'error' as LinkCheckStatus,
      httpCode: 0,
      reason: isAbort ? 'Timeout (9s)' : 'Network / DNS error',
    });
  } finally {
    clearTimeout(timeout);
  }
}

function slugifyRoute(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function buildGamePath(id: number | string, title: string): string {
  const slug = slugifyRoute(title);
  return slug ? `/game/${id}-${slug}` : `/game/${id}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function toIsoDate(raw: string | undefined | null): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

interface FirestoreField {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

interface FirestoreDocument {
  name?: string;
  updateTime?: string;
  fields?: Record<string, FirestoreField>;
}

function fsString(fields: Record<string, FirestoreField> | undefined, key: string): string {
  const f = fields?.[key];
  if (!f) return '';
  if (typeof f.stringValue === 'string') return f.stringValue.trim();
  if (typeof f.integerValue === 'string') return f.integerValue.trim();
  if (typeof f.doubleValue === 'number') return String(f.doubleValue);
  return '';
}

function fsNumber(fields: Record<string, FirestoreField> | undefined, key: string): number {
  const f = fields?.[key];
  if (!f) return NaN;
  if (typeof f.integerValue === 'string') return Number(f.integerValue);
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.stringValue === 'string') return Number(f.stringValue);
  return NaN;
}

function fsBool(fields: Record<string, FirestoreField> | undefined, key: string): boolean {
  return fields?.[key]?.booleanValue === true;
}

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq: string;
  priority: string;
}

function buildSitemapXml(entries: SitemapEntry[]): string {
  const rows = entries.map((e) => {
    const parts = [
      '  <url>',
      `    <loc>${escapeXml(e.loc)}</loc>`,
      ...(e.lastmod ? [`    <lastmod>${escapeXml(e.lastmod)}</lastmod>`] : []),
      `    <changefreq>${escapeXml(e.changefreq)}</changefreq>`,
      `    <priority>${escapeXml(e.priority)}</priority>`,
      '  </url>',
    ];
    return parts.join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...rows,
    '</urlset>',
  ].join('\n');
}

function coreSitemapEntries(origin: string): SitemapEntry[] {
  return [
    { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/top`, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/collections`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/request`, changefreq: 'monthly', priority: '0.5' },
  ];
}

function resolveCanonicalOrigin(url: URL): string {
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    return url.origin;
  }
  return url.origin || SITE_FALLBACK_ORIGIN;
}

const FIRESTORE_DB_PATH = `projects/${FIRESTORE_PROJECT_ID}/databases/(default)`;
const FIRESTORE_LISTEN_URL = 'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel';

function parseWebChannelDoc(raw: string): { found: boolean; doc: FirestoreDocument | null } {
  let idx = 0;
  let doc: FirestoreDocument | null = null;
  let sawTargetTerminal = false;
  while (idx < raw.length) {
    const nl = raw.indexOf('\n', idx);
    if (nl === -1) break;
    const len = parseInt(raw.slice(idx, nl).trim(), 10);
    if (!Number.isFinite(len) || len <= 0) break;
    if (nl + 1 + len > raw.length) break;
    const chunk = raw.slice(nl + 1, nl + 1 + len);
    idx = nl + 1 + len;
    try {
      const arr = JSON.parse(chunk) as unknown[];
      for (const item of arr) {
        const payload = (item as [number, Record<string, unknown>[]])?.[1]?.[0];
        if (!payload || typeof payload !== 'object') continue;
        const dc = payload.documentChange as { document?: FirestoreDocument } | undefined;
        if (dc?.document) {
          doc = dc.document;
        }
        const tc = payload.targetChange as { targetChangeType?: string } | undefined;
        if (tc?.targetChangeType === 'CURRENT' || tc?.targetChangeType === 'NO_CHANGE') {
          sawTargetTerminal = true;
        }
      }
    } catch {
      // Ignore partial/malformed frame
    }
  }
  return { found: sawTargetTerminal || doc !== null, doc };
}

async function fetchFirestoreDocWebChannel(docPath: string): Promise<FirestoreDocument | null> {
  const qsOpen = new URLSearchParams({
    VER: '8',
    database: FIRESTORE_DB_PATH,
    RID: String(Math.floor(Math.random() * 90000) + 10000),
    CVER: '22',
    'X-HTTP-Session-Id': 'gsessionid',
    zx: Math.random().toString(36).slice(2, 14),
    t: '1',
  });
  const body = new URLSearchParams({
    headers: 'X-Goog-Api-Client:gl-js/ fire/11.10.0\r\nContent-Type:text/plain\r\n',
    count: '1',
    ofs: '0',
    req0___data__: JSON.stringify({
      database: FIRESTORE_DB_PATH,
      addTarget: {
        documents: { documents: [`${FIRESTORE_DB_PATH}/documents/${docPath}`] },
        targetId: 2,
      },
    }),
  });

  const openRes = await fetch(`${FIRESTORE_LISTEN_URL}?${qsOpen.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!openRes.ok) {
    throw new Error(`Firestore WebChannel open HTTP ${openRes.status}`);
  }
  const gsessionid = openRes.headers.get('x-http-session-id') || '';
  const openText = await openRes.text();
  const cidMatch = openText.match(/\["c","([^"]+)"/);
  const cid = cidMatch?.[1] || '';
  if (!cid) {
    throw new Error('Firestore WebChannel missing session id');
  }

  const qsStream = new URLSearchParams({
    VER: '8',
    database: FIRESTORE_DB_PATH,
    ...(gsessionid ? { gsessionid } : {}),
    SID: cid,
    RID: 'rpc',
    TYPE: 'xmlhttp',
    AID: '0',
    CI: '0',
    zx: Math.random().toString(36).slice(2, 14),
    t: '1',
  });

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 5000);
  let collected = '';
  try {
    const streamRes = await fetch(`${FIRESTORE_LISTEN_URL}?${qsStream.toString()}`, {
      signal: ac.signal,
    });
    if (!streamRes.ok || !streamRes.body) {
      throw new Error(`Firestore WebChannel stream HTTP ${streamRes.status}`);
    }
    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      collected += decoder.decode(value, { stream: true });
      if (
        collected.includes('"CURRENT"') ||
        collected.includes('"NO_CHANGE"') ||
        collected.includes('"documentDelete"')
      ) {
        const parsed = parseWebChannelDoc(collected);
        if (parsed.found) {
          reader.cancel().catch(() => {});
          return parsed.doc;
        }
      }
    }
    reader.cancel().catch(() => {});
  } catch {
    // Parse whatever complete frames arrived before abort
  } finally {
    clearTimeout(timer);
  }

  return parseWebChannelDoc(collected).doc;
}

function appendManifestEntries(entries: SitemapEntry[], manifestDoc: FirestoreDocument, origin: string): number {
  const rawGames = fsString(manifestDoc.fields, 'entries');
  const rawCollections = fsString(manifestDoc.fields, 'collections');
  const manifestDate = toIsoDate(fsString(manifestDoc.fields, 'updatedAt') || manifestDoc.updateTime);

  const seenCol = new Set<string>();
  if (rawCollections) {
    for (const line of rawCollections.split('\n')) {
      const slug = line.trim();
      if (!slug || seenCol.has(slug)) continue;
      seenCol.add(slug);
      entries.push({
        loc: `${origin}/collections/${slug}`,
        ...(manifestDate ? { lastmod: manifestDate } : {}),
        changefreq: 'weekly',
        priority: '0.7',
      });
    }
  }

  const seenGame = new Set<string>();
  if (rawGames) {
    for (const line of rawGames.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const [rawId, rawSlug = '', rawDate = ''] = trimmed.split('|');
      if (!/^\d+$/.test(rawId) || seenGame.has(rawId)) continue;
      seenGame.add(rawId);
      const safeSlug = rawSlug.replace(/[^a-z0-9-]/gi, '').toLowerCase();
      const path = safeSlug ? `/game/${rawId}-${safeSlug}` : `/game/${rawId}`;
      const lastmod = toIsoDate(rawDate) || manifestDate;
      entries.push({
        loc: `${origin}${path}`,
        ...(lastmod ? { lastmod } : {}),
        changefreq: 'weekly',
        priority: '0.8',
      });
    }
  }

  return seenGame.size;
}

async function fetchSitemapEntriesFromFirestore(origin: string): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [...coreSitemapEntries(origin)];

  // 1) Primary: Read compact 1-doc manifest via Firestore WebChannel (matches Firebase Web SDK; immune to REST 429)
  try {
    const wcDoc = await fetchFirestoreDocWebChannel(`gameDetails/${SITEMAP_INDEX_DOC_ID}`);
    if (wcDoc) {
      const count = appendManifestEntries(entries, wcDoc, origin);
      if (count > 0) return entries;
    }
  } catch {
    // Fall through to REST manifest / full catalogue fallback
  }

  // 2) Secondary: Try REST manifest
  const manifestRes = await fetch(`${FIRESTORE_BASE}/gameDetails/${SITEMAP_INDEX_DOC_ID}`);
  if (manifestRes.ok) {
    const manifestDoc = (await manifestRes.json()) as FirestoreDocument;
    const count = appendManifestEntries(entries, manifestDoc, origin);
    if (count > 0) return entries;
  } else if (manifestRes.status !== 404) {
    throw new Error(`Firestore manifest HTTP ${manifestRes.status}`);
  }

  // 2) Fallback: automatically page through all documents in `games`
  const seenIds = new Set<string>();
  let pageToken = '';
  for (let page = 0; page < 25; page++) {
    const query = new URLSearchParams();
    query.set('pageSize', '300');
    query.append('mask.fieldPaths', 'id');
    query.append('mask.fieldPaths', 'title');
    query.append('mask.fieldPaths', 'updatedAt');
    if (pageToken) query.set('pageToken', pageToken);

    const listRes = await fetch(`${FIRESTORE_BASE}/games?${query.toString()}`);
    if (!listRes.ok) {
      throw new Error(`Firestore games list HTTP ${listRes.status}`);
    }
    const data = (await listRes.json()) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };

    for (const doc of data.documents ?? []) {
      const docId = (doc.name?.split('/').pop() || '').trim();
      const numId = fsNumber(doc.fields, 'id');
      const finalId = Number.isFinite(numId) && numId > 0 ? String(Math.floor(numId)) : docId;
      if (!/^\d+$/.test(finalId) || seenIds.has(finalId)) continue;
      const title = fsString(doc.fields, 'title');
      if (!title) continue;
      seenIds.add(finalId);
      const lastmod = toIsoDate(fsString(doc.fields, 'updatedAt') || doc.updateTime);
      entries.push({
        loc: `${origin}${buildGamePath(finalId, title)}`,
        ...(lastmod ? { lastmod } : {}),
        changefreq: 'weekly',
        priority: '0.8',
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return entries;
}

async function handleSitemap(
  request: Request,
  url: URL,
  ctx?: WorkerExecutionContext
): Promise<Response> {
  const origin = resolveCanonicalOrigin(url);
  const cache = getEdgeCache();
  const cacheKey = new Request(`${origin}/__seo_cache__/sitemap.xml`, { method: 'GET' });
  const lastGoodKey = new Request(`${origin}/__seo_cache__/sitemap-last-good.xml`, { method: 'GET' });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set('Content-Type', 'application/xml; charset=utf-8');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('X-Sitemap-Source', 'edge-cache');
      return new Response(request.method === 'HEAD' ? null : await cached.text(), {
        status: 200,
        headers,
      });
    }
  }

  try {
    const entries = await fetchSitemapEntriesFromFirestore(origin);
    const xml = buildSitemapXml(entries);
    const resp = new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400',
        'X-Content-Type-Options': 'nosniff',
        'X-Sitemap-Source': 'firestore',
      },
    });
    if (cache) {
      const lastGoodResp = new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=604800, s-maxage=604800',
          'X-Content-Type-Options': 'nosniff',
        },
      });
      const putFresh = cache.put(cacheKey, resp.clone());
      const putGood = cache.put(lastGoodKey, lastGoodResp);
      ctx?.waitUntil?.(Promise.all([putFresh, putGood]));
    }
    if (request.method === 'HEAD') {
      return new Response(null, { status: 200, headers: resp.headers });
    }
    return resp;
  } catch {
    // Serve last-known-good full sitemap if available, else valid core XML with HTTP 200
    // and short 5-min TTL so Google Search Console never errors with 503 and automatically
    // picks up all games once Firestore quota resets.
    if (cache) {
      const stale = await cache.match(lastGoodKey);
      if (stale) {
        const headers = new Headers({
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300, s-maxage=300',
          'X-Content-Type-Options': 'nosniff',
          'X-Sitemap-Source': 'stale-cache',
        });
        return new Response(request.method === 'HEAD' ? null : await stale.text(), {
          status: 200,
          headers,
        });
      }
    }

    const fallbackXml = buildSitemapXml(coreSitemapEntries(origin));
    const headers = new Headers({
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Sitemap-Source': 'core-fallback',
    });
    return new Response(request.method === 'HEAD' ? null : fallbackXml, {
      status: 200,
      headers,
    });
  }
}

function handleRobots(request: Request, url: URL): Response {
  const origin = resolveCanonicalOrigin(url);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /saved',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
  const headers = new Headers({
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
}

interface GameSeoInfo {
  id: string;
  title: string;
  size: string;
  build: string;
  imageUrl: string;
  genre: string;
  developer: string;
  releaseYear: string;
  description: string;
  isPremium: boolean;
  price: number;
  currency: string;
}

async function fetchSingleGameForSeo(
  gameId: string,
  origin: string,
  ctx?: WorkerExecutionContext
): Promise<GameSeoInfo | null> {
  const cache = getEdgeCache();
  const cacheKey = new Request(`${origin}/__seo_cache__/game/${gameId}`, { method: 'GET' });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const data = (await cached.json().catch(() => null)) as GameSeoInfo | null;
      return data;
    }
  }

  let doc: FirestoreDocument | null = null;
  try {
    doc = await fetchFirestoreDocWebChannel(`games/${encodeURIComponent(gameId)}`);
  } catch {
    doc = null;
  }

  if (!doc) {
    const query = new URLSearchParams();
    for (const field of [
      'id',
      'title',
      'size',
      'build',
      'imageUrl',
      'genre',
      'developer',
      'releaseYear',
      'description',
      'isPremium',
      'price',
      'currency',
    ]) {
      query.append('mask.fieldPaths', field);
    }

    const res = await fetch(`${FIRESTORE_BASE}/games/${encodeURIComponent(gameId)}?${query.toString()}`);
    if (!res.ok) return null;
    doc = (await res.json()) as FirestoreDocument;
  }

  const title = fsString(doc.fields, 'title');
  if (!title) return null;

  const info: GameSeoInfo = {
    id: gameId,
    title,
    size: fsString(doc.fields, 'size'),
    build: fsString(doc.fields, 'build'),
    imageUrl: fsString(doc.fields, 'imageUrl'),
    genre: fsString(doc.fields, 'genre'),
    developer: fsString(doc.fields, 'developer'),
    releaseYear: fsString(doc.fields, 'releaseYear'),
    description: fsString(doc.fields, 'description'),
    isPremium: fsBool(doc.fields, 'isPremium'),
    price: fsNumber(doc.fields, 'price'),
    currency: fsString(doc.fields, 'currency') || 'BDT',
  };

  if (cache) {
    const putPromise = cache.put(
      cacheKey,
      new Response(JSON.stringify(info), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      })
    );
    ctx?.waitUntil?.(putPromise);
  }

  return info;
}

function replaceMetaTag(html: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

function injectSeoMeta(
  html: string,
  meta: {
    title: string;
    description: string;
    canonical: string;
    image?: string;
    robots?: string;
    jsonLd?: Record<string, unknown> | null;
  }
): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeCanonical = escapeHtmlAttr(meta.canonical);
  const safeImage = escapeHtmlAttr(meta.image || DEFAULT_OG_IMAGE);
  const safeRobots = escapeHtmlAttr(meta.robots || 'index, follow');

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = replaceMetaTag(
    out,
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+name="robots"[\s\S]*?\/>/i,
    `<meta name="robots" content="${safeRobots}" />`
  );
  out = replaceMetaTag(
    out,
    /<link\s+rel="canonical"[\s\S]*?\/>/i,
    `<link rel="canonical" href="${safeCanonical}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+property="og:url"[\s\S]*?\/>/i,
    `<meta property="og:url" content="${safeCanonical}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+property="og:title"[\s\S]*?\/>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+property="og:description"[\s\S]*?\/>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+property="og:image"[\s\S]*?\/>/i,
    `<meta property="og:image" content="${safeImage}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  out = replaceMetaTag(
    out,
    /<meta\s+name="twitter:image"[\s\S]*?\/>/i,
    `<meta name="twitter:image" content="${safeImage}" />`
  );

  if (meta.jsonLd) {
    const ldScript = `<script id="gv-dynamic-jsonld" type="application/ld+json">${safeJsonLd(meta.jsonLd)}</script>`;
    out = out.replace('</head>', `    ${ldScript}\n  </head>`);
  }

  return out;
}

function titleFromSlug(slug: string): string {
  return decodeURIComponent(slug)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

async function handleSeoHtmlPage(
  request: Request,
  env: WorkerEnv,
  url: URL,
  ctx?: WorkerExecutionContext
): Promise<Response> {
  const origin = resolveCanonicalOrigin(url);
  const cleanPath = url.pathname.replace(/\/+$/, '') || '/';
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', url.origin), { method: 'GET' }));
  if (!assetRes.ok) {
    return env.ASSETS.fetch(request);
  }
  const html = await assetRes.text();

  const gameMatch = cleanPath.match(/^\/game\/(\d+)(?:-[^/]*)?$/i);
  if (gameMatch) {
    const gameId = gameMatch[1];
    try {
      const game = await fetchSingleGameForSeo(gameId, origin, ctx);
      if (game) {
        const canonicalPath = buildGamePath(game.id, game.title);
        const canonicalUrl = `${origin}${canonicalPath}`;
        const rawDesc = game.description
          ? game.description.replace(/\s+/g, ' ').trim().slice(0, 158)
          : `Download ${game.title}${game.size ? ` (${game.size})` : ''}${game.build ? ` Build ${game.build}` : ''} for PC on Game AOV — direct mirrors, requirements, and community ratings.`;
        const image = /^https?:\/\//i.test(game.imageUrl) ? game.imageUrl : DEFAULT_OG_IMAGE;

        const videoGameLd: Record<string, unknown> = {
          '@context': 'https://schema.org',
          '@type': 'VideoGame',
          name: game.title,
          url: canonicalUrl,
          image,
          description: rawDesc,
          operatingSystem: 'Windows',
          applicationCategory: 'Game',
          publisher: { '@type': 'Organization', name: 'Game AOV' },
        };
        if (game.genre) videoGameLd.genre = game.genre;
        if (game.developer) {
          videoGameLd.author = { '@type': 'Organization', name: game.developer };
        }
        if (game.releaseYear && /^\d{4}$/.test(game.releaseYear)) {
          videoGameLd.datePublished = game.releaseYear;
        }
        if (game.isPremium && Number.isFinite(game.price) && game.price > 0) {
          videoGameLd.offers = {
            '@type': 'Offer',
            price: String(game.price),
            priceCurrency: game.currency,
            url: canonicalUrl,
          };
        } else {
          videoGameLd.offers = {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
            url: canonicalUrl,
          };
        }

        const rewritten = injectSeoMeta(html, {
          title: `${game.title} — Game AOV`,
          description: rawDesc,
          canonical: canonicalUrl,
          image,
          robots: 'index, follow',
          jsonLd: videoGameLd,
        });

        return new Response(request.method === 'HEAD' ? null : rewritten, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=300, s-maxage=1800',
          },
        });
      }
    } catch {
      // Fall through to clean canonical HTML shell on transient Firestore failure
    }
  }

  let title = 'Game AOV';
  let description = DEFAULT_DESCRIPTION;
  let robots = 'index, follow';

  const colMatch = cleanPath.match(/^\/collections\/([^/]+)$/i);
  if (colMatch) {
    const colName = titleFromSlug(colMatch[1]);
    title = `${colName} Collection — Game AOV`;
    description = `Browse every ${colName} PC game installment on Game AOV with direct download mirrors and file sizes.`;
  } else if (cleanPath === '/top') {
    title = 'Top Picks — Game AOV';
    description = 'Most downloaded and highest-rated PC games on Game AOV.';
  } else if (cleanPath === '/collections') {
    title = 'Collections — Game AOV';
    description = 'Explore PC game franchises and series grouped cleanly on Game AOV.';
  } else if (cleanPath === '/request') {
    title = 'Request a Game — Game AOV';
    description = 'Request PC games to be added to the Game AOV live catalogue.';
  } else if (cleanPath === '/saved') {
    title = 'Saved Games — Game AOV';
    description = 'Your saved PC games library on Game AOV.';
    robots = 'noindex, follow';
  }

  const rewritten = injectSeoMeta(html, {
    title,
    description,
    canonical: `${origin}${cleanPath}`,
    robots,
  });

  return new Response(request.method === 'HEAD' ? null : rewritten, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
    },
  });
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx?: WorkerExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const isRead = request.method === 'GET' || request.method === 'HEAD';

    if (isRead && url.pathname === '/sitemap.xml') {
      return handleSitemap(request, url, ctx);
    }

    if (isRead && url.pathname === '/robots.txt') {
      return handleRobots(request, url);
    }

    if (request.method === 'POST' && url.pathname.startsWith('/api/')) {
      switch (url.pathname) {
        case '/api/upload-imgbb':
          return handleUploadImgbb(request);
        case '/api/upload-archive':
          return handleUploadArchive(request);
        case '/api/game-details':
          return handleGameDetails(request, env);
        case '/api/parse-game':
          return handleParseGame(request, env);
        case '/api/check-link':
          return handleCheckLink(request);
        default:
          return json({ error: 'Not found' }, 404);
      }
    }

    if (
      isRead &&
      (url.pathname === '/' ||
        url.pathname === '/top' ||
        url.pathname === '/collections' ||
        url.pathname.startsWith('/collections/') ||
        url.pathname === '/saved' ||
        url.pathname === '/request' ||
        url.pathname.startsWith('/game/'))
    ) {
      return handleSeoHtmlPage(request, env, url, ctx);
    }

    return env.ASSETS.fetch(request);
  },
};
