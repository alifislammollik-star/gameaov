import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { CollectionGroup, Game, GameDetails } from '../types/game';

export const SITEMAP_INDEX_DOC_ID = 'site-sitemap-index';
const HASH_STORAGE_KEY = 'gv_sitemap_sync_hash_v1';

function slugifySitemapSegment(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function toCompactDate(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function computeFastHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${input.length}:${(h >>> 0).toString(36)}`;
}

/**
 * Publishes a compact single-document sitemap manifest to Firestore
 * (`gameDetails/site-sitemap-index`) whenever an Admin updates the catalogue.
 * The Cloudflare Worker and Node server read this 1 document instead of scanning
 * thousands of game documents on every crawl, saving Firestore read quota while
 * staying 100% automatic.
 */
export async function syncSitemapIndexDoc(
  games: Game[],
  collections: CollectionGroup[],
  options?: { force?: boolean; detailsMap?: Record<number, GameDetails> }
): Promise<boolean> {
  if (games.length === 0) return false;

  const gameLines = games
    .filter((g) => Number.isFinite(g.id) && g.title?.trim())
    .sort((a, b) => a.id - b.id)
    .map((g) => {
      const cleanTitle = g.title.replace(/[\r\n|]+/g, ' ').trim().slice(0, 110);
      const slug = slugifySitemapSegment(cleanTitle);
      const lastmod = toCompactDate(options?.detailsMap?.[g.id]?.updatedAt);
      return `${g.id}|${slug}|${lastmod}`;
    });

  const colSlugs = Array.from(
    new Set(
      collections
        .map((c) => slugifySitemapSegment(c.name || c.id))
        .filter((s) => s.length > 0)
    )
  ).sort();

  const entriesText = gameLines.join('\n');
  const collectionsText = colSlugs.join('\n');
  const payloadHash = computeFastHash(`${entriesText}#${collectionsText}`);

  if (!options?.force) {
    try {
      if (localStorage.getItem(HASH_STORAGE_KEY) === payloadHash) {
        return false;
      }
    } catch {
      // Ignore storage access errors
    }
  }

  // Keep comfortably below Firestore's 1 MiB document size limit
  if (entriesText.length + collectionsText.length > 850_000) {
    return false;
  }

  await setDoc(doc(db, 'gameDetails', SITEMAP_INDEX_DOC_ID), {
    entries: entriesText,
    collections: collectionsText,
    gameCount: gameLines.length,
    collectionCount: colSlugs.length,
    hash: payloadHash,
    updatedAt: new Date().toISOString(),
  });

  try {
    localStorage.setItem(HASH_STORAGE_KEY, payloadHash);
  } catch {
    // Ignore storage access errors
  }

  return true;
}
