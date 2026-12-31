interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  GEMINI_API_KEY?: string;
}

const GEMINI_MODEL = 'gemini-3-flash-preview';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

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

    return env.ASSETS.fetch(request);
  },
};
