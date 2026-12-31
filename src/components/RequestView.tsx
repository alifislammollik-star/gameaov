import { FormEvent, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { GameRequest } from '../types/game';
import { sanitizeProfanity } from '../utils/profanity';

interface RequestViewProps {
  requests: GameRequest[];
  onAddRequest: (req: Omit<GameRequest, 'id' | 'createdAt'>) => void;
  onDeleteRequest: (id: string) => void;
  onClearRequests: () => void;
}

export function RequestView({
  requests,
  onAddRequest,
  onDeleteRequest,
  onClearRequests,
}: RequestViewProps) {
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('PC (Windows)');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleFlash, setTitleFlash] = useState(false);
  const [noteFlash, setNoteFlash] = useState(false);

  const flashRemoved = (
    setter: (v: boolean) => void,
    count: number,
    removedEmoji = false,
    removedProfanity = true
  ) => {
    setter(true);
    if (removedEmoji && removedProfanity) {
      setError('Restricted language and obscene emojis removed automatically.');
    } else if (removedEmoji) {
      setError('Obscene or inappropriate emoji removed automatically.');
    } else {
      setError(
        count > 1
          ? `${count} restricted words removed automatically.`
          : 'Restricted word removed automatically.'
      );
    }
    window.setTimeout(() => setter(false), 900);
    window.setTimeout(() => setError(null), 2600);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const titleRes = sanitizeProfanity(title);
    const noteRes = sanitizeProfanity(note);
    const cleaned = titleRes.text.trim();
    const cleanedNote = noteRes.text.trim();
    if (titleRes.removedCount > 0) {
      setTitle(titleRes.text);
      flashRemoved(setTitleFlash, titleRes.removedCount, titleRes.removedEmoji, titleRes.removedProfanity);
    }
    if (noteRes.removedCount > 0) {
      setNote(noteRes.text);
      flashRemoved(setNoteFlash, noteRes.removedCount, noteRes.removedEmoji, noteRes.removedProfanity);
    }
    if (!cleaned) return;
    setError(null);
    onAddRequest({ title: cleaned, platform, note: cleanedNote });
    setTitle('');
    setNote('');
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 2600);
  };

  return (
    <section className="mx-auto max-w-3xl px-3.5 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 sm:mb-8">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
          Request a Game
        </h2>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Keep a local wishlist of games or updates you want to track. Entries are saved in your browser.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-white/[0.08] dark:bg-[#101015]"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="req-title"
              className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Game Title
            </label>
            <input
              id="req-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                const res = sanitizeProfanity(e.target.value);
                setTitle(res.text);
                if (res.removedCount > 0) flashRemoved(setTitleFlash, res.removedCount, res.removedEmoji, res.removedProfanity);
              }}
              placeholder="e.g. Red Dead Redemption 2 Ultimate Edition"
              className={`w-full rounded-lg border px-3.5 py-2.5 text-sm placeholder:text-zinc-400 transition-all duration-200 focus:outline-none focus:ring-2 dark:placeholder:text-zinc-500 ${
                titleFlash
                  ? 'border-red-500 bg-red-500/10 text-red-600 ring-red-500/35 dark:text-red-300'
                  : 'border-zinc-300 bg-zinc-50 text-zinc-900 focus:border-orange-500 focus:ring-orange-500/20 dark:border-white/10 dark:bg-zinc-900 dark:text-white'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="req-platform"
              className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Edition / Type
            </label>
            <select
              id="req-platform"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-white/10 dark:bg-zinc-900 dark:text-white"
            >
              <option value="PC (Windows)">PC (Windows)</option>
              <option value="Game Update / Patch">Game Update / Patch</option>
              <option value="Mirror Fix">Mirror Fix</option>
              <option value="VR Title">VR Title</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="req-note"
              className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Note (optional)
            </label>
            <input
              id="req-note"
              type="text"
              value={note}
              onChange={(e) => {
                const res = sanitizeProfanity(e.target.value);
                setNote(res.text);
                if (res.removedCount > 0) flashRemoved(setNoteFlash, res.removedCount, res.removedEmoji, res.removedProfanity);
              }}
              placeholder="Preferred mirror, DLC, or version"
              className={`w-full rounded-lg border px-3.5 py-2.5 text-sm placeholder:text-zinc-400 transition-all duration-200 focus:outline-none focus:ring-2 dark:placeholder:text-zinc-500 ${
                noteFlash
                  ? 'border-red-500 bg-red-500/10 text-red-600 ring-red-500/35 dark:text-red-300'
                  : 'border-zinc-300 bg-zinc-50 text-zinc-900 focus:border-orange-500 focus:ring-orange-500/20 dark:border-white/10 dark:bg-zinc-900 dark:text-white'
              }`}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-400 active:scale-[0.99] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add to Request List</span>
          </button>

          {error && (
            <span className="text-xs font-medium text-red-500">{error}</span>
          )}

          {submitted && !error && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Saved to your local queue
            </span>
          )}
        </div>
      </form>

      {/* Request Queue */}
      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
            Your Requests ({requests.length})
          </h3>
          {requests.length > 0 && (
            <button
              type="button"
              onClick={onClearRequests}
              className="text-xs font-medium text-zinc-500 transition-colors hover:text-orange-600 dark:text-zinc-400 dark:hover:text-orange-400"
            >
              Clear all
            </button>
          )}
        </div>

        {requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 px-6 py-10 text-center text-sm text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            No game requests yet. Use the form above to save titles you want to revisit.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-[#141417]">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex items-start justify-between gap-4 p-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-zinc-900 dark:text-white">
                    {req.title}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {req.platform}
                    {req.note ? ` · ${req.note}` : ''}
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{req.createdAt}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteRequest(req.id)}
                  aria-label={`Remove ${req.title}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
