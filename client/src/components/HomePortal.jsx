import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  IndianRupee,
  Megaphone,
  MessageCircle,
  Zap,
} from 'lucide-react';

export default function HomePortal({ overview, notices, onNavigate, onOpenWhatsAppFeed }) {
  const quickCards = [
    {
      id: 'admission',
      step: '01',
      title: 'Admission',
      desc: 'Online admission form with instant WhatsApp confirmation & Application No.',
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-700 border-blue-100',
    },
    {
      id: 'fees',
      step: '02',
      title: 'Fees',
      desc: 'Automated due reminders with UPI payment link & instant PDF receipt.',
      icon: IndianRupee,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    },
    {
      id: 'attendance',
      step: '03',
      title: 'Attendance',
      desc: 'One-tap daily roll call with automated 10:00 AM parent absentee alerts.',
      icon: CalendarCheck,
      color: 'bg-amber-50 text-amber-700 border-amber-100',
    },
    {
      id: 'results',
      step: '04',
      title: 'Results',
      desc: 'Roll-number lookup & instant official Report Card PDF download.',
      icon: FileSpreadsheet,
      color: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    },
  ];

  return (
    <div className="space-y-10">
      {/* Hero Banner matching the clean royal-blue video aesthetic */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 px-6 py-10 text-white shadow-xl sm:px-10 sm:py-12">
        <div
          className="pointer-events-none absolute -right-10 -bottom-10 hidden opacity-15 md:block"
          aria-hidden="true"
        >
          <img src="/logo.jpeg" alt="" className="h-64 w-64 rounded-full object-contain" />
        </div>

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-50 backdrop-blur-xs">
            <Zap className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Admissions Open • Session 2026–27</span>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <img
              src="/logo.jpeg"
              alt="SVN Public School Suras Emblem"
              className="h-16 w-16 shrink-0 rounded-full border-2 border-white/80 bg-white object-contain p-1 shadow-lg sm:h-20 sm:w-20"
            />
            <div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
                SVN Public School
              </h1>
              <p className="mt-0.5 text-xs font-bold uppercase tracking-widest text-blue-200 sm:text-sm">
                Suras • Smart Automated Campus
              </p>
            </div>
          </div>
          <p className="mt-3 text-base leading-relaxed text-blue-100 sm:text-lg">
            A smart school website that handles half of the office’s daily work automatically — instant WhatsApp
            confirmations, UPI fee receipts, 10 AM absentee alerts, PDF report cards, and 1-click parent notices.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('admission')}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-blue-700 shadow-md transition hover:bg-blue-50"
            >
              <span>Apply Now</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <span>Check Annual Result</span>
            </button>
            <button
              type="button"
              onClick={onOpenWhatsAppFeed}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-500/20 px-5 py-3 text-sm font-semibold text-emerald-50 transition hover:bg-emerald-500/30"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp Feed ({overview?.whatsappCount ?? 0})</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Core Cards matching the video home layout */}
      <section aria-labelledby="quick-modules-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="quick-modules-heading" className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Automated School Services
            </h2>
            <p className="text-sm text-slate-600">
              Click any module to try the live parent & office automation workflow.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <span>+ Add Students</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('holidays')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
            >
              <span>Holiday Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <span>Setup UPI ID & WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notices')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
            >
              <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Notice Broadcaster</span>
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border ${card.color}`}>
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-extrabold tracking-wider text-slate-400 group-hover:text-blue-600">
                      {card.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900">{card.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{card.desc}</p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                  <span>Open {card.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Office Automation Metrics */}
      {overview && (
        <section
          aria-labelledby="metrics-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <h2 id="metrics-heading" className="font-display text-lg font-bold text-slate-900">
              Live Office Automation Snapshot
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Admissions Received</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">{overview.totalAdmissions}</p>
              <p className="mt-0.5 text-xs text-emerald-700">100% auto-confirmed on WhatsApp</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fees Collected</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                ₹{Number(overview.paidFeesAmount).toLocaleString('en-IN')}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {overview.pendingFeesCount} pending (₹{Number(overview.pendingFeesAmount).toLocaleString('en-IN')})
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Absent Today</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                {overview.todayHoliday?.isHoliday ? 'Holiday' : overview.absentToday}
              </p>
              <p className="mt-0.5 text-xs text-amber-700">
                {overview.todayHoliday?.isHoliday
                  ? `${overview.todayHoliday.reason} • Alerts paused`
                  : 'Auto parent WhatsApp alerts'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">WhatsApp Messages</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-blue-700">{overview.whatsappCount}</p>
              <p className="mt-0.5 text-xs text-slate-600">Zero manual office calls needed</p>
            </div>
          </div>
        </section>
      )}

      {/* Public Notice Board */}
      <section aria-labelledby="notices-board-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h2 id="notices-board-heading" className="font-display text-lg font-bold text-slate-900">
              Latest School Notices
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('notices')}
            className="text-xs font-bold text-blue-700 hover:underline"
          >
            Broadcast New Notice →
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {notices.slice(0, 4).map((notice) => (
            <article key={notice.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                  {notice.audience}
                </span>
                <span className="text-xs text-slate-500">
                  {new Date(notice.created_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
              <h3 className="mt-2 font-bold text-slate-900">{notice.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{notice.body}</p>
              <p className="mt-2 text-xs font-medium text-emerald-700">
                ✓ Delivered to {notice.recipients_count} parents via {notice.channel}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
