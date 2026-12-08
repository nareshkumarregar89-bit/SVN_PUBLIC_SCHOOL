import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Edit3, Send, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';
import { WhatsAppPhonePreview } from './WhatsAppPhonePreview';

const CLASSES = [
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

export default function AdmissionModule({ role = 'guest', permissions = {}, admissionsOpen = true, onDataChanged }) {
  const canViewLedger = role === 'admin' || (role === 'teacher' && permissions?.viewAdmissions);
  const isAdmin = role === 'admin';

  const [admissions, setAdmissions] = useState([]);
  const [form, setForm] = useState({
    studentName: '',
    className: 'Class 5',
    parentName: '',
    parentWhatsapp: '',
    dob: '',
    previousSchool: '',
  });
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [latestResult, setLatestResult] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAdmissions = async () => {
    if (!canViewLedger) return;
    try {
      const rows = await api.getAdmissions();
      setAdmissions(rows);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAdmissions();
  }, [canViewLedger]);

  const validateField = (name, value) => {
    if (name === 'studentName' && !value.trim()) return 'Please enter the student full name.';
    if (name === 'parentName' && !value.trim()) return 'Please enter the parent or guardian name.';
    if (name === 'parentWhatsapp') {
      const digits = value.replace(/\D/g, '');
      if (digits.length < 10) return 'Enter a valid 10-digit WhatsApp mobile number.';
    }
    return '';
  };

  const errors = {
    studentName: touched.studentName ? validateField('studentName', form.studentName) : '',
    parentName: touched.parentName ? validateField('parentName', form.parentName) : '',
    parentWhatsapp: touched.parentWhatsapp ? validateField('parentWhatsapp', form.parentWhatsapp) : '',
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError('');
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ studentName: true, parentName: true, parentWhatsapp: true });

    const invalid =
      validateField('studentName', form.studentName) ||
      validateField('parentName', form.parentName) ||
      validateField('parentWhatsapp', form.parentWhatsapp);

    if (invalid) {
      const firstInvalidId = validateField('studentName', form.studentName)
        ? 'adm-student-name'
        : validateField('parentName', form.parentName)
          ? 'adm-parent-name'
          : 'adm-whatsapp';
      document.getElementById(firstInvalidId)?.focus();
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const result = await api.submitAdmission(form);
      setLatestResult(result);
      setForm({
        studentName: '',
        className: 'Class 5',
        parentName: '',
        parentWhatsapp: '',
        dob: '',
        previousSchool: '',
      });
      setTouched({});
      await loadAdmissions();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      const res = await api.updateAdmissionStatus(id, status);
      if (res.whatsappLog) {
        setLatestResult((prev) => ({
          admission: res.admission,
          whatsappLog: res.whatsappLog,
          ...(prev ? {} : {}),
        }));
      }
      await loadAdmissions();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEnroll = async (item) => {
    setError('');
    try {
      const res = await api.enrollAdmission(item.id, { monthlyFee: 2500 });
      if (res.whatsappLog) {
        setLatestResult({ admission: { ...item, status: 'Enrolled' }, whatsappLog: res.whatsappLog });
      }
      await loadAdmissions();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const openEditAdmission = (item) => {
    setEditingItem(item);
    setEditForm({
      studentName: item.student_name,
      className: item.class_name,
      parentName: item.parent_name,
      parentWhatsapp: item.parent_whatsapp,
      dob: item.dob || '',
      previousSchool: item.previous_school || '',
      status: item.status,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      await api.updateAdmission(editingItem.id, editForm);
      setEditingItem(null);
      await loadAdmissions();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteAdmission = async (item) => {
    if (!window.confirm(`Delete admission application ${item.application_no} (${item.student_name})?`)) return;
    await api.deleteAdmission(item.id);
    await loadAdmissions();
    onDataChanged?.();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>01 • Automated Admissions</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Online Admission Form (2026–27)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Parents submit online and immediately receive an Application Number & confirmation on WhatsApp.
          </p>
        </div>
      </div>

      {!admissionsOpen && !isAdmin ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm font-medium text-amber-900">
          Online admissions are currently closed by School Admin. Please contact the school office for details.
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Form Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <h2 id="admission-form-heading" className="font-display text-lg font-bold text-slate-900">
            New Student Application
          </h2>

          {latestResult?.admission && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  Admission Form Submitted! Application No: {latestResult.admission.application_no}
                </p>
                <p className="mt-0.5 text-emerald-800">
                  Instant WhatsApp confirmation dispatched to {latestResult.admission.parent_whatsapp}.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <form aria-labelledby="admission-form-heading" onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-student-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Student Name <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="adm-student-name"
                  name="studentName"
                  type="text"
                  required
                  autocomplete="name"
                  placeholder="e.g. Aarav Sharma"
                  value={form.studentName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={errors.studentName ? 'true' : undefined}
                  aria-describedby={errors.studentName ? 'adm-student-err' : undefined}
                  className="svn-input"
                />
                {errors.studentName && (
                  <p id="adm-student-err" className="mt-1 text-xs font-medium text-red-600">
                    {errors.studentName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="adm-class" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Applying for Class <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <select
                  id="adm-class"
                  name="className"
                  value={form.className}
                  onChange={handleChange}
                  className="svn-input"
                >
                  {CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-parent-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Parent / Guardian Name <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="adm-parent-name"
                  name="parentName"
                  type="text"
                  required
                  placeholder="e.g. Vivek Sharma"
                  value={form.parentName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={errors.parentName ? 'true' : undefined}
                  aria-describedby={errors.parentName ? 'adm-parent-err' : undefined}
                  className="svn-input"
                />
                {errors.parentName && (
                  <p id="adm-parent-err" className="mt-1 text-xs font-medium text-red-600">
                    {errors.parentName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="adm-whatsapp" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Parent WhatsApp Number <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="adm-whatsapp"
                  name="parentWhatsapp"
                  type="tel"
                  inputMode="tel"
                  autocomplete="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={form.parentWhatsapp}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={errors.parentWhatsapp ? 'true' : undefined}
                  aria-describedby={errors.parentWhatsapp ? 'adm-wa-err' : 'adm-wa-hint'}
                  className="svn-input"
                />
                <p id="adm-wa-hint" className="mt-1 text-xs text-slate-500">
                  Instant confirmation & Application No will be sent here.
                </p>
                {errors.parentWhatsapp && (
                  <p id="adm-wa-err" className="mt-1 text-xs font-medium text-red-600">
                    {errors.parentWhatsapp}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-dob" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Date of Birth
                </label>
                <input
                  id="adm-dob"
                  name="dob"
                  type="date"
                  value={form.dob}
                  onChange={handleChange}
                  className="svn-input"
                />
              </div>

              <div>
                <label htmlFor="adm-prev-school" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Previous School (Optional)
                </label>
                <input
                  id="adm-prev-school"
                  name="previousSchool"
                  type="text"
                  placeholder="Optional"
                  value={form.previousSchool}
                  onChange={handleChange}
                  className="svn-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Submitting & Sending WhatsApp...' : 'Submit Admission Form'}</span>
            </button>
          </form>
        </section>

        {/* Live WhatsApp Phone Preview */}
        <aside className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Instant Parent WhatsApp Preview</span>
          </div>
          <WhatsAppPhonePreview
            log={latestResult?.whatsappLog}
            emptyHint="Fill & submit the admission form on the left to watch SVN Public School auto-send the Application Number on WhatsApp."
          />
        </aside>
        </div>
      )}

      {/* Applications Ledger (Admin & Permitted Staff Only) */}
      {canViewLedger && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Admission Applications ({admissions.length})
          </h2>
          <div tabIndex={0} role="region" aria-label="Admission Applications" className="table-wrapper">
            <table className="svn-table">
              <thead>
                <tr>
                  <th>App No</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Parent & WhatsApp</th>
                  <th>Status</th>
                  {isAdmin && <th>Office Action</th>}
                </tr>
              </thead>
              <tbody>
                {admissions.map((item) => (
                  <tr key={item.id}>
                    <th className="font-mono text-blue-700">{item.application_no}</th>
                    <td data-label="Student" className="font-semibold text-slate-900">
                      {item.student_name}
                    </td>
                    <td data-label="Class">{item.class_name}</td>
                    <td data-label="Parent">
                      <div>{item.parent_name}</div>
                      <div className="text-xs text-slate-500">{item.parent_whatsapp}</div>
                    </td>
                    <td data-label="Status">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          item.status === 'Enrolled'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.status === 'Verified'
                              ? 'bg-blue-100 text-blue-800'
                              : item.status === 'Rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td data-label="Office Action">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Update status for ${item.student_name}`}
                            value={item.status}
                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            <option value="Submitted">Submitted</option>
                            <option value="Verified">Verified</option>
                            <option value="Enrolled">Enrolled</option>
                            <option value="Rejected">Rejected</option>
                          </select>
                          {item.status !== 'Enrolled' && (
                            <button
                              type="button"
                              onClick={() => handleEnroll(item)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              Enroll Now
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditAdmission(item)}
                            aria-label={`Edit ${item.student_name}`}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAdmission(item)}
                            aria-label={`Delete ${item.student_name}`}
                            className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Admin Edit Admission Modal */}
      <ModalDialog
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        titleId="edit-adm-title"
        title={editingItem ? `Edit Application ${editingItem.application_no}` : 'Edit Application'}
      >
        {editingItem && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Student Name</label>
                <input
                  type="text"
                  required
                  value={editForm.studentName || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, studentName: e.target.value }))}
                  className="svn-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Class</label>
                <select
                  value={editForm.className || 'Class 5'}
                  onChange={(e) => setEditForm((p) => ({ ...p, className: e.target.value }))}
                  className="svn-input"
                >
                  {CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Parent Name</label>
                <input
                  type="text"
                  required
                  value={editForm.parentName || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, parentName: e.target.value }))}
                  className="svn-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Parent WhatsApp</label>
                <input
                  type="tel"
                  required
                  value={editForm.parentWhatsapp || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, parentWhatsapp: e.target.value }))}
                  className="svn-input"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingEdit}
              className="min-h-11 w-full rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {savingEdit ? 'Saving...' : 'Save Application Changes'}
            </button>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
