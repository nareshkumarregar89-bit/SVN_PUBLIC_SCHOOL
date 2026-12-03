import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  IndianRupee,
  KeyRound,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';

const CLASSES = [
  'All',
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

const EMPTY_FORM = {
  studentName: '',
  rollNo: '',
  className: 'Class 5',
  section: 'A',
  parentName: '',
  parentWhatsapp: '',
  monthlyFee: '2500',
  parentUsername: '',
  parentPassword: '',
  sendCredentialsWhatsapp: false,
  createInitialFee: true,
  billingMonth: 'December 2026',
  dueDate: '2026-12-10',
};

export default function StudentsModule({ role = 'admin', permissions = {}, onDataChanged, onNavigateFees }) {
  const isAdmin = role === 'admin';
  const canModify = isAdmin || (role === 'teacher' && permissions?.addEditStudents);
  const canViewFees = isAdmin || (role === 'teacher' && permissions?.viewFees);

  const [students, setStudents] = useState([]);
  const [filterClass, setFilterClass] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showParentPw, setShowParentPw] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const rows = await api.getStudents({
        className: filterClass,
        search,
      });
      setStudents(rows);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [filterClass]);

  const openAddModal = () => {
    setEditingStudent(null);
    setForm(EMPTY_FORM);
    setShowParentPw(true);
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (st) => {
    setEditingStudent(st);
    setForm({
      studentName: st.student_name,
      rollNo: st.roll_no,
      className: st.class_name,
      section: st.section,
      parentName: st.parent_name,
      parentWhatsapp: st.parent_whatsapp,
      monthlyFee: String(st.monthly_fee),
      parentUsername: st.parent_username || '',
      parentPassword: '',
      sendCredentialsWhatsapp: false,
      createInitialFee: false,
      billingMonth: 'December 2026',
      dueDate: '2026-12-10',
    });
    setShowParentPw(true);
    setError('');
    setModalOpen(true);
  };

  const handleAutoGenerateCredentials = () => {
    const baseName = (form.parentName || form.studentName || 'parent')
      .trim()
      .toLowerCase()
      .split(/\s+/)[0]
      .replace(/[^a-z0-9]/g, '');
    const rollSuffix = (form.rollNo || '').trim().replace(/[^a-zA-Z0-9]/g, '') || Math.floor(100 + Math.random() * 900);
    const generatedUser = `${baseName || 'parent'}${rollSuffix}`;
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const generatedPass = `svn@${randomDigits}`;
    setForm((p) => ({
      ...p,
      parentUsername: p.parentUsername.trim() || generatedUser,
      parentPassword: generatedPass,
    }));
    setShowParentPw(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingStudent) {
        const res = await api.updateStudent(editingStudent.id, {
          rollNo: isAdmin ? form.rollNo : undefined,
          studentName: form.studentName,
          className: form.className,
          section: form.section,
          parentName: form.parentName,
          parentWhatsapp: form.parentWhatsapp,
          monthlyFee: isAdmin ? Number(form.monthlyFee) : undefined,
          parentUsername: isAdmin ? form.parentUsername : undefined,
          parentPassword: isAdmin && form.parentPassword.trim() ? form.parentPassword.trim() : undefined,
          sendCredentialsWhatsapp: isAdmin ? form.sendCredentialsWhatsapp : false,
        });
        setBanner(
          `Updated student record for ${form.studentName}${
            res?.whatsappLog ? ' & sent login details on WhatsApp' : ''
          }.`
        );
      } else {
        const res = await api.createStudent({
          studentName: form.studentName,
          rollNo: form.rollNo,
          className: form.className,
          section: form.section,
          parentName: form.parentName,
          parentWhatsapp: form.parentWhatsapp,
          monthlyFee: Number(form.monthlyFee),
          parentUsername: isAdmin ? form.parentUsername : '',
          parentPassword: isAdmin ? form.parentPassword : '',
          sendCredentialsWhatsapp: isAdmin ? form.sendCredentialsWhatsapp : false,
          createInitialFee: isAdmin ? form.createInitialFee : false,
          billingMonth: form.billingMonth,
          dueDate: form.dueDate,
        });
        setBanner(
          `Added ${res.student.student_name} (Roll ${res.student.roll_no})${
            res.invoice ? ` + created ${form.billingMonth} fee invoice (₹${res.invoice.amount})` : ''
          }${res.whatsappLog ? ' + sent parent login details on WhatsApp' : ''}.`
        );
      }
      setModalOpen(false);
      await loadStudents();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (st) => {
    if (!window.confirm(`Remove ${st.student_name} (Roll ${st.roll_no}) from the school directory?`)) return;
    await api.deleteStudent(st.id);
    setBanner(`Removed ${st.student_name} from students directory.`);
    await loadStudents();
    onDataChanged?.();
  };

  const buildDirectWaLink = (st) => {
    const digits = String(st.parent_whatsapp || '').replace(/\D/g, '');
    const waDigits = digits.length === 10 ? `91${digits}` : digits;
    const text = `Namaste ${st.parent_name}! SVN Public School ki taraf se ${st.student_name} (${st.class_name}-${st.section}, Roll ${st.roll_no}) ke liye message.`;
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Students Directory</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Manage Students & Parent WhatsApp Contacts
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Add new students, set each student’s monthly fee, or message parents directly on WhatsApp.
          </p>
        </div>

        {canModify && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Add New Student</span>
          </button>
        )}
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

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <label htmlFor="student-class-filter" className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Class
          </label>
          <select
            id="student-class-filter"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
          >
            {CLASSES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Classes' : c}
              </option>
            ))}
          </select>
        </div>

        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadStudents();
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="student-search" className="sr-only">
              Search students
            </label>
            <input
              id="student-search"
              type="search"
              placeholder="Name, roll no, or phone..."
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

      {/* Students Table */}
      <div tabIndex={0} role="region" aria-label="Enrolled Students" className="table-wrapper">
        <table className="svn-table">
          <thead>
            <tr>
              <th>Roll No</th>
              <th>Student</th>
              <th>Class</th>
              <th>Parent & WhatsApp</th>
              <th>Monthly Fee</th>
              <th>Pending Due</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  Loading students...
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  No students found. Click “Add New Student” to add one.
                </td>
              </tr>
            ) : (
              students.map((st) => (
                <tr key={st.id}>
                  <th className="font-mono text-blue-700">{st.roll_no}</th>
                  <td data-label="Student">
                    <div className="font-bold text-slate-900">{st.student_name}</div>
                    <div className="text-xs text-slate-500">{st.admission_no}</div>
                  </td>
                  <td data-label="Class">
                    {st.class_name}-{st.section}
                  </td>
                  <td data-label="Parent & WhatsApp">
                    <div className="font-medium text-slate-800">{st.parent_name}</div>
                    <div className="text-xs text-slate-500">{st.parent_whatsapp}</div>
                    {isAdmin && (
                      <div className="mt-1">
                        {st.has_parent_password ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-800">
                            <KeyRound className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{st.parent_username || 'Mobile Login'} ✓</span>
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            No login password
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td data-label="Monthly Fee" className="font-semibold text-slate-900">
                    ₹{Number(st.monthly_fee).toLocaleString('en-IN')}
                  </td>
                  <td data-label="Pending Due">
                    {st.pending_invoices > 0 ? (
                      <button
                        type="button"
                        onClick={onNavigateFees}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 hover:bg-amber-200"
                      >
                        ₹{Number(st.pending_amount).toLocaleString('en-IN')} ({st.pending_invoices})
                      </button>
                    ) : (
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        All Clear ✓
                      </span>
                    )}
                  </td>
                  <td data-label="Actions">
                    <div className="flex flex-wrap gap-1.5">
                      <a
                        href={buildDirectWaLink(st)}
                        target="_blank"
                        rel="noreferrer"
                        title="Open real WhatsApp chat with parent"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                      {canViewFees && (
                        <button
                          type="button"
                          onClick={onNavigateFees}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
                        >
                          <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Fee</span>
                        </button>
                      )}
                      {canModify && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            aria-label={`Edit ${st.student_name}`}
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(st)}
                            aria-label={`Delete ${st.student_name}`}
                            className="inline-flex items-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Student Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        titleId="student-modal-title"
        title={editingStudent ? `Edit Student: ${editingStudent.student_name}` : 'Add New Student'}
        subtitle={
          editingStudent
            ? `Roll No ${editingStudent.roll_no} • ${editingStudent.admission_no}`
            : 'Add student details and optionally generate their first fee invoice.'
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="st-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Student Name *
              </label>
              <input
                id="st-name"
                type="text"
                required
                placeholder="e.g. Aarav Sharma"
                value={form.studentName}
                onChange={(e) => setForm((p) => ({ ...p, studentName: e.target.value }))}
                className="svn-input"
              />
            </div>

            {(!editingStudent || isAdmin) && (
              <div>
                <label htmlFor="st-roll" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Roll No {editingStudent ? '' : '(Auto if blank)'}
                </label>
                <input
                  id="st-roll"
                  type="text"
                  inputMode="numeric"
                  placeholder="Auto-generated"
                  value={form.rollNo}
                  onChange={(e) => setForm((p) => ({ ...p, rollNo: e.target.value }))}
                  className="svn-input font-mono"
                />
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="st-class" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Class *
              </label>
              <select
                id="st-class"
                value={form.className}
                onChange={(e) => setForm((p) => ({ ...p, className: e.target.value }))}
                className="svn-input"
              >
                {CLASSES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="st-section" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Section
              </label>
              <input
                id="st-section"
                type="text"
                maxLength={2}
                value={form.section}
                onChange={(e) => setForm((p) => ({ ...p, section: e.target.value.toUpperCase() }))}
                className="svn-input"
              />
            </div>

            <div>
              <label htmlFor="st-fee" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Monthly Fee (₹) *
              </label>
              <input
                id="st-fee"
                type="number"
                min="0"
                required
                value={form.monthlyFee}
                onChange={(e) => setForm((p) => ({ ...p, monthlyFee: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="st-parent" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Parent Name *
              </label>
              <input
                id="st-parent"
                type="text"
                required
                placeholder="e.g. Vivek Sharma"
                value={form.parentName}
                onChange={(e) => setForm((p) => ({ ...p, parentName: e.target.value }))}
                className="svn-input"
              />
            </div>

            <div>
              <label htmlFor="st-wa" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Parent WhatsApp *
              </label>
              <input
                id="st-wa"
                type="tel"
                required
                placeholder="+91 98765 43210"
                value={form.parentWhatsapp}
                onChange={(e) => setForm((p) => ({ ...p, parentWhatsapp: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span className="text-xs font-extrabold uppercase tracking-wide text-blue-900">
                    Parent Portal Login Credentials
                  </span>
                  {editingStudent?.has_parent_password ? (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      Password Set ✓
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Not Set Yet
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAutoGenerateCredentials}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-50"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>Auto-Generate</span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="st-parent-username" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Parent Username
                  </label>
                  <input
                    id="st-parent-username"
                    name="parentUsername"
                    type="text"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="e.g. rameshwar1103"
                    value={form.parentUsername}
                    onChange={(e) => setForm((p) => ({ ...p, parentUsername: e.target.value }))}
                    className="svn-input font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="st-parent-password" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    {editingStudent?.has_parent_password ? 'New Password (optional)' : 'Parent Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="st-parent-password"
                      name="parentPassword"
                      type={showParentPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={form.parentPassword.trim() ? 6 : undefined}
                      placeholder={
                        editingStudent?.has_parent_password
                          ? 'Leave blank to keep existing'
                          : 'Min 6 chars (e.g. Regar@1103)'
                      }
                      value={form.parentPassword}
                      onChange={(e) => setForm((p) => ({ ...p, parentPassword: e.target.value }))}
                      className="svn-input pr-11 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowParentPw((v) => !v)}
                      aria-pressed={showParentPw}
                      aria-label={showParentPw ? 'Hide parent password' : 'Show parent password'}
                      className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      {showParentPw ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.sendCredentialsWhatsapp}
                  onChange={(e) => setForm((p) => ({ ...p, sendCredentialsWhatsapp: e.target.checked }))}
                  className="h-4 w-4 accent-blue-700"
                />
                <span>Send login Username & Password to Parent on WhatsApp</span>
              </label>

              <p className="text-[11px] leading-relaxed text-slate-600">
                Only this parent can sign in with this Username (or their registered WhatsApp number) + Password — nobody can view their child’s data by Roll No. Parents can reset a forgotten password using OTP on their registered mobile number.
              </p>
            </div>
          )}

          {!editingStudent && isAdmin && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={form.createInitialFee}
                  onChange={(e) => setForm((p) => ({ ...p, createInitialFee: e.target.checked }))}
                  className="h-4 w-4 accent-blue-700"
                />
                <span>Also generate first pending fee invoice right now</span>
              </label>

              {form.createInitialFee && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="st-bill-month" className="mb-1 block text-xs font-semibold text-slate-600">
                      Fee Month / Label
                    </label>
                    <input
                      id="st-bill-month"
                      type="text"
                      value={form.billingMonth}
                      onChange={(e) => setForm((p) => ({ ...p, billingMonth: e.target.value }))}
                      className="svn-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-due-date" className="mb-1 block text-xs font-semibold text-slate-600">
                      Due Date
                    </label>
                    <input
                      id="st-due-date"
                      type="date"
                      value={form.dueDate}
                      onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                      className="svn-input"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Add Student'}</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
