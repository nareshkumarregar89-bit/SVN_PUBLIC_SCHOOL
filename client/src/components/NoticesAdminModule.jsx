import { useState } from 'react';
import { CheckCircle2, Lock, Megaphone, Send, Unlock } from 'lucide-react';
import { api } from '../api';
import { WhatsAppPhonePreview } from './WhatsAppPhonePreview';

export default function NoticesAdminModule({ notices, onDataChanged }) {
  const [unlocked, setUnlocked] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');

  const [title, setTitle] = useState('Holiday Notice');
  const [body, setBody] = useState('Kal school band rahega. Monday se classes normal time par chalengi.');
  const [audience, setAudience] = useState('All Parents');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [latestWaLog, setLatestWaLog] = useState(null);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      await api.verifyAdmin(passcode);
      setUnlocked(true);
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleBroadcast = async (e) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    setFeedback('');
    try {
      const res = await api.createNotice({
        title,
        body,
        audience,
        channel: 'WhatsApp + Portal',
      });
      setLatestWaLog(res.latestLog);
      setFeedback(`Notice published & broadcast to ${res.broadcastCount} parent(s) on WhatsApp!`);
      setTitle('');
      setBody('');
      onDataChanged?.();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>05 • 1-Click School Notice Broadcaster</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            School Admin Notice Broadcaster
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            One click sends holiday alerts, exam circulars, and PTM notices to every parent on WhatsApp & the website.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUnlocked((v) => !v)}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          {unlocked ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <Unlock className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{unlocked ? 'Lock Admin Mode' : 'Unlock Admin Mode'}</span>
        </button>
      </div>

      {!unlocked ? (
        <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">Office Staff Verification</h2>
          <p className="mt-1 text-sm text-slate-600">Enter the school office passcode (`svn2026`) to broadcast notices.</p>
          <form onSubmit={handleUnlock} className="mt-4 space-y-4">
            <div>
              <label htmlFor="admin-pass" className="mb-1 block text-sm font-semibold text-slate-700">
                Passcode
              </label>
              <input
                id="admin-pass"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="svn2026"
                className="svn-input"
              />
            </div>
            {authError && <p className="text-xs font-semibold text-red-600">{authError}</p>}
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
            >
              Verify & Open Broadcaster
            </button>
          </form>
        </section>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <h2 id="notice-form-heading" className="font-display text-lg font-bold text-slate-900">
              Compose New Notice
            </h2>

            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{feedback}</span>
              </div>
            )}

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
                  <option value="All Parents">All Parents (Classes 1–10)</option>
                  <option value="Class 5">Class 5 Parents Only</option>
                  <option value="Class 8">Class 8 Parents Only</option>
                  <option value="Class 10">Class 10 Parents Only</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={sending}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{sending ? 'Broadcasting...' : 'Send to All Parents on WhatsApp & Portal'}</span>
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
                <span className="text-xs text-slate-500">
                  {new Date(n.created_at).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <h3 className="mt-2 font-bold text-slate-900">{n.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{n.body}</p>
              <p className="mt-3 text-xs font-semibold text-emerald-700">
                ✓ Sent to {n.recipients_count} parent(s) via {n.channel}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
