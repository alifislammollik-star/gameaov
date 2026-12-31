import { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  Loader2,
  Lock,
  LogIn,
  Send,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Game } from '../types/game';
import {
  compressProofImage,
  formatPrice,
  submitPaymentRequest,
  type PaymentMethod,
  type PaymentRequest,
} from '../lib/payments';

interface PremiumCheckoutPanelProps {
  game: Game;
  user: User | null;
  userDisplayName: string;
  userAvatar: string;
  paymentMethods: PaymentMethod[];
  existingRequests: PaymentRequest[];
  onRequireAuth: () => void;
  onSubmitted: (req: PaymentRequest) => void;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

export function PremiumCheckoutPanel({
  game,
  user,
  userDisplayName,
  userAvatar,
  paymentMethods,
  existingRequests,
  onRequireAuth,
  onSubmitted,
  onToast,
}: PremiumCheckoutPanelProps) {
  const enabledMethods = paymentMethods.filter((m) => m.enabled);
  const [selectedMethodId, setSelectedMethodId] = useState(enabledMethods[0]?.id ?? '');
  const [senderAccount, setSenderAccount] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [note, setNote] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedMethod =
    enabledMethods.find((m) => m.id === selectedMethodId) ?? enabledMethods[0] ?? null;

  const latestRequest = existingRequests[0] ?? null;
  const hasPending = latestRequest?.status === 'pending';

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  };

  const handlePickScreenshot = async (file: File) => {
    setCompressing(true);
    setErrorMsg(null);
    try {
      const compressed = await compressProofImage(file);
      setScreenshotUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process screenshot.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!transactionId.trim()) {
      setErrorMsg('Please enter your Transaction ID / Reference number.');
      return;
    }
    if (!screenshotUrl.trim()) {
      setErrorMsg('Please upload your payment screenshot or paste an image link.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await submitPaymentRequest({
        gameId: game.id,
        gameTitle: game.title,
        gameImageUrl: game.imageUrl || '',
        price: game.price ?? 0,
        currency: game.currency || '৳',
        uid: user.uid,
        userEmail: user.email || '',
        userName: userDisplayName || user.displayName || user.email || 'Player',
        userAvatar: userAvatar || user.photoURL || '',
        methodId: selectedMethod?.id ?? '',
        methodName: selectedMethod?.name ?? 'Manual Payment',
        methodAccount: selectedMethod?.accountNumber ?? '',
        senderAccount: senderAccount.trim(),
        transactionId: transactionId.trim(),
        screenshotUrl: screenshotUrl.trim(),
        note: note.trim(),
      });
      setSenderAccount('');
      setTransactionId('');
      setScreenshotUrl('');
      setNote('');
      onSubmitted(created);
      onToast?.('Payment proof submitted! Admin will review and unlock your download.', 'ok');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not submit payment proof. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-yellow-400/50 bg-gradient-to-br from-yellow-500/[0.1] via-[#121218] to-orange-500/[0.06] p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950 shadow-lg">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-base font-extrabold text-white">
              Premium Game — Unlock to Download
            </h3>
            <p className="text-xs text-zinc-300">
              {game.paymentNote || 'Pay using any method below, submit your TxID & screenshot, and get instant unlock notification once approved.'}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-yellow-400 px-3.5 py-1.5 font-display text-lg font-black text-zinc-950 tabular-nums shadow">
          {formatPrice(game.price, game.currency)}
        </div>
      </div>

      {/* Status notice if user already submitted */}
      {latestRequest?.status === 'pending' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-yellow-400/50 bg-yellow-400/15 p-3 text-xs text-yellow-100">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-yellow-300" />
          <div className="space-y-0.5">
            <p className="font-bold text-yellow-200">Payment Under Review</p>
            <p className="text-yellow-100/90">
              Your proof (TxID: <span className="font-mono font-bold">{latestRequest.transactionId}</span> via {latestRequest.methodName}) has been sent to Admin. Once approved, you&rsquo;ll receive a notification and your download will unlock right here!
            </p>
          </div>
        </div>
      )}

      {latestRequest?.status === 'rejected' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/15 p-3 text-xs text-red-100">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          <div className="space-y-0.5">
            <p className="font-bold text-red-200">Previous Payment Rejected</p>
            <p className="text-red-100/90">
              {latestRequest.adminNote || 'Could not verify transaction. Please check your TxID/screenshot and resubmit below.'}
            </p>
          </div>
        </div>
      )}

      {/* Enabled Payment Methods */}
      {enabledMethods.length > 0 ? (
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-yellow-300">
            1. Choose Payment Method &amp; Send {formatPrice(game.price, game.currency)}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {enabledMethods.map((m) => {
              const active = selectedMethod?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMethodId(m.id)}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
                    active
                      ? 'border-yellow-400 bg-yellow-400/15 ring-1 ring-yellow-400/60'
                      : 'border-white/10 bg-black/40 hover:border-white/25'
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
                    {m.iconUrl ? (
                      <img src={m.iconUrl} alt={m.name} className="h-full w-full object-contain" />
                    ) : (
                      <Wallet className="h-5 w-5 text-zinc-700" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-extrabold text-white">{m.name}</span>
                      {m.accountType && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-zinc-300">
                          {m.accountType}
                        </span>
                      )}
                    </div>
                    <span className="block truncate font-mono text-[11px] text-yellow-300">
                      {m.accountNumber}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedMethod && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-400">
                  Send <span className="font-bold text-yellow-300">{formatPrice(game.price, game.currency)}</span> to {selectedMethod.name}:
                </p>
                <p className="break-all font-mono text-sm font-extrabold text-white">
                  {selectedMethod.accountNumber}
                </p>
                {selectedMethod.instructions && (
                  <p className="mt-0.5 text-[11px] text-zinc-300">{selectedMethod.instructions}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleCopy(selectedMethod.accountNumber, selectedMethod.id)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-yellow-400 px-3 text-xs font-extrabold text-zinc-950 hover:bg-yellow-300"
              >
                {copiedKey === selectedMethod.id ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-zinc-300">
          Payment methods have not been configured yet by Admin. Please check back soon.
        </div>
      )}

      {/* Submission Form */}
      {!hasPending && (
        <div className="space-y-3 border-t border-white/10 pt-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-yellow-300">
            2. Submit Payment Proof
          </p>

          {!user ? (
            <button
              type="button"
              onClick={onRequireAuth}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-2.5 text-xs font-extrabold text-white hover:bg-orange-400"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In to Submit Payment &amp; Unlock Game</span>
            </button>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  required
                  placeholder="Transaction ID (TxID / Ref)*"
                  className="h-10 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={senderAccount}
                  onChange={(e) => setSenderAccount(e.target.value)}
                  placeholder="Your Sender Number / Account ID"
                  className="h-10 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>

              {/* Screenshot picker + optional URL */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handlePickScreenshot(f);
                  }}
                />
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-yellow-400/50 bg-yellow-400/15 px-3.5 text-xs font-bold text-yellow-200 hover:bg-yellow-400/25 disabled:opacity-50"
                >
                  {compressing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  <span>{compressing ? 'Compressing...' : 'Upload Screenshot'}</span>
                </button>
                <input
                  type="text"
                  value={screenshotUrl.startsWith('data:') ? '' : screenshotUrl}
                  onChange={(e) => setScreenshotUrl(e.target.value)}
                  placeholder={screenshotUrl.startsWith('data:') ? 'Screenshot attached ✓' : 'Or paste screenshot image link (https://...)'}
                  className="h-10 flex-1 rounded-lg border border-white/15 bg-black/50 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>

              {screenshotUrl && (
                <div className="relative inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-1.5 pr-2.5">
                  <img
                    src={screenshotUrl}
                    alt="Screenshot preview"
                    className="h-12 w-12 rounded object-cover"
                  />
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Screenshot ready
                  </span>
                  <button
                    type="button"
                    onClick={() => setScreenshotUrl('')}
                    className="ml-1 rounded p-0.5 text-zinc-400 hover:text-white"
                    aria-label="Remove screenshot"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note (time paid, extra info...)"
                className="h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none"
              />

              {errorMsg && <p className="text-xs font-semibold text-red-400">{errorMsg}</p>}

              <button
                type="submit"
                disabled={submitting || compressing}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 text-xs font-extrabold text-zinc-950 transition-colors hover:bg-yellow-300 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>Submit Payment Proof</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
