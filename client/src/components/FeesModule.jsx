import { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  IndianRupee,
  Play,
  Plus,
  QrCode,
  Search,
  Send,
  Settings,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';
import { WhatsAppPhonePreview } from './WhatsAppPhonePreview';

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

export default function FeesModule({ role = 'admin', permissions = {}, onDataChanged, onOpenSettings }) {
  const isAdmin = role === 'admin';
  const canCollect = isAdmin || (role === 'teacher' && permissions?.collectFees);

  const [fees, setFees] = useState([]);
  const [students, setStudents] = useState([]);
  const [upiVpa, setUpiVpa] = useState('svnpublicschool@upi');
  const [schedulerInfo, setSchedulerInfo] = useState(null);
  const [runningScheduler, setRunningScheduler] = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [editingFee, setEditingFee] = useState(null);
  const [editFeeForm, setEditFeeForm] = useState({ billingMonth: '', dueDate: '', amount: '' });
  const [txnRefInput, setTxnRefInput] = useState('');
  const [paying, setPaying] = useState(false);
  const [latestWaLog, setLatestWaLog] = useState(null);

  // Add Fee Invoice modal state
  const [addFeeOpen, setAddFeeOpen] = useState(false);
  const [creatingFee, setCreatingFee] = useState(false);
  const [feeFormError, setFeeFormError] = useState('');
  const [feeForm, setFeeForm] = useState({
    targetType: 'student',
    studentId: '',
    className: 'Class 5',
    billingMonth: 'January 2027',
    dueDate: '2027-01-10',
    amount: '2500',
    useStudentMonthlyFee: false,
    sendWhatsappReminder: true,
  });

  const loadFees = async () => {
    setLoading(true);
    try {
      const [data, stList, settingsData] = await Promise.all([
        api.getFees({
          status: filterStatus === 'all' ? '' : filterStatus,
          search,
        }),
        isAdmin ? api.getStudents().catch(() => []) : Promise.resolve([]),
        isAdmin ? api.getSettings().catch(() => null) : Promise.resolve(null),
      ]);
      setFees(data);
      setStudents(stList);
      if (settingsData) {
        setUpiVpa(settingsData.upiVpa || 'svnpublicschool@upi');
        setSchedulerInfo(settingsData);
      }
      if (stList.length > 0 && !feeForm.studentId) {
        setFeeForm((p) => ({ ...p, studentId: String(stList[0].id), amount: String(stList[0].monthly_fee) }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFees();
  }, [filterStatus]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadFees();
  };

  const handleCreateFee = async (e) => {
    e.preventDefault();
    setCreatingFee(true);
    setFeeFormError('');
    try {
      const res = await api.createFee({
        ...feeForm,
        studentId: Number(feeForm.studentId),
        amount: Number(feeForm.amount),
      });
      if (res.latestLog) setLatestWaLog(res.latestLog);
      setBannerMsg(
        `Generated ${res.createdCount} fee invoice(s) for ${feeForm.billingMonth}${
          feeForm.sendWhatsappReminder ? ' and dispatched WhatsApp UPI reminders!' : '.'
        }`
      );
      setAddFeeOpen(false);
      await loadFees();
      onDataChanged?.();
    } catch (err) {
      setFeeFormError(err.message);
    } finally {
      setCreatingFee(false);
    }
  };

  const handleDeleteFee = async (inv) => {
    if (!window.confirm(`Delete unpaid invoice for ${inv.student_name} (${inv.billing_month})?`)) return;
    await api.deleteFee(inv.id);
    setBannerMsg(`Deleted pending invoice for ${inv.student_name}.`);
    await loadFees();
    onDataChanged?.();
  };

  const openEditFee = (inv) => {
    setEditingFee(inv);
    setEditFeeForm({
      billingMonth: inv.billing_month,
      dueDate: inv.due_date,
      amount: String(inv.amount),
    });
  };

  const handleSaveEditFee = async (e) => {
    e.preventDefault();
    if (!editingFee) return;
    await api.updateFee(editingFee.id, {
      billingMonth: editFeeForm.billingMonth,
      dueDate: editFeeForm.dueDate,
      amount: Number(editFeeForm.amount),
    });
    setBannerMsg(`Updated invoice for ${editingFee.student_name}.`);
    setEditingFee(null);
    await loadFees();
    onDataChanged?.();
  };

  const handleSendSingleReminder = async (invoice) => {
    const res = await api.sendFeeReminder(invoice.id);
    setLatestWaLog(res.whatsappLog);
    setBannerMsg(`WhatsApp UPI fee reminder sent to ${invoice.parent_name} (${invoice.parent_whatsapp}).`);
    await loadFees();
    onDataChanged?.();
  };

  const handleSendAllReminders = async () => {
    const res = await api.sendAllDueReminders();
    if (res.whatsappLogs?.length > 0) {
      setLatestWaLog(res.whatsappLogs[0]);
    }
    setBannerMsg(`Automated UPI fee reminders sent to ${res.count} pending parents on WhatsApp!`);
    await loadFees();
    onDataChanged?.();
  };

  const handleRunAutoScheduler = async () => {
    setRunningScheduler(true);
    try {
      const res = await api.runFeeScheduler(false);
      if (res.whatsappLogs?.length > 0) {
        setLatestWaLog(res.whatsappLogs[0]);
      }
      setBannerMsg(
        res.skipped
          ? res.reason
          : `Auto-Scheduler ran: Sent ${res.sentCount} due reminder(s) (${res.skippedCooldownCount} skipped due to cooldown, ${res.skippedNotDueYet} not yet due).`
      );
      await loadFees();
      onDataChanged?.();
    } finally {
      setRunningScheduler(false);
    }
  };

  const handleConfirmUpiPayment = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    setPaying(true);
    try {
      const res = await api.payFee(selectedInvoice.id, txnRefInput);
      setLatestWaLog(res.whatsappLog);
      setBannerMsg(
        `Payment of ₹${selectedInvoice.amount.toLocaleString('en-IN')} confirmed for ${selectedInvoice.student_name}. PDF receipt sent on WhatsApp!`
      );
      setSelectedInvoice(null);
      setTxnRefInput('');
      await loadFees();
      onDataChanged?.();
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
            <span>02 • Automated Fees & UPI Receipts</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Fee Reminders, UPI Payment & Instant Receipts
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Auto-remind parents on due dates with a 1-tap UPI link, then auto-generate & WhatsApp the PDF receipt.
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAddFeeOpen(true)}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Fee / Invoice</span>
            </button>
            <button
              type="button"
              onClick={handleSendAllReminders}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800"
            >
              <BellRing className="h-4 w-4" aria-hidden="true" />
              <span>Remind All Pending</span>
            </button>
          </div>
        )}
      </div>

      {/* Current UPI ID & Daily Auto-Scheduler Strip (Admin Only) */}
      {isAdmin && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-blue-900">
              <QrCode className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Active UPI ID:</span>
              <span className="rounded-md bg-white px-2 py-0.5 font-mono font-bold text-blue-800 shadow-2xs">
                {upiVpa}
              </span>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 font-bold text-blue-700 hover:underline"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit UPI / WA →</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
            <div className="min-w-0 flex-1 text-emerald-950">
              <div className="flex items-center gap-1.5 font-bold">
                <Clock className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>
                  Daily Auto-Reminders:{' '}
                  {schedulerInfo?.autoFeeReminderEnabled
                    ? `ON (${schedulerInfo.autoFeeReminderTime}, ${schedulerInfo.feeReminderDaysBefore}d before due)`
                    : 'OFF'}
                </span>
              </div>
              {schedulerInfo?.lastFeeSchedulerSummary && (
                <p className="mt-0.5 truncate text-[11px] text-emerald-800">
                  Last Run: {schedulerInfo.lastFeeSchedulerSummary}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={runningScheduler}
              onClick={handleRunAutoScheduler}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              <span>{runningScheduler ? 'Running...' : 'Run Auto-Check Now'}</span>
            </button>
          </div>
        </div>
      )}

      {bannerMsg && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter fee invoices by status">
          {[
            { id: 'all', label: 'All Invoices' },
            { id: 'pending', label: 'Pending Due' },
            { id: 'pending_verification', label: 'Verify UTR' },
            { id: 'paid', label: 'Paid & Receipt Ready' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`min-h-10 rounded-lg px-4 text-xs font-bold transition ${
                filterStatus === tab.id
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <search>
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <label htmlFor="fee-search" className="sr-only">
              Search student or roll number
            </label>
            <input
              id="fee-search"
              type="search"
              placeholder="Search student or roll no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
            />
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Find</span>
            </button>
          </form>
        </search>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Table */}
        <div className="lg:col-span-8">
          <div tabIndex={0} role="region" aria-label="Student Fee Invoices" className="table-wrapper">
            <table className="svn-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Month & Due</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                      Loading fee invoices...
                    </td>
                  </tr>
                ) : fees.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                      No matching fee invoices found.
                    </td>
                  </tr>
                ) : (
                  fees.map((inv) => (
                    <tr key={inv.id}>
                      <th>
                        <div className="font-bold text-slate-900">{inv.student_name}</div>
                        <div className="text-xs font-normal text-slate-500">
                          Roll {inv.roll_no} • {inv.class_name}-{inv.section}
                        </div>
                      </th>
                      <td data-label="Month & Due">
                        <div className="font-medium">{inv.billing_month}</div>
                        <div className="text-xs text-slate-500">Due {inv.due_date}</div>
                      </td>
                      <td data-label="Amount" className="font-display font-bold text-slate-900">
                        ₹{inv.amount.toLocaleString('en-IN')}
                      </td>
                      <td data-label="Status">
                        {inv.status === 'paid' ? (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                            Paid ✓
                          </span>
                        ) : inv.status === 'pending_verification' ? (
                          <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800">
                            Verify UTR: {inv.upi_txn_ref}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            Pending ({inv.reminder_count} reminded)
                          </span>
                        )}
                      </td>
                      <td data-label="Actions">
                        <div className="flex flex-wrap gap-1.5">
                          {inv.status !== 'paid' ? (
                            <>
                              {canCollect ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedInvoice(inv);
                                      setTxnRefInput(inv.upi_txn_ref || '');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                                  >
                                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{inv.status === 'pending_verification' ? 'Verify & Mark Paid' : 'Pay UPI'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSendSingleReminder(inv)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Auto</span>
                                  </button>
                                  <a
                                    href={inv.waMeUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Share real fee reminder + UPI link on WhatsApp"
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>WA</span>
                                  </a>
                                </>
                              ) : (
                                <span className="text-xs text-slate-400">View Only</span>
                              )}
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditFee(inv)}
                                    aria-label={`Edit fee invoice for ${inv.student_name}`}
                                    className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteFee(inv)}
                                    aria-label={`Delete fee invoice for ${inv.student_name}`}
                                    className="inline-flex items-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                            </>
                          ) : (
                            <a
                              href={`/api/fees/${inv.id}/receipt.pdf`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Receipt PDF</span>
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live WhatsApp Fee Preview */}
        <aside className="flex flex-col items-center justify-start rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            WhatsApp Fee & Receipt Preview
          </p>
          <WhatsAppPhonePreview
            log={latestWaLog}
            emptyHint="Click 'Remind' or complete a UPI payment to preview the automated WhatsApp message & PDF receipt."
          />
        </aside>
      </div>

      {/* UPI Payment Modal Dialog */}
      <ModalDialog
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        titleId="upi-modal-title"
        title={selectedInvoice ? `Pay ₹${selectedInvoice.amount.toLocaleString('en-IN')} via UPI` : 'Pay Fee'}
        subtitle={
          selectedInvoice
            ? `${selectedInvoice.student_name} (${selectedInvoice.class_name}) • ${selectedInvoice.billing_month}`
            : ''
        }
      >
        {selectedInvoice && (
          <div className="space-y-5">
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
              {selectedInvoice.qrDataUrl && (
                <img
                  src={selectedInvoice.qrDataUrl}
                  alt={`UPI QR code for ${selectedInvoice.student_name}`}
                  width={180}
                  height={180}
                  className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
                />
              )}
              <p className="mt-3 text-xs font-medium text-slate-600">
                Scan with GPay, PhonePe, Paytm, or BHIM UPI
              </p>
              <a
                href={selectedInvoice.upiLink}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open UPI App Link</span>
              </a>
            </div>

            <form onSubmit={handleConfirmUpiPayment} className="space-y-4">
              <div>
                <label htmlFor="upi-txn-ref" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  UPI Transaction / UTR Reference (Optional for Staff)
                </label>
                <input
                  id="upi-txn-ref"
                  type="text"
                  placeholder="Auto-generated if left blank"
                  value={txnRefInput}
                  onChange={(e) => setTxnRefInput(e.target.value)}
                  className="svn-input"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paying}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {paying
                      ? 'Confirming...'
                      : `Confirm ₹${selectedInvoice.amount.toLocaleString('en-IN')} Paid & Send Receipt`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>

      {/* Add Fee / Generate Invoice Modal */}
      <ModalDialog
        open={addFeeOpen}
        onClose={() => setAddFeeOpen(false)}
        titleId="add-fee-modal-title"
        title="Add Fee / Generate Invoice"
        subtitle="Create a custom fee (Tuition, Exam, Transport) for one student, a full class, or all students."
      >
        <form onSubmit={handleCreateFee} className="space-y-4">
          {feeFormError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
              {feeFormError}
            </div>
          )}

          <div>
            <label htmlFor="fee-target-type" className="mb-1 block text-xs font-bold uppercase text-slate-600">
              Assign Fee To
            </label>
            <select
              id="fee-target-type"
              value={feeForm.targetType}
              onChange={(e) => setFeeForm((p) => ({ ...p, targetType: e.target.value }))}
              className="svn-input"
            >
              <option value="student">Single Student</option>
              <option value="class">Entire Class</option>
              <option value="all">All Enrolled Students</option>
            </select>
          </div>

          {feeForm.targetType === 'student' && (
            <div>
              <label htmlFor="fee-student-id" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Select Student
              </label>
              <select
                id="fee-student-id"
                value={feeForm.studentId}
                onChange={(e) => {
                  const st = students.find((s) => String(s.id) === e.target.value);
                  setFeeForm((p) => ({
                    ...p,
                    studentId: e.target.value,
                    amount: st ? String(st.monthly_fee) : p.amount,
                  }));
                }}
                className="svn-input"
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.roll_no} — {st.student_name} ({st.class_name}-{st.section})
                  </option>
                ))}
              </select>
            </div>
          )}

          {feeForm.targetType === 'class' && (
            <div>
              <label htmlFor="fee-class-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Select Class
              </label>
              <select
                id="fee-class-name"
                value={feeForm.className}
                onChange={(e) => setFeeForm((p) => ({ ...p, className: e.target.value }))}
                className="svn-input"
              >
                {CLASS_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fee-month" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Fee Month / Title *
              </label>
              <input
                id="fee-month"
                type="text"
                required
                placeholder="e.g. January 2027 or Exam Fee"
                value={feeForm.billingMonth}
                onChange={(e) => setFeeForm((p) => ({ ...p, billingMonth: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="fee-due-date" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Due Date *
              </label>
              <input
                id="fee-due-date"
                type="date"
                required
                value={feeForm.dueDate}
                onChange={(e) => setFeeForm((p) => ({ ...p, dueDate: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          {feeForm.targetType !== 'student' && (
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={feeForm.useStudentMonthlyFee}
                onChange={(e) => setFeeForm((p) => ({ ...p, useStudentMonthlyFee: e.target.checked }))}
                className="h-4 w-4 accent-blue-700"
              />
              <span>Use each student’s own saved monthly fee</span>
            </label>
          )}

          {!feeForm.useStudentMonthlyFee && (
            <div>
              <label htmlFor="fee-amount" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Amount (₹) *
              </label>
              <input
                id="fee-amount"
                type="number"
                min="1"
                required
                value={feeForm.amount}
                onChange={(e) => setFeeForm((p) => ({ ...p, amount: e.target.value }))}
                className="svn-input"
              />
            </div>
          )}

          <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
            <input
              type="checkbox"
              checked={feeForm.sendWhatsappReminder}
              onChange={(e) => setFeeForm((p) => ({ ...p, sendWhatsappReminder: e.target.checked }))}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>Immediately send automated WhatsApp UPI reminder to parent(s)</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAddFeeOpen(false)}
              className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingFee}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{creatingFee ? 'Generating...' : 'Generate Fee Invoice'}</span>
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Admin Edit Invoice Modal */}
      <ModalDialog
        open={Boolean(editingFee)}
        onClose={() => setEditingFee(null)}
        titleId="edit-fee-modal-title"
        title={editingFee ? `Edit Invoice — ${editingFee.student_name}` : 'Edit Invoice'}
      >
        {editingFee && (
          <form onSubmit={handleSaveEditFee} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Billing Month / Title</label>
              <input
                type="text"
                required
                value={editFeeForm.billingMonth}
                onChange={(e) => setEditFeeForm((p) => ({ ...p, billingMonth: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Due Date</label>
                <input
                  type="date"
                  required
                  value={editFeeForm.dueDate}
                  onChange={(e) => setEditFeeForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="svn-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Amount (₹)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editFeeForm.amount}
                  onChange={(e) => setEditFeeForm((p) => ({ ...p, amount: e.target.value }))}
                  className="svn-input"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800"
            >
              Save Invoice Changes
            </button>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
