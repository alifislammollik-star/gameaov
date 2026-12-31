import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = 'gemini-3-flash-preview';

function createGeminiClient(overrideKey?: string): GoogleGenAI | null {
  const apiKey = (overrideKey && overrideKey.trim()) || process.env.GEMINI_API_KEY || '';
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
  });
}

function sanitizeHeaderSecret(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n]/g, '').trim().slice(0, 256);
}

const app = express();

// ImgBB image upload proxy (mounted before 1mb global JSON limit)
app.post('/api/upload-imgbb', express.json({ limit: '45mb' }), async (req, res) => {
  try {
    const apiKey = sanitizeHeaderSecret(req.header('x-imgbb-api-key'));
    if (!apiKey) {
      return res.status(400).json({
        error: 'ImgBB API key is missing. Add it inside Admin > API Vault.',
      });
    }

    const rawImage = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!rawImage) {
      return res.status(400).json({ error: 'Image payload is required.' });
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
      return res.status(upstream.status >= 400 ? upstream.status : 502).json({ error: msg });
    }

    return res.json({
      url: data.data.display_url || data.data.url || '',
      deleteUrl: data.data.delete_url || '',
      thumbUrl: data.data.thumb?.url || '',
    });
  } catch (err) {
    console.error('Error in /api/upload-imgbb:', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to upload image to ImgBB.',
    });
  }
});

// Internet Archive S3-Like streaming upload proxy (streams raw file body directly without RAM buffering)
app.post('/api/upload-archive', (req, res) => {
  const accessKey = sanitizeHeaderSecret(req.header('x-ia-access-key'));
  const secretKey = sanitizeHeaderSecret(req.header('x-ia-secret-key'));
  const rawBucket = typeof req.header('x-ia-bucket') === 'string' ? req.header('x-ia-bucket')!.trim() : '';
  const rawFilename = typeof req.header('x-ia-filename') === 'string' ? req.header('x-ia-filename')!.trim() : '';
  const rawTitle = typeof req.header('x-ia-title') === 'string' ? req.header('x-ia-title')!.trim() : '';

  if (!accessKey || !secretKey) {
    return res.status(400).json({
      error: 'Internet Archive S3 Access Key & Secret Key are required. Save them in Admin > API Vault.',
    });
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
    return res.status(400).json({
      error: 'Invalid Archive identifier/bucket (must be 5-90 lowercase letters, numbers, or dashes).',
    });
  }
  if (!filename || !/^[a-zA-Z0-9][a-zA-Z0-9._()-]{0,159}$/.test(filename)) {
    return res.status(400).json({ error: 'Invalid upload filename.' });
  }

  const contentLength = req.headers['content-length'];
  const safeTitle = rawTitle.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);

  const outHeaders: Record<string, string> = {
    Authorization: `LOW ${accessKey}:${secretKey}`,
    'x-archive-auto-make-bucket': '1',
    'x-archive-meta-mediatype': 'software',
    'Content-Type': 'application/octet-stream',
  };
  if (safeTitle) {
    outHeaders['x-archive-meta-title'] = safeTitle;
  }
  if (contentLength) {
    outHeaders['Content-Length'] = contentLength;
    outHeaders['x-archive-size-hint'] = contentLength;
  }

  let finished = false;
  const iaReq = https.request(
    {
      hostname: 's3.us.archive.org',
      port: 443,
      path: `/${encodeURIComponent(bucket)}/${encodeURIComponent(filename)}`,
      method: 'PUT',
      headers: outHeaders,
    },
    (iaRes) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      iaRes.on('data', (chunk: Buffer) => {
        if (totalBytes < 16384) {
          chunks.push(chunk);
          totalBytes += chunk.length;
        }
      });
      iaRes.on('end', () => {
        if (finished) return;
        finished = true;
        const status = iaRes.statusCode || 502;
        const bodyText = Buffer.concat(chunks).toString('utf8');
        if (status >= 200 && status < 300) {
          return res.json({
            ok: true,
            bucket,
            filename,
            url: `https://archive.org/download/${encodeURIComponent(bucket)}/${encodeURIComponent(filename)}`,
            detailsUrl: `https://archive.org/details/${encodeURIComponent(bucket)}`,
          });
        }
        const msgMatch = bodyText.match(/<Message>([\s\S]*?)<\/Message>/i);
        const reason = msgMatch?.[1]?.trim() || bodyText.trim().slice(0, 240) || `Internet Archive returned HTTP ${status}`;
        return res.status(status >= 400 && status < 600 ? status : 502).json({ error: reason });
      });
    }
  );

  iaReq.on('error', (err) => {
    if (finished) return;
    finished = true;
    console.error('Internet Archive S3 stream error:', err.message);
    if (!res.headersSent) {
      res.status(502).json({ error: `Internet Archive connection error: ${err.message}` });
    }
  });

  req.on('aborted', () => {
    if (!finished) {
      finished = true;
      iaReq.destroy();
    }
  });

  req.pipe(iaReq);
});

app.use(express.json({ limit: '1mb' }));

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Strip markdown code fences if present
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

app.post('/api/game-details', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const size = typeof req.body?.size === 'string' ? req.body.size.trim() : '';
    const build = typeof req.body?.build === 'string' ? req.body.build.trim() : '';

    if (!title || title.length > 200) {
      return res.status(400).json({ error: 'Valid game title is required.' });
    }

    const overrideKey = sanitizeHeaderSecret(req.header('x-gemini-api-key'));
    const ai = createGeminiClient(overrideKey);
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Save it in Admin > API Vault or set GEMINI_API_KEY.',
      });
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
      `  "minSpecs": {`,
      `    "os": "Minimum OS (e.g. Windows 10 64-bit)",`,
      `    "processor": "Minimum CPU",`,
      `    "memory": "Minimum RAM",`,
      `    "graphics": "Minimum GPU",`,
      `    "directx": "DirectX version",`,
      `    "storage": "Storage space required"`,
      `  },`,
      `  "recSpecs": {`,
      `    "os": "Recommended OS",`,
      `    "processor": "Recommended CPU",`,
      `    "memory": "Recommended RAM",`,
      `    "graphics": "Recommended GPU",`,
      `    "directx": "DirectX version",`,
      `    "storage": "Storage space required"`,
      `  }`,
      `}`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
      generation_config: { thinking_level: 'low' },
    });

    const rawText = interaction.output_text ?? '';
    const parsed = extractJsonObject(rawText);

    if (!parsed || typeof parsed.description !== 'string') {
      return res.status(502).json({
        error: 'Could not parse verified game details from search response.',
      });
    }

    // Collect grounded citation links
    const sourceMap = new Map<string, { url: string; title: string }>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !sourceMap.has(ann.url)) {
                sourceMap.set(ann.url, {
                  url: ann.url,
                  title: ann.title || ann.url,
                });
              }
            }
          }
        }
      }
    }

    const cleanSpecs = (obj: unknown) => {
      const s = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
      return {
        os: String(s.os || 'Windows 10 (64-bit)'),
        processor: String(s.processor || 'Intel Core i5 / AMD Ryzen 5'),
        memory: String(s.memory || '8 GB RAM'),
        graphics: String(s.graphics || 'DirectX 11 compatible GPU'),
        directx: String(s.directx || 'Version 11'),
        storage: String(s.storage || (size ? `${size} available space` : 'Varies by edition')),
      };
    };

    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 6)
      : [];

    return res.json({
      description: String(parsed.description).trim(),
      genre: String(parsed.genre || 'PC Game').trim(),
      developer: String(parsed.developer || 'Unknown Developer').trim(),
      publisher: String(parsed.publisher || '').trim(),
      releaseYear: String(parsed.releaseYear || '').trim(),
      mode: String(parsed.mode || 'Single-player').trim(),
      highlights,
      minSpecs: cleanSpecs(parsed.minSpecs),
      recSpecs: cleanSpecs(parsed.recSpecs),
      verifiedOnline: true,
      sources: Array.from(sourceMap.values()).slice(0, 5),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error in /api/game-details:', err);
    const message = err instanceof Error ? err.message : 'Failed to verify game details online.';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/parse-game', async (req, res) => {
  try {
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
    if (!rawText || rawText.length < 3) {
      return res.status(400).json({ error: 'Paste some game details or links first.' });
    }
    if (rawText.length > 20000) {
      return res.status(400).json({ error: 'Input text is too long (max 20,000 characters).' });
    }

    const overrideKey = sanitizeHeaderSecret(req.header('x-gemini-api-key'));
    const ai = createGeminiClient(overrideKey);
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Save it in Admin > API Vault or set GEMINI_API_KEY.',
      });
    }

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Exact clean PC game title and edition' },
        size: { type: 'string', description: 'File size like "45.2 GB" or "850 MB", empty if missing' },
        build: { type: 'string', description: 'Build/version string like "1.12.0", empty if missing' },
        imageUrl: { type: 'string', description: 'Cover poster/image URL (e.g. i.ibb.co, .jpg, .png, .webp), empty if missing' },
        links: {
          type: 'array',
          description: 'All download mirror links (NEVER include the cover image URL here)',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'Short label e.g. Fast Download, GoFile, Pixeldrain, Mirror 2' },
              url: { type: 'string', description: 'Direct download URL' },
            },
            required: ['label', 'url'],
          },
        },
        description: { type: 'string', description: 'Clean, engaging 2-3 paragraph PC game overview description' },
        genre: { type: 'string' },
        developer: { type: 'string' },
        publisher: { type: 'string' },
        releaseYear: { type: 'string' },
        mode: { type: 'string', description: 'e.g. Single-player, Co-op, Multiplayer' },
        highlights: {
          type: 'array',
          items: { type: 'string' },
          description: '3 to 5 concise gameplay feature highlights',
        },
        minSpecs: {
          type: 'object',
          properties: {
            os: { type: 'string' },
            processor: { type: 'string' },
            memory: { type: 'string' },
            graphics: { type: 'string' },
            directx: { type: 'string' },
            storage: { type: 'string' },
          },
          required: ['os', 'processor', 'memory', 'graphics', 'directx', 'storage'],
        },
        recSpecs: {
          type: 'object',
          properties: {
            os: { type: 'string' },
            processor: { type: 'string' },
            memory: { type: 'string' },
            graphics: { type: 'string' },
            directx: { type: 'string' },
            storage: { type: 'string' },
          },
          required: ['os', 'processor', 'memory', 'graphics', 'directx', 'storage'],
        },
      },
      required: ['title', 'size', 'build', 'imageUrl', 'links', 'description', 'genre', 'developer', 'publisher', 'releaseYear', 'mode', 'highlights', 'minSpecs', 'recSpecs'],
    };

    let output = '';
    try {
      const verifiedInteraction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a precise PC game catalog parser and online verifier. Extract every field from the user pasted text (which may mix English and Bengali notes, image URLs, download URLs, sizes, versions, and descriptions), AND use Google Search to verify exact official title, developer, publisher, releaseYear, genre, mode, highlights, and accurate PC minSpecs/recSpecs. Rules: (1) Put direct image/poster URLs ONLY into imageUrl, NEVER into links. (2) Put ALL download/mirror/archive links into links with clean short labels. (3) Preserve any user-supplied size, build, imageUrl, and download URLs accurately. (4) Return ONLY a valid JSON object matching the keys: title, size, build, imageUrl, links ([{label, url}]), description, genre, developer, publisher, releaseYear, mode, highlights (string[]), minSpecs ({os, processor, memory, graphics, directx, storage}), recSpecs ({os, processor, memory, graphics, directx, storage}).',
        input: rawText,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      output = verifiedInteraction.output_text?.trim() || '';
    } catch {
      const fallbackInteraction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a precise PC game catalog parser. Extract every field accurately from messy, unstructured pasted text (which may mix English and Bengali notes, image URLs, download URLs, sizes, versions, and descriptions). Rules: (1) Put direct image/poster links (such as i.ibb.co, imgur, .png, .jpg, .jpeg, .webp) ONLY into imageUrl, NEVER into links. (2) Put ALL download/mirror/archive links (gofile, pixeldrain, mediafire, mega, drive, archive.org, datanodes, buzzheavier, etc.) into links with clean short labels. (3) Keep the exact game title without junk tags or file extensions. (4) If description/metadata/specs are missing from the input text, fill accurate concise details for that exact PC game.',
        input: rawText,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      output = fallbackInteraction.output_text?.trim() || '';
    }

    const parsed = extractJsonObject(output);
    if (!parsed || typeof parsed.title !== 'string') {
      return res.status(502).json({
        error: 'Could not parse structured game data from the AI response.',
      });
    }

    const cleanSpecs = (obj: unknown, fallbackSize: string) => {
      const s = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
      return {
        os: String(s.os || 'Windows 10 (64-bit)'),
        processor: String(s.processor || 'Intel Core i5 / AMD Ryzen 5'),
        memory: String(s.memory || '8 GB RAM'),
        graphics: String(s.graphics || 'DirectX 11 compatible GPU'),
        directx: String(s.directx || 'Version 11'),
        storage: String(s.storage || (fallbackSize ? `${fallbackSize} available space` : 'Varies by edition')),
      };
    };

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

    return res.json({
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
    console.error('Error in /api/parse-game:', err);
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 401 || status === 403
        ? 'API key invalid or denied. Please verify GEMINI_API_KEY in the server environment.'
        : status === 429
        ? 'AI rate limit reached. Please wait a moment and try again.'
        : err instanceof Error
        ? err.message
        : 'Failed to auto-fill form with AI.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

// Download link status checker for admin panel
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
  if (/^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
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

app.post('/api/check-link', async (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!rawUrl) {
    return res.json({ status: 'dead' as LinkCheckStatus, httpCode: 0, reason: 'Empty URL' });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return res.json({ status: 'dead' as LinkCheckStatus, httpCode: 0, reason: 'Invalid protocol' });
    }
    if (isPrivateHostname(parsedUrl.hostname)) {
      return res.json({ status: 'error' as LinkCheckStatus, httpCode: 0, reason: 'Blocked local address' });
    }
  } catch {
    return res.json({ status: 'dead' as LinkCheckStatus, httpCode: 0, reason: 'Malformed URL' });
  }

  // Known host-specific API quick check for GoFile/Pixeldrain gives ultra-accurate dead detection
  const host = parsedUrl.hostname.toLowerCase();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    // Pixeldrain direct file API check
    if (host.includes('pixeldrain.com')) {
      const pdMatch = parsedUrl.pathname.match(/\/(?:u|l)\/([A-Za-z0-9]+)/);
      if (pdMatch) {
        const apiKind = parsedUrl.pathname.startsWith('/l/') ? 'list' : 'file';
        const apiResp = await fetch(`https://pixeldrain.com/api/${apiKind}/${pdMatch[1]}/info`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36' },
        });
        if (apiResp.status === 404) {
          return res.json({ status: 'dead', httpCode: 404, reason: 'Pixeldrain file deleted (404)' });
        }
        if (apiResp.ok) {
          const info = (await apiResp.json().catch(() => ({}))) as { success?: boolean; message?: string; can_download?: boolean; availability?: string };
          if (info.availability && /dmca|copyright|policy|removed|deleted/i.test(info.availability)) {
            return res.json({ status: 'policy', httpCode: 200, reason: `Pixeldrain: ${info.availability}` });
          }
          if (info.success === false) {
            return res.json({ status: 'dead', httpCode: 404, reason: info.message || 'File not found' });
          }
          return res.json({ status: 'working', httpCode: 200, reason: 'File available (Pixeldrain API)' });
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
      return res.json({
        status: 'dead' as LinkCheckStatus,
        httpCode,
        reason: httpCode === 410 ? 'Permanently deleted (410 Gone)' : 'Page/file not found (404)',
      });
    }

    if (httpCode === 451) {
      return res.json({
        status: 'policy' as LinkCheckStatus,
        httpCode,
        reason: 'Removed for legal / policy reasons (451)',
      });
    }

    // Direct binary/archive file response is definitely live!
    if (
      resp.ok &&
      !contentType.includes('text/html') &&
      !contentType.includes('text/plain') &&
      (contentType.includes('application/') || contentType.includes('octet-stream'))
    ) {
      resp.body?.cancel?.().catch(() => {});
      return res.json({
        status: 'working' as LinkCheckStatus,
        httpCode,
        reason: 'Direct file reachable',
      });
    }

    // Read only first ~80KB of HTML to keep server super fast & lightweight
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

    // 1. Check Policy / DMCA / Takedown FIRST
    for (const p of POLICY_PATTERNS) {
      if (p.re.test(scanText)) {
        return res.json({
          status: 'policy' as LinkCheckStatus,
          httpCode,
          reason: p.label,
        });
      }
    }

    // 2. Check Deleted / Not Found / Expired
    for (const p of DEAD_PATTERNS) {
      if (p.re.test(scanText)) {
        return res.json({
          status: 'dead' as LinkCheckStatus,
          httpCode,
          reason: p.label,
        });
      }
    }

    // 3. Check Cloudflare / Captcha / 403 / 429
    if (httpCode === 403 || httpCode === 429 || httpCode === 503) {
      return res.json({
        status: 'protected' as LinkCheckStatus,
        httpCode,
        reason: httpCode === 429 ? 'Rate limited by host (429)' : `Protected by host (${httpCode}) — check manually`,
      });
    }

    for (const p of PROTECTED_PATTERNS) {
      if (p.re.test(scanText)) {
        return res.json({
          status: 'protected' as LinkCheckStatus,
          httpCode,
          reason: `${p.label} — open to verify`,
        });
      }
    }

    if (httpCode >= 500) {
      return res.json({
        status: 'error' as LinkCheckStatus,
        httpCode,
        reason: `Host server error (${httpCode})`,
      });
    }

    if (resp.ok) {
      // GoFile / Mega are JS-rendered SPAs, note manual check if very generic title
      if (host.includes('mega.nz')) {
        return res.json({
          status: 'protected' as LinkCheckStatus,
          httpCode,
          reason: 'MEGA encrypted link — open to verify',
        });
      }
      return res.json({
        status: 'working' as LinkCheckStatus,
        httpCode,
        reason: pageTitle ? `Active (${pageTitle.slice(0, 48)})` : 'Link reachable (200 OK)',
      });
    }

    return res.json({
      status: 'error' as LinkCheckStatus,
      httpCode,
      reason: `Unexpected status (${httpCode})`,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return res.json({
      status: 'error' as LinkCheckStatus,
      httpCode: 0,
      reason: isAbort ? 'Timeout (9s)' : 'Network / DNS error',
    });
  } finally {
    clearTimeout(timeout);
  }
});

// Dynamic automatic SEO routes (/sitemap.xml & /robots.txt) mirroring worker/index.ts
const FIRESTORE_PROJECT_ID = 'game-85ead';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents`;
const SITEMAP_INDEX_DOC_ID = 'site-sitemap-index';
const DEFAULT_OG_IMAGE = 'https://i.ibb.co.com/VpCgY2xr/photo-2026-12-30-23-34-24-Photoroom.png';
const DEFAULT_DESCRIPTION =
  'Game AOV — Discover and browse PC games with featured spotlights, smart search, size filters, franchise collections, saved lists, and direct download mirrors.';

function slugifySeoRoute(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function buildSeoGamePath(id: number | string, title: string): string {
  const slug = slugifySeoRoute(title);
  return slug ? `/game/${id}-${slug}` : `/game/${id}`;
}

function escapeXmlSeo(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttrSeo(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toIsoDateSeo(raw: string | undefined | null): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

interface FsField {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

interface FsDoc {
  name?: string;
  updateTime?: string;
  fields?: Record<string, FsField>;
}

function getFsStr(fields: Record<string, FsField> | undefined, key: string): string {
  const f = fields?.[key];
  if (!f) return '';
  if (typeof f.stringValue === 'string') return f.stringValue.trim();
  if (typeof f.integerValue === 'string') return f.integerValue.trim();
  if (typeof f.doubleValue === 'number') return String(f.doubleValue);
  return '';
}

function getFsNum(fields: Record<string, FsField> | undefined, key: string): number {
  const f = fields?.[key];
  if (!f) return NaN;
  if (typeof f.integerValue === 'string') return Number(f.integerValue);
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.stringValue === 'string') return Number(f.stringValue);
  return NaN;
}

function getReqOrigin(req: express.Request): string {
  const proto = (req.header('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const host = (req.header('x-forwarded-host') || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

interface SitemapRow {
  loc: string;
  lastmod?: string;
  changefreq: string;
  priority: string;
}

function renderSitemapXml(entries: SitemapRow[]): string {
  const body = entries.map((e) =>
    [
      '  <url>',
      `    <loc>${escapeXmlSeo(e.loc)}</loc>`,
      ...(e.lastmod ? [`    <lastmod>${escapeXmlSeo(e.lastmod)}</lastmod>`] : []),
      `    <changefreq>${escapeXmlSeo(e.changefreq)}</changefreq>`,
      `    <priority>${escapeXmlSeo(e.priority)}</priority>`,
      '  </url>',
    ].join('\n')
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...body,
    '</urlset>',
  ].join('\n');
}

function coreSitemapRows(origin: string): SitemapRow[] {
  return [
    { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/top`, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/collections`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/request`, changefreq: 'monthly', priority: '0.5' },
  ];
}

let cachedSitemap: { origin: string; xml: string; expiresAt: number } | null = null;

const FIRESTORE_DB_PATH = `projects/${FIRESTORE_PROJECT_ID}/databases/(default)`;
const FIRESTORE_LISTEN_URL = 'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel';

function parseWebChannelFsDoc(raw: string): { found: boolean; doc: FsDoc | null } {
  let idx = 0;
  let doc: FsDoc | null = null;
  let sawTerminal = false;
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
        const dc = payload.documentChange as { document?: FsDoc } | undefined;
        if (dc?.document) doc = dc.document;
        const tc = payload.targetChange as { targetChangeType?: string } | undefined;
        if (tc?.targetChangeType === 'CURRENT' || tc?.targetChangeType === 'NO_CHANGE') {
          sawTerminal = true;
        }
      }
    } catch {
      // Ignore partial frame
    }
  }
  return { found: sawTerminal || doc !== null, doc };
}

async function fetchFsDocWebChannel(docPath: string): Promise<FsDoc | null> {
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
  if (!openRes.ok) throw new Error(`WebChannel open HTTP ${openRes.status}`);
  const gsessionid = openRes.headers.get('x-http-session-id') || '';
  const openText = await openRes.text();
  const cid = openText.match(/\["c","([^"]+)"/)?.[1] || '';
  if (!cid) throw new Error('WebChannel missing session id');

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
    const streamRes = await fetch(`${FIRESTORE_LISTEN_URL}?${qsStream.toString()}`, { signal: ac.signal });
    if (!streamRes.ok || !streamRes.body) throw new Error(`WebChannel stream HTTP ${streamRes.status}`);
    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      collected += decoder.decode(value, { stream: true });
      if (collected.includes('"CURRENT"') || collected.includes('"NO_CHANGE"') || collected.includes('"documentDelete"')) {
        const parsed = parseWebChannelFsDoc(collected);
        if (parsed.found) {
          reader.cancel().catch(() => {});
          return parsed.doc;
        }
      }
    }
    reader.cancel().catch(() => {});
  } catch {
    // Parse complete frames collected so far
  } finally {
    clearTimeout(timer);
  }
  return parseWebChannelFsDoc(collected).doc;
}

function appendServerManifestRows(entries: SitemapRow[], manifestDoc: FsDoc, origin: string): number {
  const rawGames = getFsStr(manifestDoc.fields, 'entries');
  const rawCollections = getFsStr(manifestDoc.fields, 'collections');
  const manifestDate = toIsoDateSeo(getFsStr(manifestDoc.fields, 'updatedAt') || manifestDoc.updateTime);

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
      const gamePath = safeSlug ? `/game/${rawId}-${safeSlug}` : `/game/${rawId}`;
      const lastmod = toIsoDateSeo(rawDate) || manifestDate;
      entries.push({
        loc: `${origin}${gamePath}`,
        ...(lastmod ? { lastmod } : {}),
        changefreq: 'weekly',
        priority: '0.8',
      });
    }
  }
  return seenGame.size;
}

async function buildLiveSitemapRows(origin: string): Promise<SitemapRow[]> {
  const entries: SitemapRow[] = [...coreSitemapRows(origin)];

  // 1) Primary: Firestore WebChannel 1-doc manifest (matches Firebase Web SDK; immune to REST 429)
  try {
    const wcDoc = await fetchFsDocWebChannel(`gameDetails/${SITEMAP_INDEX_DOC_ID}`);
    if (wcDoc && appendServerManifestRows(entries, wcDoc, origin) > 0) {
      return entries;
    }
  } catch {
    // Fall through to REST fallback
  }

  // 2) Secondary: REST manifest
  const manifestRes = await fetch(`${FIRESTORE_BASE}/gameDetails/${SITEMAP_INDEX_DOC_ID}`);
  if (manifestRes.ok) {
    const manifestDoc = (await manifestRes.json()) as FsDoc;
    if (appendServerManifestRows(entries, manifestDoc, origin) > 0) return entries;
  } else if (manifestRes.status !== 404) {
    throw new Error(`Firestore manifest HTTP ${manifestRes.status}`);
  }

  // 2) Automatic full catalogue fallback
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
      documents?: FsDoc[];
      nextPageToken?: string;
    };

    for (const d of data.documents ?? []) {
      const docId = (d.name?.split('/').pop() || '').trim();
      const numId = getFsNum(d.fields, 'id');
      const finalId = Number.isFinite(numId) && numId > 0 ? String(Math.floor(numId)) : docId;
      if (!/^\d+$/.test(finalId) || seenIds.has(finalId)) continue;
      const title = getFsStr(d.fields, 'title');
      if (!title) continue;
      seenIds.add(finalId);
      const lastmod = toIsoDateSeo(getFsStr(d.fields, 'updatedAt') || d.updateTime);
      entries.push({
        loc: `${origin}${buildSeoGamePath(finalId, title)}`,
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

app.get('/sitemap.xml', async (req, res) => {
  const origin = getReqOrigin(req);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (cachedSitemap && cachedSitemap.origin === origin && cachedSitemap.expiresAt > Date.now()) {
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=21600');
    res.setHeader('X-Sitemap-Source', 'memory-cache');
    return res.status(200).send(cachedSitemap.xml);
  }

  try {
    const rows = await buildLiveSitemapRows(origin);
    const xml = renderSitemapXml(rows);
    cachedSitemap = { origin, xml, expiresAt: Date.now() + 60 * 60 * 1000 };
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=21600');
    res.setHeader('X-Sitemap-Source', 'firestore');
    return res.status(200).send(xml);
  } catch {
    if (cachedSitemap && cachedSitemap.origin === origin) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
      res.setHeader('X-Sitemap-Source', 'stale-cache');
      return res.status(200).send(cachedSitemap.xml);
    }
    const fallbackXml = renderSitemapXml(coreSitemapRows(origin));
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
    res.setHeader('X-Sitemap-Source', 'core-fallback');
    return res.status(200).send(fallbackXml);
  }
});

app.get('/robots.txt', (req, res) => {
  const origin = getReqOrigin(req);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(
    ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /saved', '', `Sitemap: ${origin}/sitemap.xml`, ''].join(
      '\n'
    )
  );
});

function replaceMetaNode(html: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(html)) return html.replace(pattern, replacement);
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

function injectServerSeoHtml(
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
  const safeTitle = escapeHtmlAttrSeo(meta.title);
  const safeDesc = escapeHtmlAttrSeo(meta.description);
  const safeCanonical = escapeHtmlAttrSeo(meta.canonical);
  const safeImage = escapeHtmlAttrSeo(meta.image || DEFAULT_OG_IMAGE);
  const safeRobots = escapeHtmlAttrSeo(meta.robots || 'index, follow');

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = replaceMetaNode(out, /<meta\s+name="description"[\s\S]*?\/>/i, `<meta name="description" content="${safeDesc}" />`);
  out = replaceMetaNode(out, /<meta\s+name="robots"[\s\S]*?\/>/i, `<meta name="robots" content="${safeRobots}" />`);
  out = replaceMetaNode(out, /<link\s+rel="canonical"[\s\S]*?\/>/i, `<link rel="canonical" href="${safeCanonical}" />`);
  out = replaceMetaNode(out, /<meta\s+property="og:url"[\s\S]*?\/>/i, `<meta property="og:url" content="${safeCanonical}" />`);
  out = replaceMetaNode(out, /<meta\s+property="og:title"[\s\S]*?\/>/i, `<meta property="og:title" content="${safeTitle}" />`);
  out = replaceMetaNode(out, /<meta\s+property="og:description"[\s\S]*?\/>/i, `<meta property="og:description" content="${safeDesc}" />`);
  out = replaceMetaNode(out, /<meta\s+property="og:image"[\s\S]*?\/>/i, `<meta property="og:image" content="${safeImage}" />`);
  out = replaceMetaNode(out, /<meta\s+name="twitter:title"[\s\S]*?\/>/i, `<meta name="twitter:title" content="${safeTitle}" />`);
  out = replaceMetaNode(out, /<meta\s+name="twitter:description"[\s\S]*?\/>/i, `<meta name="twitter:description" content="${safeDesc}" />`);
  out = replaceMetaNode(out, /<meta\s+name="twitter:image"[\s\S]*?\/>/i, `<meta name="twitter:image" content="${safeImage}" />`);
  if (meta.jsonLd) {
    const ld = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    out = out.replace('</head>', `    <script id="gv-dynamic-jsonld" type="application/ld+json">${ld}</script>\n  </head>`);
  }
  return out;
}

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf8') : '';

    app.use(express.static(distPath));
    app.get('*', async (req, res) => {
      if (!cachedIndexHtml) {
        return res.sendFile(indexHtmlPath);
      }
      const origin = getReqOrigin(req);
      const cleanPath = req.path.replace(/\/+$/, '') || '/';
      const gameMatch = cleanPath.match(/^\/game\/(\d+)(?:-[^/]*)?$/i);
      if (gameMatch) {
        try {
          let doc = await fetchFsDocWebChannel(`games/${encodeURIComponent(gameMatch[1])}`).catch(() => null);
          if (!doc) {
            const gRes = await fetch(
              `${FIRESTORE_BASE}/games/${encodeURIComponent(gameMatch[1])}?mask.fieldPaths=title&mask.fieldPaths=size&mask.fieldPaths=build&mask.fieldPaths=imageUrl&mask.fieldPaths=genre&mask.fieldPaths=developer&mask.fieldPaths=releaseYear&mask.fieldPaths=description`
            );
            if (gRes.ok) {
              doc = (await gRes.json()) as FsDoc;
            }
          }
          if (doc) {
            const title = getFsStr(doc.fields, 'title');
            if (title) {
              const size = getFsStr(doc.fields, 'size');
              const build = getFsStr(doc.fields, 'build');
              const desc =
                getFsStr(doc.fields, 'description').replace(/\s+/g, ' ').trim().slice(0, 158) ||
                `Download ${title}${size ? ` (${size})` : ''}${build ? ` Build ${build}` : ''} for PC on Game AOV — direct mirrors, requirements, and community ratings.`;
              const rawImage = getFsStr(doc.fields, 'imageUrl');
              const image = /^https?:\/\//i.test(rawImage) ? rawImage : DEFAULT_OG_IMAGE;
              const canonical = `${origin}${buildSeoGamePath(gameMatch[1], title)}`;
              const ld: Record<string, unknown> = {
                '@context': 'https://schema.org',
                '@type': 'VideoGame',
                name: title,
                url: canonical,
                image,
                description: desc,
                operatingSystem: 'Windows',
                applicationCategory: 'Game',
                publisher: { '@type': 'Organization', name: 'Game AOV' },
              };
              const genre = getFsStr(doc.fields, 'genre');
              const developer = getFsStr(doc.fields, 'developer');
              const releaseYear = getFsStr(doc.fields, 'releaseYear');
              if (genre) ld.genre = genre;
              if (developer) ld.author = { '@type': 'Organization', name: developer };
              if (/^\d{4}$/.test(releaseYear)) ld.datePublished = releaseYear;
              return res
                .type('html')
                .send(injectServerSeoHtml(cachedIndexHtml, { title: `${title} — Game AOV`, description: desc, canonical, image, jsonLd: ld }));
            }
          }
        } catch {
          // Fall through to clean canonical HTML
        }
      }
      const isSaved = cleanPath === '/saved';
      return res.type('html').send(
        injectServerSeoHtml(cachedIndexHtml, {
          title: cleanPath === '/top' ? 'Top Picks — Game AOV' : cleanPath === '/collections' ? 'Collections — Game AOV' : cleanPath === '/request' ? 'Request a Game — Game AOV' : isSaved ? 'Saved Games — Game AOV' : 'Game AOV',
          description: DEFAULT_DESCRIPTION,
          canonical: `${origin}${cleanPath}`,
          robots: isSaved ? 'noindex, follow' : 'index, follow',
        })
      );
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Game AOV server running on http://localhost:${PORT}`);
  });
  // Allow multi-GB Internet Archive streaming uploads without hitting Node's 5m default request timeout
  server.requestTimeout = 0;
  server.headersTimeout = 60000;
}

startServer();
