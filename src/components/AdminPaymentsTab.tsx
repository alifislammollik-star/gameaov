import { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  approvePaymentRequest,
  deletePaymentRequest,
  formatPrice,
  rejectPaymentRequest,
  type PaymentMethod,
  type PaymentRequest,
} from '../lib/payments';

interface AdminPaymentsTabProps {
  requests: PaymentRequest[];
  methods: PaymentMethod[];
  adminEmail: string;
  imgbbApiKey: string;
  onSaveMethods: (methods: PaymentMethod[]) => Promise<void>;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminPaymentsTab({
  requests,
  methods,
  adminEmail,
  imgbbApiKey,
  onSaveMethods,
  onToast,
}: AdminPaymentsTabProps) {
  const [subTab, setSubTab] = useState<'requests' | 'methods'>('requests');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [previewShot, setPreviewShot] = useState<{ url: string; title: string } | null>(null);
  const [rejectDraftId, setRejectDraftId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Editable payment methods draft
  const [draftMethods, setDraftMethods] = useState<PaymentMethod[]>(methods);
  const [savingMethods, setSavingMethods] = useState(false);
  const [uploadingMethodIdx, setUploadingMethodIdx] = useState<number | null>(null);
  const [methodsMsg, setMethodsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadIdxRef = useRef<number | null>(null);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const filteredRequests =
    statusFilter === 'all' ? requests : requests.filter((r) => r.status === statusFilter);

  const handleCopy = (value: string, key: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(key);
    window.setTimeout(() => setCopiedId((c) => (c === key ? null : c)), 1500);
  };

  const handleApprove = async (req: PaymentRequest) => {
    setBusyReqId(req.id);
    try {
      await approvePaymentRequest(req, adminEmail);
      onToast?.(`Approved! "${req.gameTitle}" unlocked for ${req.userName}.`, 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to approve payment.', 'err');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleReject = async (req: PaymentRequest) => {
    setBusyReqId(req.id);
    try {
      await rejectPaymentRequest(req, rejectReason);
      setRejectDraftId(null);
      setRejectReason('');
      onToast?.(`Marked payment from ${req.userName} as rejected.`, 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to reject payment.', 'err');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleDeleteReq = async (req: PaymentRequest) => {
    setBusyReqId(req.id);
    try {
      await deletePaymentRequest(req.id);
      onToast?.('Payment request deleted.', 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Failed to delete request.', 'err');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleAddMethod = () => {
    setDraftMethods((prev) => [
      ...prev,
      {
        id: `pm_${Date.now()}`,
        name: '',
        iconUrl: '',
        accountNumber: '',
        accountType: 'Personal',
        instructions: 'Send money and submit your Transaction ID & screenshot.',
        enabled: true,
      },
    ]);
  };

  const handleUpdateMethod = (idx: number, patch: Partial<PaymentMethod>) => {
    setDraftMethods((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const handleRemoveMethod = (idx: number) => {
    setDraftMethods((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadMethodIcon = async (idx: number, file: File) => {
    if (!imgbbApiKey.trim()) {
      setMethodsMsg({
        type: 'err',
        text: 'Save an ImgBB API key in API Vault to upload icons directly, or paste an image URL.',
      });
      return;
    }
    setUploadingMethodIdx(idx);
    setMethodsMsg(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload-imgbb', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-imgbb-api-key': imgbbApiKey.trim(),
        },
        body: JSON.stringify({ image: base64, name: `pm-icon-${Date.now()}` }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Icon upload failed.');
      }
      handleUpdateMethod(idx, { iconUrl: data.url });
      setMethodsMsg({ type: 'ok', text: 'Icon uploaded! Click Save Payment Methods to apply.' });
    } catch (err) {
      setMethodsMsg({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploadingMethodIdx(null);
    }
  };

  const handleSaveAllMethods = async () => {
    setSavingMethods(true);
    setMethodsMsg(null);
    try {
      const clean = draftMethods.filter((m) => m.name.trim() || m.accountNumber.trim());
      await onSaveMethods(clean);
      setDraftMethods(clean);
      setMethodsMsg({ type: 'ok', text: `${clean.length} payment method(s) saved live!` });
    } catch (err) {
      setMethodsMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save payment methods.',
      });
    } finally {
      setSavingMethods(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const idx = pendingUploadIdxRef.current;
          e.target.value = '';
          if (f && idx !== null) {
            void handleUploadMethodIcon(idx, f);
          }
        }}
      />

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
              subTab === 'requests'
                ? 'bg-yellow-400 text-zinc-950'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[0.06] dark:text-zinc-300'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Payment Requests</span>
            {pendingCount > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] leading-none text-white tabular-nums">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('methods')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
              subTab === 'methods'
                ? 'bg-yellow-400 text-zinc-950'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[0.06] dark:text-zinc-300'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>Payment Methods ({draftMethods.length})</span>
          </button>
        </div>
      </div>

      {subTab === 'requests' ? (
        <div className="space-y-3">
          {/* Status filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => {
              const count =
                st === 'all' ? requests.length : requests.filter((r) => r.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-orange-500 text-white'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400'
                  }`}
                >
                  {st} ({count})
                </button>
              );
            })}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 py-12 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              No {statusFilter === 'all' ? '' : statusFilter} payment submissions yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => {
                const isBusy = busyReqId === req.id;
                return (
                  <div
                    key={req.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      req.status === 'pending'
                        ? 'border-yellow-400/50 bg-yellow-500/[0.05]'
                        : req.status === 'approved'
                        ? 'border-emerald-500/35 bg-emerald-500/[0.04]'
                        : 'border-red-500/30 bg-red-500/[0.04]'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      {/* Screenshot thumbnail */}
                      <div className="shrink-0">
                        {req.screenshotUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewShot({ url: req.screenshotUrl, title: `${req.gameTitle} — ${req.transactionId}` })
                            }
                            className="group relative block h-24 w-24 overflow-hidden rounded-lg border border-white/15 bg-black"
                            title="View full screenshot"
                          >
                            <img
                              src={req.screenshotUrl}
                              alt="Payment proof"
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[9px] font-bold text-white">
                              Zoom
                            </span>
                          </button>
                        ) : (
                          <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-zinc-300 text-[10px] text-zinc-400 dark:border-white/15">
                            No Image
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                                {req.gameTitle}
                              </span>
                              <span className="rounded bg-yellow-400 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-950 tabular-nums">
                                {formatPrice(req.price, req.currency)}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  req.status === 'pending'
                                    ? 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-300'
                                    : req.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                                    : 'bg-red-500/20 text-red-600 dark:text-red-300'
                                }`}
                              >
                                {req.status}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span className="font-semibold text-zinc-700 dark:text-zinc-200">{req.userName}</span>
                              <span>·</span>
                              <span>{req.userEmail}</span>
                              <span>·</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(req.uid, `uid-${req.id}`)}
                                className="inline-flex items-center gap-1 font-mono text-[10px] text-orange-500 hover:underline"
                                title="Copy user account ID"
                              >
                                UID: {req.uid.slice(0, 10)}...
                                {copiedId === `uid-${req.id}` ? (
                                  <Check className="h-2.5 w-2.5 text-emerald-500" />
                                ) : (
                                  <Copy className="h-2.5 w-2.5" />
                                )}
                              </button>
                            </div>
                          </div>
                          <span className="text-[10px] text-zinc-400 tabular-nums">
                            {req.createdAt ? new Date(req.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>

                        {/* Payment ID & TxID copy chips */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-md border border-zinc-200 bg-white px-2 py-1 font-semibold text-zinc-800 dark:border-white/10 dark:bg-black/40 dark:text-zinc-200">
                            {req.methodName || 'Method'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(req.transactionId, `tx-${req.id}`)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-yellow-400/50 bg-yellow-400/15 px-2.5 py-1 font-mono font-bold text-yellow-700 transition-colors hover:bg-yellow-400/25 dark:text-yellow-300"
                            title="Copy Transaction ID"
                          >
                            <span>TxID: {req.transactionId}</span>
                            {copiedId === `tx-${req.id}` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {req.senderAccount && (
                            <button
                              type="button"
                              onClick={() => handleCopy(req.senderAccount, `snd-${req.id}`)}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-[11px] text-zinc-700 dark:border-white/10 dark:bg-black/40 dark:text-zinc-300"
                              title="Copy sender number / account"
                            >
                              From: {req.senderAccount}
                              {copiedId === `snd-${req.id}` ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </div>

                        {req.note && (
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-300">Note: {req.note}</p>
                        )}

                        {/* Admin Actions */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {req.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApprove(req)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-extrabold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
                            >
                              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                              <span>Allow Download</span>
                            </button>
                          )}

                          {req.status === 'pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectDraftId(rejectDraftId === req.id ? null : req.id);
                                setRejectReason('');
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 text-xs font-bold text-red-600 hover:bg-red-500 hover:text-white dark:text-red-400"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteReq(req)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 hover:border-red-500/40 hover:text-red-500 dark:border-white/10"
                            title="Delete submission"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {rejectDraftId === req.id && (
                          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Optional reason (e.g. Wrong TxID or amount)"
                              className="h-8 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReject(req)}
                              className="h-8 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-500"
                            >
                              Confirm Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Payment Methods Editor */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Add your payment accounts (bKash, Nagad, Rocket, Binance, PayPal, etc.) with custom logo icons &amp; instructions.
            </p>
            <button
              type="button"
              onClick={handleAddMethod}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-500 px-3 text-xs font-bold text-white hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Payment Method</span>
            </button>
          </div>

          {draftMethods.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 py-10 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              No payment methods added yet. Click &ldquo;Add Payment Method&rdquo; above.
            </div>
          ) : (
            <div className="space-y-3">
              {draftMethods.map((m, idx) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="flex items-start gap-3">
                    {/* Icon preview */}
                    <div className="flex shrink-0 flex-col items-center gap-1.5">
                      <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-zinc-300 bg-white dark:border-white/15 dark:bg-zinc-900">
                        {m.iconUrl ? (
                          <img src={m.iconUrl} alt={m.name} className="h-full w-full object-contain p-1" />
                        ) : (
                          <Wallet className="h-5 w-5 text-zinc-400" />
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={uploadingMethodIdx === idx}
                        onClick={() => {
                          pendingUploadIdxRef.current = idx;
                          fileInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 hover:bg-orange-500 hover:text-white dark:bg-white/10 dark:text-zinc-300"
                      >
                        {uploadingMethodIdx === idx ? (
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        ) : (
                          <ImagePlus className="h-2.5 w-2.5" />
                        )}
                        <span>Logo</span>
                      </button>
                    </div>

                    <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={m.name}
                        onChange={(e) => handleUpdateMethod(idx, { name: e.target.value })}
                        placeholder="Site / Method Name (e.g. bKash, Nagad, Binance)"
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <input
                        type="text"
                        value={m.accountNumber}
                        onChange={(e) => handleUpdateMethod(idx, { accountNumber: e.target.value })}
                        placeholder="Number / Wallet / ID"
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-mono text-zinc-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <input
                        type="text"
                        value={m.accountType}
                        onChange={(e) => handleUpdateMethod(idx, { accountType: e.target.value })}
                        placeholder="Account Type (Personal / Merchant / TRC20)"
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <input
                        type="url"
                        value={m.iconUrl}
                        onChange={(e) => handleUpdateMethod(idx, { iconUrl: e.target.value })}
                        placeholder="Logo / Icon Image URL (https://...)"
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                      <input
                        type="text"
                        value={m.instructions}
                        onChange={(e) => handleUpdateMethod(idx, { instructions: e.target.value })}
                        placeholder="Instructions for buyer (e.g. Send Money & submit TxID)"
                        className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 sm:col-span-2 dark:border-white/15 dark:bg-black/40 dark:text-white"
                      />
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <label className="flex cursor-pointer items-center gap-1 text-[10px] font-bold text-zinc-500">
                        <input
                          type="checkbox"
                          checked={m.enabled}
                          onChange={(e) => handleUpdateMethod(idx, { enabled: e.target.checked })}
                          className="accent-emerald-500"
                        />
                        <span>On</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRemoveMethod(idx)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/15 hover:text-red-500"
                        title="Remove payment method"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {methodsMsg && (
            <p className={`text-xs font-semibold ${methodsMsg.type === 'ok' ? 'text-emerald-500' : 'text-red-500'}`}>
              {methodsMsg.text}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingMethods}
              onClick={handleSaveAllMethods}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {savingMethods ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              <span>Save Payment Methods</span>
            </button>
          </div>
        </div>
      )}

      {/* Full-size Screenshot Preview Lightbox */}
      {previewShot && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setPreviewShot(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl border border-white/20 bg-zinc-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <span className="truncate text-xs font-bold text-white">{previewShot.title}</span>
              <div className="flex items-center gap-2">
                {/^https?:\/\//i.test(previewShot.url) && (
                  <a
                    href={previewShot.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-400 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Open</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewShot(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-red-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={previewShot.url}
              alt="Payment screenshot"
              className="max-h-[78vh] w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
