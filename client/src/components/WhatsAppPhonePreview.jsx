import { BadgeCheck, FileText, MessageCircle, Smartphone } from 'lucide-react';

/**
 * Renders a crisp WhatsApp smartphone mockup showing an automated school message.
 */
export function WhatsAppPhonePreview({ log, emptyHint = 'Submit the form or trigger an action to see the instant WhatsApp message.' }) {
  const timeText = log?.created_at
    ? new Date(log.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : '09:42 AM';

  return (
    <div className="mx-auto w-full max-w-[330px] rounded-[2.2rem] border-[6px] border-slate-900 bg-slate-900 p-1.5 shadow-xl">
      <div className="overflow-hidden rounded-[1.8rem] bg-[#efeae2]">
        {/* Status Bar */}
        <div className="flex items-center justify-between bg-[#075e54] px-4 pt-2 pb-1 text-[11px] font-semibold text-white/90">
          <span>9:41</span>
          <span className="h-3.5 w-16 rounded-full bg-slate-950/70" aria-hidden="true" />
          <span>5G</span>
        </div>

        {/* WhatsApp Header */}
        <div className="flex items-center gap-2.5 bg-[#075e54] px-3.5 py-2.5 text-white">
          <img
            src="/logo.jpeg"
            alt="SVN Public School Logo"
            className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5 ring-2 ring-white/30"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-sm font-bold leading-tight">
              <span className="truncate">SVN Public School</span>
              <BadgeCheck className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
            </div>
            <p className="text-[11px] text-emerald-100">Official automated account</p>
          </div>
        </div>

        {/* Chat Area */}
        <div className="min-h-[290px] space-y-3 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:14px_14px] p-3.5">
          <div className="mx-auto w-fit rounded-md bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 shadow-xs">
            Today
          </div>

          {log ? (
            <div className="max-w-[92%] rounded-xl rounded-tl-xs bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-sm">
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                <span>Auto message • {log.title}</span>
              </div>
              <p className="whitespace-pre-line">{log.message_text}</p>

              {log.attachment_name && (
                <a
                  href={log.attachment_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2.5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{log.attachment_name}</span>
                </a>
              )}

              {log.action_label && !log.attachment_name && (
                <div className="mt-2.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-center text-xs font-bold text-blue-700">
                  {log.action_label}
                </div>
              )}

              {log.wa_me_url && (
                <a
                  href={log.wa_me_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block rounded-lg bg-[#25D366] px-2.5 py-1.5 text-center text-[11px] font-bold text-white hover:bg-[#1fb857]"
                >
                  Open in Real WhatsApp ↗
                </a>
              )}

              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>To: {log.recipient_phone}</span>
                <span>{timeText} ✓✓</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white/90 p-4 text-center text-xs text-slate-500 shadow-xs">
              <Smartphone className="mx-auto mb-2 h-6 w-6 text-slate-400" aria-hidden="true" />
              {emptyHint}
            </div>
          )}
        </div>

        {/* Fake Input Bar */}
        <div className="flex items-center gap-2 bg-[#f0f2f5] px-3 py-2 text-xs text-slate-400">
          <div className="flex-1 rounded-full bg-white px-3 py-1.5">Message</div>
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00a884] text-white">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
}
