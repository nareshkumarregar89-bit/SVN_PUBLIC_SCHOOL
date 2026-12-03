import { useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageCircle,
  Send,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';

const CLASS_OPTIONS = [
  'Nursery',
  'KG',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
];

export default function WhatsAppFeedModal({
  open,
  onClose,
  logs = [],
  whatsappMode = 'simulator',
  waWebConnected = false,
  waWebPhone = '',
  role = 'guest',
  permissions = {},
  onMessageSent,
  onOpenSettings,
}) {
  const canSendDirect =
    role === 'admin' ||
    (role === 'teacher' && Boolean(permissions?.broadcastNotices));

  const [composeOpen, setComposeOpen] = useState(false);
  const [targetType, setTargetType] = useState('all'); // 'all' | 'class' | 'phone'
  const [className, setClassName] = useState('Class 5');
  const [phone, setPhone] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [category, setCategory] = useState('notice');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState('');
  const [sendError, setSendError] = useState('');

  const subtitle =
    whatsappMode === 'wa_web'
      ? waWebConnected
        ? `Live WhatsApp Web Connected${waWebPhone ? ` (${waWebPhone})` : ''} — Auto-Sending to Parents`
        : 'WhatsApp Web Selected — Scan QR in UPI & WA Settings to Connect'
      : whatsappMode === 'cloud_api'
        ? 'Connected to Meta WhatsApp Cloud API'
        : whatsappMode === 'webhook'
          ? 'Connected to WhatsApp Gateway / Webhook'
          : 'Simulator Mode (Portal Only) — Connect Live WhatsApp QR in UPI & WA Settings';

  const handleSendDirect = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    setSendFeedback('');
    setSendError('');
    try {
      const res = await api.sendCustomWhatsApp({
        targetType,
        className,
        phone,
        recipientName: recipientName || 'Parent',
        category,
        title,
        message,
      });
      const stats = res.deliveryStats || {};
      if (stats.realSent > 0 && stats.failed === 0) {
        setSendFeedback(`Live WhatsApp sent to ${stats.realSent} recipient(s)!`);
      } else if (stats.mode === 'simulator') {
        setSendFeedback(`Logged in Portal (${stats.total || 1} recipient). Connect QR in UPI & WA Settings for live phone delivery.`);
      } else {
        setSendFeedback(`Processed ${stats.total || 1} — Sent: ${stats.realSent || 0}, Failed: ${stats.failed || 0}.`);
      }
      setTitle('');
      setMessage('');
      setPhone('');
      setRecipientName('');
      onMessageSent?.();
    } catch (err) {
      setSendError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="whatsapp-feed-title"
      title="Live WhatsApp Feed & Quick Broadcast"
      subtitle={subtitle}
    >
      <div className="space-y-4">
        {/* Connection Status Bar & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-bold">
            {whatsappMode === 'wa_web' && waWebConnected ? (
              <>
                <Wifi className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-800">
                  Live WA Connected {waWebPhone ? `(${waWebPhone})` : ''}
                </span>
              </>
            ) : whatsappMode === 'cloud_api' || whatsappMode === 'webhook' ? (
              <>
                <Wifi className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-800">Mode: {whatsappMode === 'cloud_api' ? 'Meta Cloud API' : 'WA Webhook'}</span>
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span className="text-amber-800">
                  {whatsappMode === 'wa_web' ? 'WhatsApp QR Not Scanned Yet' : 'Simulator Mode Active'}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {role === 'admin' && onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onOpenSettings();
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{waWebConnected ? 'WA Settings' : 'Connect Live QR'}</span>
              </button>
            )}
            {canSendDirect && (
              <button
                type="button"
                onClick={() => setComposeOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{composeOpen ? 'Hide Composer' : 'Send Live WhatsApp'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Direct WhatsApp Composer */}
        {canSendDirect && composeOpen && (
          <form onSubmit={handleSendDirect} className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
            <p className="text-xs font-extrabold text-emerald-950">
              Send Live WhatsApp Message (Notices, PTM, Bus Update, Fee Alert, or Any Custom Message)
            </p>

            {sendFeedback && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{sendFeedback}</span>
              </div>
            )}
            {sendError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                {sendError}
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">Send To</label>
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                  className="svn-input text-xs"
                >
                  <option value="all">All Parents</option>
                  <option value="class">Specific Class</option>
                  {role === 'admin' && <option value="phone">Custom WhatsApp Number</option>}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="svn-input text-xs"
                >
                  <option value="notice">Notice / Circular</option>
                  <option value="ptm">PTM / School Event</option>
                  <option value="fee">Fee / Accounts Alert</option>
                  <option value="transport">Bus / Transport Update</option>
                  <option value="general">Other / General Update</option>
                </select>
              </div>
            </div>

            {targetType === 'class' && (
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">Select Class</label>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="svn-input text-xs"
                >
                  {CLASS_OPTIONS.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === 'phone' && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="svn-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">Parent / Recipient Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Sharma"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="svn-input text-xs"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">Message Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Tomorrow School Timing Change"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="svn-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">Message Body *</label>
              <textarea
                rows={3}
                required
                placeholder="Write message in Hindi, Hinglish, or English..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="svn-input text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sending ? 'Sending...' : 'Send Live WhatsApp Now'}</span>
            </button>
          </form>
        )}

        {/* Message Log Feed */}
        <div className="space-y-3">
          {logs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No automated WhatsApp messages logged yet.</p>
          ) : (
            logs.map((log) => {
              const isRealSent =
                log.provider_status === 'wa_web_sent' ||
                log.provider_status === 'cloud_api_sent' ||
                log.provider_status?.startsWith('cloud_api_template_sent') ||
                log.provider_status === 'webhook_sent';
              const isSimulated = log.delivery_mode === 'simulated';
              return (
                <div key={log.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{log.title}</span>
                      <BadgeCheck className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isRealSent
                            ? 'bg-emerald-100 text-emerald-800'
                            : isSimulated
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {isRealSent ? 'Real WA Sent ✓' : isSimulated ? 'Simulated' : log.provider_status}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      {new Date(log.created_at).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p className="mt-1 text-xs font-semibold text-slate-700">
                    To: {log.recipient_name} ({log.recipient_phone})
                  </p>
                  <p className="mt-2 whitespace-pre-line rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-2xs">
                    {log.message_text}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {log.attachment_url && (
                      <a
                        href={log.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{log.attachment_name || 'Download PDF'}</span>
                      </a>
                    )}

                    {log.wa_me_url && (
                      <a
                        href={log.wa_me_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send via Real WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
