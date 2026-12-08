import { useEffect, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Save,
  Search,
  Send,
  UserX,
} from 'lucide-react';
import { api } from '../api';
import { WhatsAppPhonePreview } from './WhatsAppPhonePreview';

const CLASS_OPTIONS = [
  'All',
  'Nursery',
  'LKG',
  'UKG',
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

export default function AttendanceModule({ role = 'admin', permissions = {}, user, onDataChanged, onOpenHolidays }) {
  const isAdmin = role === 'admin';
  const canMark = isAdmin || (role === 'teacher' && permissions?.markAttendance);
  const canSendWhatsapp = isAdmin || (role === 'teacher' && permissions?.sendAbsentWhatsapp);

  const today = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState('absent-only'); // 'absent-only' | 'full-roll'
  const [date, setDate] = useState(today);
  const [holidayInfo, setHolidayInfo] = useState({ isHoliday: false, reason: null });

  // Absent-only quick entry state
  const [allStudents, setAllStudents] = useState([]);
  const [filterClass, setFilterClass] = useState('All');
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [rollNumbersText, setRollNumbersText] = useState('');
  const [reason, setReason] = useState('');
  const [submittingAbsent, setSubmittingAbsent] = useState(false);
  const [absentees, setAbsentees] = useState([]);

  // Full roll call state (optional tab)
  const initialClass =
    !isAdmin && !permissions?.viewAllClasses && user?.assignedClasses?.length && user.assignedClasses[0] !== 'All'
      ? user.assignedClasses[0]
      : 'Class 5';
  const [rollClass, setRollClass] = useState(initialClass);
  const [rollStudents, setRollStudents] = useState([]);

  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [latestWaLog, setLatestWaLog] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [studentsList, absData, fullRollData] = await Promise.all([
        api.getStudents().catch(() => []),
        api.getAbsentees(date).catch(() => ({ absentees: [] })),
        api.getAttendance(rollClass, date).catch(() => ({ students: [] })),
      ]);
      setAllStudents(studentsList);
      setAbsentees(absData.absentees || []);
      setHolidayInfo(absData.holidayInfo || { isHoliday: false, reason: null });
      setRollStudents(fullRollData.students || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [date, rollClass]);

  const toggleStudentSelection = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleMarkAbsentSubmit = async (e) => {
    e.preventDefault();
    setSubmittingAbsent(true);
    setErrorMsg('');
    setStatusMessage('');
    try {
      const res = await api.markAbsent({
        date,
        studentIds: selectedIds,
        rollNumbersText,
        reason,
        autoSendWhatsapp: true,
      });

      if (res.holidayBlocked) {
        setErrorMsg(res.message);
        return;
      }

      if (res.whatsappLogs?.length > 0) {
        setLatestWaLog(res.whatsappLogs[0]);
      }

      let msg = `${res.markedCount} absent student(s) saved & ${res.alertedCount} parent WhatsApp alert(s) automatically sent!`;
      if (res.notFoundRolls?.length > 0) {
        msg += ` (Unknown roll no: ${res.notFoundRolls.join(', ')})`;
      }
      setStatusMessage(msg);
      setSelectedIds([]);
      setRollNumbersText('');
      setReason('');
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmittingAbsent(false);
    }
  };

  const handleUndoPresent = async (item) => {
    await api.markPresent(item.student_id, date);
    setStatusMessage(`${item.student_name} (Roll ${item.roll_no}) marked Present again.`);
    await loadData();
    onDataChanged?.();
  };

  // Optional full roll call handlers
  const setStudentMark = (studentId, nextStatus) => {
    setRollStudents((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, status: nextStatus, alertSent: false } : s))
    );
  };

  const handleSaveFullRoll = async () => {
    await api.saveAttendance(
      date,
      rollStudents.map((s) => ({ studentId: s.studentId, status: s.status }))
    );
    setStatusMessage(`Attendance saved for ${rollClass} (${date}).`);
    await loadData();
    onDataChanged?.();
  };

  const handleTriggerFullRollAlerts = async () => {
    await api.saveAttendance(
      date,
      rollStudents.map((s) => ({ studentId: s.studentId, status: s.status }))
    );
    const res = await api.sendAbsentAlerts(date, rollClass);
    if (res.holidayBlocked) {
      setErrorMsg(res.message);
      await loadData();
      return;
    }
    if (res.whatsappLogs?.length > 0) {
      setLatestWaLog(res.whatsappLogs[0]);
      setStatusMessage(`${res.alertedCount} parent(s) notified on WhatsApp.`);
    } else {
      setStatusMessage('No un-alerted absent students found for this class and date.');
    }
    await loadData();
    onDataChanged?.();
  };

  const filteredStudents = allStudents.filter((st) => {
    if (filterClass !== 'All' && st.class_name !== filterClass) return false;
    if (studentQuery.trim()) {
      const q = studentQuery.trim().toLowerCase();
      return (
        st.student_name.toLowerCase().includes(q) ||
        st.roll_no.toLowerCase().includes(q) ||
        st.class_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const availableClasses =
    isAdmin || permissions?.viewAllClasses || !user?.assignedClasses?.length || user.assignedClasses.includes('All')
      ? CLASS_OPTIONS.filter((c) => c !== 'All')
      : user.assignedClasses;

  const absentIdsToday = new Set(absentees.map((a) => a.student_id));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>03 • Zero-Hassle Absent-Only Attendance</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Sirf Absent Students Bharo — Auto Parent Alert
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Roj-roj sabki attendance lagane ki zaroorat nahi. Teacher sirf jo bache aaj absent hain unhe select kare ya Roll No daale — parents ko message automatically chala jayega.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div>
            <label htmlFor="att-global-date" className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Date
            </label>
            <input
              id="att-global-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs w-fit">
        <button
          type="button"
          onClick={() => setMode('absent-only')}
          className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
            mode === 'absent-only'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          ⚡ Quick Absent Entry (Recommended)
        </button>
        <button
          type="button"
          onClick={() => setMode('full-roll')}
          className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
            mode === 'full-roll'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          📋 Full Class Roll Call (Optional)
        </button>
      </div>

      {holidayInfo?.isHoliday && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <CalendarOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-extrabold">
                School Holiday Active ({date}): {holidayInfo.reason}
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                Chhuti wale din kisi bhi bache ke parents ko absentee message nahi bheja jayega.
              </p>
            </div>
          </div>
          {onOpenHolidays && (
            <button
              type="button"
              onClick={onOpenHolidays}
              className="rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              Manage Holiday Calendar →
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {mode === 'absent-only' ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Quick Absent Entry Form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="mb-4 flex items-center gap-2">
              <UserX className="h-5 w-5 text-red-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Enter Today’s Absent Students Only
              </h2>
            </div>

            <form onSubmit={handleMarkAbsentSubmit} className="space-y-5">
              {/* Method A: Type Roll Numbers directly */}
              <div>
                <label htmlFor="absent-rolls" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Option 1: Type Absent Roll Number(s)
                </label>
                <input
                  id="absent-rolls"
                  type="text"
                  placeholder="e.g. 1042, 1045 (comma ya space se alag likhein)"
                  value={rollNumbersText}
                  onChange={(e) => setRollNumbersText(e.target.value)}
                  className="svn-input font-mono"
                />
              </div>

              {/* Method B: Quick Tap Students */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-slate-600">
                    Option 2: Tap Absent Students ({selectedIds.length} selected)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Filter students by class"
                      value={filterClass}
                      onChange={(e) => setFilterClass(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {CLASS_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c === 'All' ? 'All Classes' : c}
                        </option>
                      ))}
                    </select>
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Search student name or roll no"
                        placeholder="Search..."
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        className="w-36 rounded-lg border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                  {filteredStudents.map((st) => {
                    const checked = selectedIds.includes(st.id);
                    const alreadyAbsent = absentIdsToday.has(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => toggleStudentSelection(st.id)}
                        aria-pressed={checked}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          checked
                            ? 'border-red-500 bg-red-50 text-red-900 ring-1 ring-red-400'
                            : alreadyAbsent
                              ? 'border-amber-300 bg-amber-50/70 text-slate-800'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold">{st.student_name}</div>
                          <div className="text-[11px] text-slate-500">
                            Roll {st.roll_no} • {st.class_name}-{st.section}
                          </div>
                        </div>
                        <span
                          className={`ml-2 shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                            checked
                              ? 'bg-red-600 text-white'
                              : alreadyAbsent
                                ? 'bg-amber-200 text-amber-900'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {checked ? 'ABSENT' : alreadyAbsent ? 'Already A' : 'Select'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Reason */}
              <div>
                <label htmlFor="absent-reason" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Optional Note / Reason (Parent message me add hoga)
                </label>
                <input
                  id="absent-reason"
                  type="text"
                  placeholder="e.g. No prior leave application / Half-day check"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="svn-input"
                />
              </div>

              <button
                type="submit"
                disabled={submittingAbsent || holidayInfo?.isHoliday || !canMark}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {!canMark
                    ? 'Attendance Marking Disabled by Admin'
                    : holidayInfo?.isHoliday
                      ? `Holiday (${holidayInfo.title}) — Absent Alerts Paused`
                      : submittingAbsent
                        ? 'Saving & Sending WhatsApp...'
                        : canSendWhatsapp
                          ? 'Mark Absent & Auto-Send Parent WhatsApp'
                          : 'Save Absent Attendance (WhatsApp Disabled by Admin)'}
                </span>
              </button>
            </form>
          </section>

          {/* Right: Parent Phone Alert Preview */}
          <aside className="flex flex-col items-center justify-start rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Automatic Parent WhatsApp Alert
            </p>
            <WhatsAppPhonePreview
              log={latestWaLog}
              emptyHint="Sirf absent bache ka Roll No daalein ya select karein aur submit karein — parent ke WhatsApp par message turant dikhega."
            />
          </aside>
        </div>
      ) : (
        /* Optional Full Class Roll Call Mode */
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <label htmlFor="roll-class-select" className="text-xs font-bold uppercase text-slate-500">
                  Class
                </label>
                <select
                  id="roll-class-select"
                  value={rollClass}
                  onChange={(e) => setRollClass(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900"
                >
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}-A
                    </option>
                  ))}
                </select>
              </div>
              {canMark && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveFullRoll}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </button>
                  {canSendWhatsapp && (
                    <button
                      type="button"
                      onClick={handleTriggerFullRollAlerts}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800"
                    >
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Alert Absentees</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading class roster...</p>
            ) : rollStudents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No students enrolled in {rollClass}.</p>
            ) : (
              <ul className="space-y-2.5">
                {rollStudents.map((st) => {
                  const isAbsent = st.status === 'A';
                  return (
                    <li
                      key={st.studentId}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                        isAbsent ? 'border-red-200 bg-red-50/70' : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-slate-200 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                            {st.rollNo}
                          </span>
                          <span className="font-bold text-slate-900">{st.studentName}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {st.parentName} ({st.parentWhatsapp})
                          {st.alertSent && <span className="ml-2 font-semibold text-emerald-700">• Alert Sent ✓</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setStudentMark(st.studentId, 'P')}
                          className={`h-9 w-10 rounded-lg text-xs font-extrabold ${
                            !isAbsent ? 'bg-emerald-600 text-white' : 'border border-slate-300 bg-white text-slate-600'
                          }`}
                        >
                          P
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudentMark(st.studentId, 'A')}
                          className={`h-9 w-10 rounded-lg text-xs font-extrabold ${
                            isAbsent ? 'bg-red-600 text-white' : 'border border-slate-300 bg-white text-slate-600'
                          }`}
                        >
                          A
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="flex flex-col items-center justify-start rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Parent Phone Alert Preview
            </p>
            <WhatsAppPhonePreview log={latestWaLog} />
          </aside>
        </div>
      )}

      {/* Today's Absentees Ledger across all classes */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Absentees on {date} ({absentees.length})
          </h2>
          <span className="text-xs text-slate-500">Baaki sabhi students Present hain</span>
        </div>

        <div tabIndex={0} role="region" aria-label="Absentees list" className="table-wrapper">
          <table className="svn-table">
            <thead>
              <tr>
                <th>Roll No</th>
                <th>Student & Class</th>
                <th>Parent & WhatsApp</th>
                <th>Note</th>
                <th>Alert Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {absentees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    No absentees marked for {date}. All students are Present ✓
                  </td>
                </tr>
              ) : (
                absentees.map((item) => (
                  <tr key={item.attendance_id}>
                    <th className="font-mono text-red-700">{item.roll_no}</th>
                    <td data-label="Student">
                      <div className="font-bold text-slate-900">{item.student_name}</div>
                      <div className="text-xs text-slate-500">
                        {item.class_name}-{item.section}
                      </div>
                    </td>
                    <td data-label="Parent">
                      <div>{item.parent_name}</div>
                      <div className="text-xs text-slate-500">{item.parent_whatsapp}</div>
                    </td>
                    <td data-label="Note" className="text-xs text-slate-600">
                      {item.reason || '—'}
                    </td>
                    <td data-label="Alert Status">
                      {item.alert_sent ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                          Sent ✓
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          Pending
                        </span>
                      )}
                    </td>
                    <td data-label="Actions">
                      <div className="flex flex-wrap gap-1.5">
                        <a
                          href={item.waMeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WA</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleUndoPresent(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mark Present</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
