import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  IndianRupee,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  User,
} from 'lucide-react';
import { api } from '../api';
import { t } from '../i18n';
import ModalDialog from './ModalDialog';

export default function ParentPortalModule({
  user,
  childrenList = [],
  permissions = {},
  lang = 'en',
  activeSection = 'all',
  onSelectSection,
  onDataChanged,
}) {
  const [selectedChildId, setSelectedChildId] = useState(childrenList[0]?.id || null);
  const [fees, setFees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [homework, setHomework] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [transportRoutes, setTransportRoutes] = useState([]);
  const [notices, setNotices] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [waLogs, setWaLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [payingInvoice, setPayingInvoice] = useState(null);
  const [txnRefInput, setTxnRefInput] = useState('');
  const [paying, setPaying] = useState(false);
  const [banner, setBanner] = useState('');

  // Leave Request Form
  const [leaveForm, setLeaveForm] = useState({
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const loadParentData = async () => {
    setLoading(true);
    try {
      const [f, a, hw, tt, lv, tr, n, h, w] = await Promise.all([
        permissions.showFees ? api.getFees().catch(() => []) : Promise.resolve([]),
        permissions.showAttendance ? api.getMyChildrenAttendance().catch(() => []) : Promise.resolve([]),
        permissions.showHomework ? api.getHomework().catch(() => []) : Promise.resolve([]),
        permissions.showTimetable ? api.getTimetable().catch(() => []) : Promise.resolve([]),
        permissions.allowLeaveRequests ? api.getLeaves().catch(() => []) : Promise.resolve([]),
        permissions.showTransport ? api.getTransport().catch(() => []) : Promise.resolve([]),
        permissions.showNotices ? api.getNotices().catch(() => []) : Promise.resolve([]),
        permissions.showHolidays ? api.getHolidays().catch(() => ({ holidays: [] })) : Promise.resolve({ holidays: [] }),
        permissions.showWhatsappHistory ? api.getWhatsappLogs().catch(() => []) : Promise.resolve([]),
      ]);
      setFees(f || []);
      setAttendance(a || []);
      setHomework(hw || []);
      setTimetable(tt || []);
      setLeaves(lv || []);
      setTransportRoutes(tr || []);
      setNotices(n || []);
      setHolidays(h?.holidays || []);
      setWaLogs(w || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedChildId && childrenList.length > 0) {
      setSelectedChildId(childrenList[0].id);
    }
    loadParentData();
  }, [childrenList.length, JSON.stringify(permissions)]);

  const activeChild = childrenList.find((c) => c.id === selectedChildId) || childrenList[0];

  const childFees = fees.filter((f) => !activeChild || f.student_id === activeChild.id);
  const childAttendance = attendance.filter((a) => !activeChild || a.student_id === activeChild.id);
  const childHomework = homework.filter((hw) => !activeChild || hw.class_name === activeChild.class_name);
  const childTimetable = timetable.filter((tt) => !activeChild || tt.class_name === activeChild.class_name);
  const childLeaves = leaves.filter((lv) => !activeChild || lv.student_id === activeChild.id);
  const childRoute = transportRoutes.find((r) => activeChild && r.id === activeChild.transport_route_id);

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setPaying(true);
    try {
      await api.payFee(payingInvoice.id, txnRefInput);
      setBanner(
        `UTR reference submitted for ${payingInvoice.student_name} (${payingInvoice.billing_month})! School Accounts will verify and unlock your official PDF receipt.`
      );
      setPayingInvoice(null);
      setTxnRefInput('');
      await loadParentData();
      onDataChanged?.();
    } catch (err) {
      setBanner('');
      window.alert(err.message);
    } finally {
      setPaying(false);
    }
  };

  const handleLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!activeChild) return;
    setSubmittingLeave(true);
    try {
      await api.createLeave({
        studentId: activeChild.id,
        fromDate: leaveForm.fromDate,
        toDate: leaveForm.toDate,
        reason: leaveForm.reason,
      });
      setBanner(`Leave application submitted for ${activeChild.student_name}.`);
      setLeaveForm((p) => ({ ...p, reason: '' }));
      await loadParentData();
    } finally {
      setSubmittingLeave(false);
    }
  };

  const showSection = (name) => activeSection === 'all' || activeSection === name;

  const pendingFeesTotal = childFees
    .filter((f) => f.status === 'pending')
    .reduce((sum, f) => sum + Number(f.amount || 0), 0);

  return (
    <div className="space-y-6 pb-16 sm:pb-4">
      {/* Parent Hero Card */}
      <section className="rounded-3xl bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-50">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(lang, 'parentWelcome')} • {user?.fullName}</span>
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
              {activeChild ? `${activeChild.student_name} — ${activeChild.class_name}-${activeChild.section}` : 'My Child Dashboard'}
            </h1>
            {activeChild && (
              <div className="mt-1.5 space-y-1 text-sm text-blue-100">
                <p>
                  Roll No: <span className="font-mono font-bold text-white">{activeChild.roll_no}</span> • SR No:{' '}
                  <span className="font-mono font-bold text-white">{activeChild.sr_no || activeChild.admission_no}</span>
                  {activeChild.dob ? ` • DOB: ${activeChild.dob}` : ''}
                </p>
                {(activeChild.father_name || activeChild.mother_name || activeChild.address) && (
                  <p className="text-xs text-blue-100/90">
                    {activeChild.father_name ? `Father: ${activeChild.father_name}` : ''}
                    {activeChild.mother_name ? ` • Mother: ${activeChild.mother_name}` : ''}
                    {activeChild.address ? ` • ${activeChild.address}${activeChild.city ? `, ${activeChild.city}` : ''}` : ''}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {childrenList.length > 1 &&
              childrenList.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChildId(ch.id)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                    ch.id === activeChild?.id
                      ? 'bg-white text-blue-800 shadow-sm'
                      : 'border border-white/30 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {ch.student_name}
                </button>
              ))}
          </div>
        </div>

        {/* Quick KPI Chips */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {permissions.showHomework && (
            <button type="button" onClick={() => onSelectSection?.('homework')} className="rounded-2xl bg-white/10 p-3 text-left hover:bg-white/20">
              <span className="block text-[11px] font-semibold text-blue-100">{t(lang, 'quickHomework')}</span>
              <span className="mt-0.5 block font-display text-xl font-extrabold">{childHomework.length}</span>
            </button>
          )}
          {permissions.showFees && (
            <button type="button" onClick={() => onSelectSection?.('fees')} className="rounded-2xl bg-white/10 p-3 text-left hover:bg-white/20">
              <span className="block text-[11px] font-semibold text-blue-100">Pending Fees</span>
              <span className="mt-0.5 block font-display text-xl font-extrabold">₹{pendingFeesTotal.toLocaleString('en-IN')}</span>
            </button>
          )}
          {permissions.showAttendance && (
            <button type="button" onClick={() => onSelectSection?.('attendance')} className="rounded-2xl bg-white/10 p-3 text-left hover:bg-white/20">
              <span className="block text-[11px] font-semibold text-blue-100">Absences Logged</span>
              <span className="mt-0.5 block font-display text-xl font-extrabold">
                {childAttendance.filter((a) => a.status === 'A').length}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Section Filter Pills (Desktop & Tablet) */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'All Sections' },
          ...(permissions.showHomework ? [{ id: 'homework', label: t(lang, 'quickHomework') }] : []),
          ...(permissions.showTimetable ? [{ id: 'timetable', label: t(lang, 'quickTimetable') }] : []),
          ...(permissions.showFees ? [{ id: 'fees', label: t(lang, 'quickFees') }] : []),
          ...(permissions.showAttendance ? [{ id: 'attendance', label: t(lang, 'quickAttendance') }] : []),
          ...(permissions.allowLeaveRequests ? [{ id: 'leaves', label: t(lang, 'quickLeaves') }] : []),
        ].map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => onSelectSection?.(pill.id)}
            className={`min-h-9 rounded-xl px-3.5 text-xs font-bold transition ${
              activeSection === pill.id
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {banner && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{banner}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading your child’s records...</p>
      ) : (
        <div className="space-y-8">
          {/* Homework Section */}
          {permissions.showHomework && showSection('homework') && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-blue-700" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900">{t(lang, 'quickHomework')}</h2>
              </div>
              {childHomework.length === 0 ? (
                <p className="text-sm text-slate-500">No homework posted for {activeChild?.class_name} yet.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {childHomework.map((hw) => (
                    <article key={hw.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-bold text-blue-800">{hw.subject}</span>
                        <span className="font-semibold text-amber-700">Due: {hw.due_date}</span>
                      </div>
                      <h3 className="mt-2 font-bold text-slate-900">{hw.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{hw.description}</p>
                      <p className="mt-2 text-[11px] text-slate-400">By {hw.teacher_name}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Timetable Section */}
          {permissions.showTimetable && showSection('timetable') && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {t(lang, 'quickTimetable')} ({activeChild?.class_name})
                </h2>
              </div>
              {childTimetable.length === 0 ? (
                <p className="text-sm text-slate-500">Timetable not uploaded yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {childTimetable.map((tt) => (
                    <div key={tt.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between font-bold text-blue-800">
                        <span>{tt.day_of_week} • P{tt.period_no}</span>
                        <span className="font-mono text-slate-500">{tt.time_slot}</span>
                      </div>
                      <p className="mt-1 font-bold text-slate-900">{tt.subject}</p>
                      {tt.teacher_name && <p className="text-[11px] text-slate-500">{tt.teacher_name}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Fees Section */}
          {permissions.showFees && showSection('fees') && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Fee Invoices, UPI Payment & Receipts
                </h2>
              </div>

              {childFees.length === 0 ? (
                <p className="text-sm text-slate-500">No fee invoices found for {activeChild?.student_name}.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {childFees.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">{inv.billing_month}</p>
                          <p className="text-xs text-slate-500">Due Date: {inv.due_date}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-lg font-extrabold text-slate-900">
                            ₹{inv.amount.toLocaleString('en-IN')}
                          </p>
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              inv.status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inv.status === 'pending_verification'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {inv.status === 'paid'
                              ? 'Paid ✓'
                              : inv.status === 'pending_verification'
                                ? 'Verification Pending'
                                : 'Pending Due'}
                          </span>
                        </div>
                      </div>

                      {inv.status === 'pending' ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setPayingInvoice(inv)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pay ₹{inv.amount.toLocaleString('en-IN')} via UPI</span>
                          </button>
                          <a
                            href={inv.upiLink}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Open UPI App</span>
                          </a>
                        </div>
                      ) : inv.status === 'pending_verification' ? (
                        <div className="border-t border-slate-200 pt-2.5 text-xs text-blue-900">
                          <p className="font-semibold">
                            UTR Submitted: <span className="font-mono">{inv.upi_txn_ref}</span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            School Accounts will verify the UPI credit and unlock your PDF receipt.
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs">
                          <span className="font-mono text-slate-600">{inv.receipt_no}</span>
                          <a
                            href={`/api/fees/${inv.id}/receipt.pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 font-bold text-white hover:bg-blue-800"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Download Receipt PDF</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Attendance History */}
          {permissions.showAttendance && showSection('attendance') && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <CalendarCheck className="h-5 w-5 text-amber-600" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900">Attendance Records</h2>
              </div>

              {childAttendance.length === 0 ? (
                <p className="text-sm text-slate-500">No absence or attendance logs recorded yet.</p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {childAttendance.map((att) => (
                    <div
                      key={att.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        att.status === 'A'
                          ? 'border-red-200 bg-red-50/60 text-red-900'
                          : 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="font-mono">{att.date}</span>
                        <span>{att.status === 'A' ? 'ABSENT' : 'PRESENT ✓'}</span>
                      </div>
                      {att.reason && <p className="mt-1 text-[11px] opacity-90">Note: {att.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Leave Application + School Transport */}
          {((permissions.allowLeaveRequests && showSection('leaves')) ||
            (permissions.showTransport && showSection('all'))) && (
            <div className="grid gap-6 lg:grid-cols-2">
              {permissions.allowLeaveRequests && showSection('leaves') && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-2">
                    <CalendarOff className="h-5 w-5 text-amber-600" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-slate-900">{t(lang, 'quickLeaves')}</h2>
                  </div>

                  <form onSubmit={handleLeaveSubmit} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="lv-from" className="mb-1 block text-xs font-bold uppercase text-slate-600">From Date</label>
                        <input id="lv-from" type="date" required value={leaveForm.fromDate} onChange={(e) => setLeaveForm((p) => ({ ...p, fromDate: e.target.value }))} className="svn-input" />
                      </div>
                      <div>
                        <label htmlFor="lv-to" className="mb-1 block text-xs font-bold uppercase text-slate-600">To Date</label>
                        <input id="lv-to" type="date" required value={leaveForm.toDate} onChange={(e) => setLeaveForm((p) => ({ ...p, toDate: e.target.value }))} className="svn-input" />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="lv-reason" className="mb-1 block text-xs font-bold uppercase text-slate-600">Reason *</label>
                      <input id="lv-reason" type="text" required placeholder="e.g. Fever / Family function" value={leaveForm.reason} onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))} className="svn-input" />
                    </div>
                    <button type="submit" disabled={submittingLeave} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{submittingLeave ? 'Submitting...' : 'Submit Leave Request'}</span>
                    </button>
                  </form>

                  {childLeaves.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      {childLeaves.map((lv) => (
                        <div key={lv.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                          <div>
                            <p className="font-bold text-slate-900">{lv.from_date} → {lv.to_date}</p>
                            <p className="text-slate-600">{lv.reason}</p>
                          </div>
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            lv.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' : lv.status === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                          }`}>{lv.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {permissions.showTransport && showSection('all') && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3 h-fit">
                  <div className="flex items-center gap-2">
                    <Bus className="h-5 w-5 text-amber-600" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-slate-900">{t(lang, 'quickTransport')}</h2>
                  </div>
                  {childRoute ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs space-y-1.5">
                      <p className="font-bold text-slate-900 text-sm">{childRoute.route_name}</p>
                      <p className="font-mono font-semibold text-blue-700">Bus / Van: {childRoute.vehicle_no}</p>
                      <p className="text-slate-700"><strong>Stops:</strong> {childRoute.stops_text}</p>
                      <p className="inline-flex items-center gap-1.5 font-semibold text-slate-800 pt-1">
                        <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Driver: {childRoute.driver_name} ({childRoute.driver_phone})
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No school bus route assigned to {activeChild?.student_name}.</p>
                  )}
                </section>
              )}
            </div>
          )}

          {/* Notices & Holidays */}
          {showSection('all') && (permissions.showNotices || permissions.showHolidays) && (
            <div className="grid gap-6 lg:grid-cols-2">
              {permissions.showNotices && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-5 w-5 text-blue-700" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-slate-900">School Notices</h2>
                  </div>
                  {notices.length === 0 ? (
                    <p className="text-sm text-slate-500">No notices available.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {notices.slice(0, 6).map((n) => (
                        <article key={n.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                              {n.audience}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {new Date(n.created_at).toLocaleDateString('en-IN')}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-sm font-bold text-slate-900">{n.title}</h3>
                          <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {permissions.showHolidays && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-rose-600" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold text-slate-900">Declared School Holidays</h2>
                  </div>
                  {holidays.length === 0 ? (
                    <p className="text-sm text-slate-500">No custom holidays scheduled.</p>
                  ) : (
                    <div className="space-y-2">
                      {holidays.map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-2.5 text-xs"
                        >
                          <span className="font-bold text-slate-900">{h.title}</span>
                          <span className="font-mono font-bold text-amber-900">{h.date}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* Personal WhatsApp Alerts Sent to Parent */}
          {permissions.showWhatsappHistory && showSection('all') && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  WhatsApp Alerts Sent to Your Number
                </h2>
              </div>
              {waLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No WhatsApp alerts logged for your number yet.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {waLogs.slice(0, 6).map((log) => {
                    const isRealSent =
                      log.provider_status === 'wa_web_sent' ||
                      log.provider_status === 'cloud_api_sent' ||
                      log.provider_status?.startsWith('cloud_api_template_sent') ||
                      log.provider_status === 'webhook_sent';
                    const isSimulated = log.delivery_mode === 'simulated';
                    return (
                      <div key={log.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-800">
                          <span>{log.title}</span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isRealSent
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isSimulated
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {isRealSent ? 'WhatsApp Sent ✓' : isSimulated ? 'Portal Only (Simulator)' : 'WA Error'}
                            </span>
                            <span className="text-[11px] font-normal text-slate-500">
                              {new Date(log.created_at).toLocaleDateString('en-IN')}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1.5 whitespace-pre-line text-slate-700">{log.message_text}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Parent UPI Payment Dialog */}
      <ModalDialog
        open={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        titleId="parent-pay-title"
        title={payingInvoice ? `Pay Fee — ${payingInvoice.billing_month}` : 'Pay Fee'}
        subtitle={
          payingInvoice
            ? `${payingInvoice.student_name} • Amount ₹${payingInvoice.amount.toLocaleString('en-IN')}`
            : ''
        }
      >
        {payingInvoice && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            {payingInvoice.qrDataUrl && (
              <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <img
                  src={payingInvoice.qrDataUrl}
                  alt="School UPI QR Code"
                  className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2"
                />
                <p className="mt-2 text-xs text-slate-600">Scan with GPay, PhonePe, or Paytm</p>
                <a
                  href={payingInvoice.upiLink}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open UPI App Directly</span>
                </a>
              </div>
            )}

            <div>
              <label htmlFor="parent-upi-ref" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                UPI Transaction / UTR Reference *
              </label>
              <input
                id="parent-upi-ref"
                type="text"
                required
                minLength={6}
                maxLength={40}
                placeholder="Enter 12-digit UPI UTR / Transaction ID"
                value={txnRefInput}
                onChange={(e) => setTxnRefInput(e.target.value)}
                className="svn-input font-mono"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Pay via QR/UPI app first, then enter the UTR number so the school office can verify and issue your receipt.
              </p>
            </div>

            <button
              type="submit"
              disabled={paying}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{paying ? 'Submitting UTR...' : `Submit ₹${payingInvoice.amount.toLocaleString('en-IN')} UTR for Verification`}</span>
            </button>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
