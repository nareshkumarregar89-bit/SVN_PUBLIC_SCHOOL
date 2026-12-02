import { BadgeCheck, ExternalLink, FileText, MessageCircle } from 'lucide-react';
import ModalDialog from './ModalDialog';

export default function WhatsAppFeedModal({ open, onClose, logs, whatsappMode }) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="whatsapp-feed-title"
      title="Automated WhatsApp Feed"
      subtitle={
        whatsappMode === 'cloud_api'
          ? 'Connected to Meta WhatsApp Cloud API'
          : 'Live Built-in Simulator • Every automated office alert is logged below'
      }
    >
      <div className="space-y-3">
        {logs.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No automated WhatsApp messages logged yet.</p>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{log.title}</span>
                  <BadgeCheck className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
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
          ))
        )}
      </div>
    </ModalDialog>
  );
}
