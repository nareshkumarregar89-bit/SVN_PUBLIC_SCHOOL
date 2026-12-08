import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, ExternalLink, Megaphone, Send, Settings, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';
import { WhatsAppPhonePreview } from './WhatsAppPhonePreview';

export default function NoticesAdminModule({ role = 'guest', permissions = {}, notices = [], onDataChanged, onOpenSettings }) {
  const isAdmin = role === 'admin';
  const canBroadcast = isAdmin || (role === 'teacher' && permissions?.broadcastNotices);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('All Parents');
  const [sendMode, setSendMode] = useState('group_safe'); // 'group_safe' | 'individual_wa'
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [groupShareUrl, setGroupShareUrl] = useState('');
  const [deliveryStats, setDeliveryStats] = useState(null);
  const [dispatchList, setDispatchList] = useState([]);
  const [clickedWaIds, setClickedWaIds] = useState(() => new Set());
  const [error, setError] = useState('');
  const [latestWaLog, setLatestWaLog] = useState(null);

  const [editingNotice, setEditingNotice] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', body: '', audience: 'All Parents' });

  const handleBroadcast = async (e) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    setFeedback('');
    setGroupShareUrl('');
    setError('');
    try {
      const res = await api.createNotice({
        title,
        body,
        audience,
        channel: sendMode === 'group_safe' ? 'Portal + WA Group Share' : 'WhatsApp + Portal',
        sendMode,
      });
      setLatestWaLog(res.latestLog);
      setDeliveryStats(res.deliveryStats || null);
      setDispatchList(res.dispatchList || []);
      setGroupShareUrl(res.groupShareUrl || '');
      setClickedWaIds(new Set());
      if (sendMode === 'group_safe') {
        setFeedback(`Notice Website & Parent Portal par publish ho gaya (${res.broadcastCount} parents notified)! Neeche button se School WhatsApp Group me 1-click me share karein (Zero Ban Risk).`);
      } else if (res.deliveryStats?.realSent > 0 && res.deliveryStats?.failed === 0) {
        setFeedback(`Notice published & REAL WhatsApp sent to ${res.deliveryStats.realSent} parent(s)!`);
      } else if (res.deliveryStats?.mode === 'simulator') {
        setFeedback(`Notice published on Website & Parent Portal (${res.broadcastCount} parent(s) notified inside Portal).`);
      } else {
        setFeedback(
          `Notice published! Real WhatsApp sent: ${res.deliveryStats?.realSent ?? 0}, Failed: ${res.deliveryStats?.failed ?? 0}.`
        );
      }
      setTitle('');
      setBody('');
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const openEdit = (n) => {
    setEditingNotice(n);
    setEditForm({ title: n.title, body: n.body, audience: n.audience });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingNotice) return;
    await api.updateNotice(editingNotice.id, editForm);
    setEditingNotice(null);
    setFeedback('Notice updated.');
    onDataChanged?.();
  };

  const handleDelete = async (n) => {
    if (!window.confirm(`Delete notice "${n.title}"?`)) return;
    await api.deleteNotice(n.id);
    setFeedback('Notice removed.');
    onDataChanged?.();
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
          <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
          <span>05 • School Notices & Broadcasts</span>
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          School Notices & Parent Circulars
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {canBroadcast
            ? 'One click sends holiday alerts, exam circulars, and PTM notices to parents on WhatsApp & the website.'
            : 'Official circulars and notices published by the school administration.'}
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
          {groupShareUrl && (
            <a
              href={groupShareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#1fb857]"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Share in School WhatsApp Group</span>
            </a>
          )}
        </div>
      )}

      {deliveryStats && (deliveryStats.mode === 'simulator' || deliveryStats.failed > 0) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                {deliveryStats.mode === 'simulator' ? (
                  <>
                    <p className="font-bold">
                      Real Phone par WhatsApp kyun nahi gaya? (Simulator Mode Active)
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      Abhi WhatsApp <strong>Simulator Mode</strong> me hai, isliye message sirf website & Parent Portal me save hua hai.
                      Automatic 1-click real WhatsApp bhejne ke liye <strong>UPI & WA Settings</strong> me <strong>Meta Cloud API</strong> ya <strong>WhatsApp Gateway / Webhook</strong> connect karein — ya neeche diye buttons se har parent ko turant WhatsApp bhejein.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-bold">
                      {deliveryStats.failed} WhatsApp delivery failed (Sent: {deliveryStats.realSent})
                    </p>
                    <p className="mt-0.5">
                      {deliveryStats.mode === 'wa_web'
                        ? 'Live WhatsApp Web is disconnected or a parent number is invalid. Open UPI & WA Settings to connect via QR code, or send via the direct buttons below.'
                        : 'Please check your Meta Token / Approved Template name (`school_notice`) or Gateway URL in UPI & WA Settings. You can also send via the direct buttons below.'}
                    </p>
                  </>
                )}
              </div>
            </div>
            {isAdmin && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-950"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Setup Auto-WhatsApp →</span>
              </button>
            )}
          </div>

          {dispatchList.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-white p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                1-Click Direct Real WhatsApp Queue ({dispatchList.length} Parents)
              </p>
              <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2">
                {dispatchList.map((item) => {
                  const isSent =
                    item.providerStatus === 'wa_web_sent' ||
                    item.providerStatus === 'cloud_api_sent' ||
                    item.providerStatus?.startsWith('cloud_api_template_sent') ||
                    item.providerStatus === 'webhook_sent';
                  const clicked = clickedWaIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">{item.recipientName}</p>
                        <p className="text-[11px] text-slate-500">{item.recipientPhone}</p>
                      </div>
                      {isSent ? (
                        <span className="shrink-0 rounded-md bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-800">
                          Auto Sent ✓
                        </span>
                      ) : (
                        <a
                          href={item.waMeUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() =>
                            setClickedWaIds((prev) => new Set(prev).add(item.id))
                          }
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                            clicked
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-[#25D366] text-white hover:bg-[#1fb857]'
                          }`}
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span>{clicked ? 'Opened ✓' : 'Send WA'}</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {canBroadcast && (
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <h2 id="notice-form-heading" className="font-display text-lg font-bold text-slate-900">
              Compose New Notice
            </h2>

            <form aria-labelledby="notice-form-heading" onSubmit={handleBroadcast} className="mt-5 space-y-4">
              <div>
                <label htmlFor="notice-title" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Notice Headline
                </label>
                <input
                  id="notice-title"
                  type="text"
                  required
                  placeholder="e.g. Holiday Notice"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="svn-input"
                />
              </div>

              <div>
                <label htmlFor="notice-body" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Message to Parents
                </label>
                <textarea
                  id="notice-body"
                  required
                  placeholder="Write your circular or holiday message..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="svn-input"
                />
              </div>

              <div>
                <label htmlFor="notice-audience" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Target Audience
                </label>
                <select
                  id="notice-audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="svn-input"
                >
                  <option value="All Parents">All Parents (Nursery–Class 10)</option>
                  {['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].map((cls) => (
                    <option key={cls} value={cls}>
                      {cls} Parents Only
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <legend className="px-1 text-xs font-bold uppercase text-slate-600">
                  WhatsApp Delivery Mode (Anti-Ban Protection)
                </legend>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-emerald-200 bg-white p-2.5 text-xs">
                  <input
                    type="radio"
                    name="noticeSendMode"
                    value="group_safe"
                    checked={sendMode === 'group_safe'}
                    onChange={(e) => setSendMode(e.target.value)}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <div>
                    <span className="font-bold text-slate-900">
                      Portal + Official WhatsApp Group Share (Zero Ban Risk — Recommended)
                    </span>
                    <span className="mt-0.5 block text-slate-500">
                      Website & Parent Portal me save hoga, aur 1 click me apne School Parents Group / Broadcast List me bhej sakte hain.
                    </span>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                  <input
                    type="radio"
                    name="noticeSendMode"
                    value="individual_wa"
                    checked={sendMode === 'individual_wa'}
                    onChange={(e) => setSendMode(e.target.value)}
                    className="mt-0.5 accent-blue-700"
                  />
                  <div>
                    <span className="font-bold text-slate-900">
                      Auto Individual WhatsApp (Safe 4–7s gap)
                    </span>
                    <span className="mt-0.5 block text-slate-500">
                      Saved parents ko har 4–7 second me personalized message bhejega. Unsaved stranger numbers par bulk bhejne se bachein.
                    </span>
                  </div>
                </label>
              </fieldset>

              <button
                type="submit"
                disabled={sending}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {sending
                    ? 'Publishing...'
                    : sendMode === 'group_safe'
                      ? 'Publish on Portal & Get Group Share Link'
                      : 'Publish & Send Individual WhatsApp (Safe Mode)'}
                </span>
              </button>
            </form>
          </section>

          <aside className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Parent Notice Preview
            </p>
            <WhatsAppPhonePreview
              log={latestWaLog}
              emptyHint="Click 'Send to All Parents' to broadcast the notice and preview how every parent receives it."
            />
          </aside>
        </div>
      )}

      {/* Sent Broadcast History */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">Published Notices History</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {notices.map((n) => (
            <article key={n.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                  {n.audience}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">
                    {new Date(n.created_at).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(n)}
                        aria-label={`Edit ${n.title}`}
                        className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(n)}
                        aria-label={`Delete ${n.title}`}
                        className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <h3 className="mt-2 font-bold text-slate-900">{n.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{n.body}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-emerald-700">
                  ✓ Sent to {n.recipients_count} parent(s) via {n.channel}
                </p>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`📢 *${n.title}*\n_(${n.audience})_\n\n${n.body}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span>Share to WA Group</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ModalDialog
        open={Boolean(editingNotice)}
        onClose={() => setEditingNotice(null)}
        titleId="edit-notice-title"
        title="Edit Notice"
      >
        {editingNotice && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Headline</label>
              <input
                type="text"
                required
                value={editForm.title}
                onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Message Body</label>
              <textarea
                required
                value={editForm.body}
                onChange={(e) => setEditForm((p) => ({ ...p, body: e.target.value }))}
                className="svn-input"
              />
            </div>
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800"
            >
              Save Notice Changes
            </button>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
