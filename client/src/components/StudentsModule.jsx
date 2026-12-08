import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Home,
  IndianRupee,
  KeyRound,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';

const CLASSES = [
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

const EMPTY_FORM = {
  srNo: '',
  studentName: '',
  rollNo: '',
  gender: 'Boy',
  dob: '',
  className: 'Class 1',
  section: 'NA',
  category: 'OBC',
  caste: '',
  admissionDate: '',
  fatherName: '',
  fatherMobile: '',
  fatherOccupation: '',
  motherName: '',
  motherMobile: '',
  motherOccupation: '',
  parentName: '',
  parentWhatsapp: '',
  email: '',
  address: 'SURAS',
  city: 'BHILWARA',
  monthlyFee: '2500',
  parentUsername: '',
  parentPassword: '',
  sendCredentialsWhatsapp: false,
  createInitialFee: false,
  billingMonth: 'December 2026',
  dueDate: '2026-12-10',
};

function formatDisplayDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function StudentsModule({ role = 'admin', permissions = {}, onDataChanged, onNavigateFees }) {
  const isAdmin = role === 'admin';
  const canModify = isAdmin || (role === 'teacher' && permissions?.addEditStudents);
  const canViewFees = isAdmin || (role === 'teacher' && permissions?.viewFees);

  const [students, setStudents] = useState([]);
  const [filterClass, setFilterClass] = useState('All');
  const [filterGender, setFilterGender] = useState('All');
  const [filterCategory, setFilterCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const [profileStudent, setProfileStudent] = useState(null);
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
        gender: filterGender,
        category: filterCategory,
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
  }, [filterClass, filterGender, filterCategory]);

  const stats = useMemo(() => {
    const boys = students.filter((s) => String(s.gender).toLowerCase() === 'boy').length;
    const girls = students.filter((s) => String(s.gender).toLowerCase() === 'girl').length;
    const classes = new Set(students.map((s) => s.class_name)).size;
    const obc = students.filter((s) => String(s.category).toUpperCase() === 'OBC').length;
    const sc = students.filter((s) => String(s.category).toUpperCase() === 'SC').length;
    const gen = students.filter((s) => String(s.category).toUpperCase() === 'GENERAL').length;
    return { total: students.length, boys, girls, classes, obc, sc, gen };
  }, [students]);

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
      srNo: st.sr_no || st.admission_no || '',
      studentName: st.student_name || '',
      rollNo: st.roll_no || '',
      gender: st.gender || 'Boy',
      dob: st.dob || '',
      className: st.class_name || 'Class 1',
      section: st.section || 'NA',
      category: st.category || 'OBC',
      caste: st.caste || '',
      admissionDate: st.admission_date || '',
      fatherName: st.father_name || st.parent_name || '',
      fatherMobile: st.father_mobile || st.parent_whatsapp || '',
      fatherOccupation: st.father_occupation || '',
      motherName: st.mother_name || '',
      motherMobile: st.mother_mobile || '',
      motherOccupation: st.mother_occupation || '',
      parentName: st.parent_name || '',
      parentWhatsapp: st.parent_whatsapp || '',
      email: st.email || '',
      address: st.address || '',
      city: st.city || '',
      monthlyFee: String(st.monthly_fee ?? 2500),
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
    const baseName = (form.fatherName || form.parentName || form.studentName || 'parent')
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
      const resolvedParentName = (form.fatherName || form.parentName || form.motherName || '').trim();
      const resolvedWhatsapp = (form.parentWhatsapp || form.fatherMobile || form.motherMobile || '').trim();

      const payload = {
        srNo: form.srNo,
        rollNo: isAdmin ? form.rollNo : undefined,
        studentName: form.studentName,
        gender: form.gender,
        dob: form.dob,
        className: form.className,
        section: form.section,
        category: form.category,
        caste: form.caste,
        admissionDate: form.admissionDate,
        fatherName: form.fatherName,
        fatherMobile: form.fatherMobile,
        fatherOccupation: form.fatherOccupation,
        motherName: form.motherName,
        motherMobile: form.motherMobile,
        motherOccupation: form.motherOccupation,
        contactNo: resolvedWhatsapp,
        email: form.email,
        address: form.address,
        city: form.city,
        parentName: resolvedParentName,
        parentWhatsapp: resolvedWhatsapp,
        monthlyFee: isAdmin ? Number(form.monthlyFee) : undefined,
        parentUsername: isAdmin ? form.parentUsername : undefined,
        parentPassword: isAdmin && form.parentPassword.trim() ? form.parentPassword.trim() : undefined,
        sendCredentialsWhatsapp: isAdmin ? form.sendCredentialsWhatsapp : false,
      };

      if (editingStudent) {
        const res = await api.updateStudent(editingStudent.id, payload);
        setBanner(
          `Updated student record for ${form.studentName}${
            res?.whatsappLog ? ' & sent login details on WhatsApp' : ''
          }.`
        );
      } else {
        const res = await api.createStudent({
          ...payload,
          rollNo: form.rollNo,
          monthlyFee: Number(form.monthlyFee),
          parentUsername: isAdmin ? form.parentUsername : '',
          parentPassword: isAdmin ? form.parentPassword : '',
          createInitialFee: isAdmin ? form.createInitialFee : false,
          billingMonth: form.billingMonth,
          dueDate: form.dueDate,
        });
        setBanner(
          `Added ${res.student.student_name} (Roll ${res.student.roll_no})${
            res.whatsappLog ? ' + sent parent login details on WhatsApp' : ''
          }.`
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
    if (profileStudent?.id === st.id) setProfileStudent(null);
    await loadStudents();
    onDataChanged?.();
  };

  const buildDirectWaLink = (st) => {
    const digits = String(st.parent_whatsapp || st.father_mobile || '').replace(/\D/g, '');
    const waDigits = digits.length === 10 ? `91${digits}` : digits;
    const text = `Namaste ${st.father_name || st.parent_name}! SVN Public School Suras ki taraf se ${st.student_name} (${st.class_name}, Roll ${st.roll_no}) ke liye message.`;
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
  };

  const handleExportCsv = () => {
    if (!students.length) return;
    const headers = [
      'SR No',
      'Roll No',
      'Student Name',
      'Gender',
      'DOB',
      'Class',
      'Section',
      'Category',
      'Caste',
      'Father Name',
      'Father Mobile',
      'Father Occupation',
      'Mother Name',
      'Mother Mobile',
      'Mother Occupation',
      'Parent WhatsApp',
      'Email',
      'Address',
      'City',
      'Admission Date',
    ];
    const safeCell = (val) => {
      let s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = students.map((st) =>
      [
        st.sr_no || st.admission_no,
        st.roll_no,
        st.student_name,
        st.gender,
        st.dob,
        st.class_name,
        st.section,
        st.category,
        st.caste,
        st.father_name || st.parent_name,
        st.father_mobile,
        st.father_occupation,
        st.mother_name,
        st.mother_mobile,
        st.mother_occupation,
        st.parent_whatsapp,
        st.email,
        st.address,
        st.city,
        st.admission_date,
      ]
        .map(safeCell)
        .join(',')
    );
    const csv = `\uFEFF${[headers.map(safeCell).join(','), ...rows].join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const today = new Date().toISOString().slice(0, 10);
    a.download = `SVN_Students_${filterClass === 'All' ? 'All' : filterClass.replace(/\s+/g, '_')}_${today}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBanner(`Exported ${students.length} student records to CSV (Excel-ready).`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Student MIS Directory</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Students, Family & Academic Records
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Complete SR No, Roll No, DOB, Category, Parent Details & Village records for SVN Public School, Suras.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || students.length === 0}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 shadow-xs hover:bg-emerald-100 disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Excel (CSV)</span>
          </button>

          {canModify && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add New Student</span>
            </button>
          )}
        </div>
      </div>

      {/* Live MIS Stats Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Showing Students</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">{stats.total}</p>
          <p className="text-xs text-slate-500">Across {stats.classes} classes</p>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">Boys / Girls</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-blue-950">
            {stats.boys} <span className="text-base font-semibold text-slate-400">/</span> {stats.girls}
          </p>
          <p className="text-xs text-blue-700">Gender distribution</p>
        </div>
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">Categories</p>
          <p className="mt-1 text-sm font-extrabold text-indigo-950">
            OBC: {stats.obc} • SC: {stats.sc} • GEN: {stats.gen}
          </p>
          <p className="mt-0.5 text-xs text-indigo-700">Social category summary</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">Campus Location</p>
          <p className="mt-1 font-display text-lg font-extrabold text-emerald-950">Suras, Bhilwara</p>
          <p className="text-xs text-emerald-700">Nursery to Class 5+ MIS</p>
        </div>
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

      {/* Class Quick-Filter Pills + Gender / Category / Search */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {CLASSES.slice(0, 10).map((c) => {
            const active = filterClass === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setFilterClass(c)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c === 'All' ? 'All Classes' : c}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="student-class-filter" className="text-xs font-bold uppercase text-slate-500">
                Class
              </label>
              <select
                id="student-class-filter"
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Classes' : c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="student-gender-filter" className="text-xs font-bold uppercase text-slate-500">
                Gender
              </label>
              <select
                id="student-gender-filter"
                value={filterGender}
                onChange={(e) => setFilterGender(e.target.value)}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
              >
                <option value="All">All</option>
                <option value="Boy">Boy</option>
                <option value="Girl">Girl</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="student-category-filter" className="text-xs font-bold uppercase text-slate-500">
                Category
              </label>
              <select
                id="student-category-filter"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
              >
                <option value="All">All</option>
                <option value="OBC">OBC</option>
                <option value="SC">SC</option>
                <option value="GENERAL">GENERAL</option>
              </select>
            </div>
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
                placeholder="Name, SR No, Roll, Father, Caste..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-9 w-56 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 sm:w-64"
              />
              <button
                type="submit"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Find</span>
              </button>
            </form>
          </search>
        </div>
      </div>

      {/* Students MIS Table */}
      <div tabIndex={0} role="region" aria-label="Enrolled Students" className="table-wrapper">
        <table className="svn-table">
          <thead>
            <tr>
              <th>Roll / SR No</th>
              <th>Student & DOB</th>
              <th>Class</th>
              <th>Category & Caste</th>
              <th>Parents & Contact</th>
              <th>Village / City</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  Loading students...
                </td>
              </tr>
            ) : students.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  No students matched your filters.
                </td>
              </tr>
            ) : (
              students.map((st) => (
                <tr key={st.id}>
                  <th className="whitespace-nowrap">
                    <div className="font-mono text-sm font-extrabold text-blue-700">#{st.roll_no}</div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      SR: {st.sr_no || st.admission_no}
                    </div>
                  </th>
                  <td data-label="Student & DOB">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900">{st.student_name}</span>
                      {st.gender && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            st.gender.toLowerCase() === 'girl'
                              ? 'bg-pink-100 text-pink-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {st.gender}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      DOB: {formatDisplayDate(st.dob)}
                    </div>
                  </td>
                  <td data-label="Class">
                    <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                      {st.class_name}
                      {st.section && st.section !== 'NA' ? `-${st.section}` : ''}
                    </span>
                    {st.admission_date && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        Adm: {formatDisplayDate(st.admission_date)}
                      </div>
                    )}
                  </td>
                  <td data-label="Category & Caste">
                    <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                      {st.category || '—'}
                    </span>
                    <div className="mt-0.5 text-xs font-medium text-slate-700">{st.caste || '—'}</div>
                  </td>
                  <td data-label="Parents & Contact">
                    <div className="text-xs font-bold text-slate-900">
                      F: {st.father_name || st.parent_name}
                      {st.father_occupation ? ` (${st.father_occupation})` : ''}
                    </div>
                    {st.mother_name && (
                      <div className="text-[11px] text-slate-600">
                        M: {st.mother_name}
                        {st.mother_occupation ? ` (${st.mother_occupation})` : ''}
                      </div>
                    )}
                    <div className="mt-0.5 font-mono text-xs text-blue-700">
                      {st.parent_whatsapp || st.father_mobile || '—'}
                    </div>
                    {isAdmin && (
                      <div className="mt-1">
                        {st.has_parent_password ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-800">
                            <KeyRound className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{st.parent_username || 'Mobile Login'} ✓</span>
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Portal login not set
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td data-label="Village / City">
                    <div className="text-xs font-semibold text-slate-800">{st.address || '—'}</div>
                    <div className="text-[11px] text-slate-500">{st.city || ''}</div>
                  </td>
                  <td data-label="Actions">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setProfileStudent(st)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Profile</span>
                      </button>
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

      {/* Student Full MIS Profile Card Modal */}
      <ModalDialog
        open={Boolean(profileStudent)}
        onClose={() => setProfileStudent(null)}
        titleId="student-profile-title"
        title={profileStudent ? profileStudent.student_name : ''}
        subtitle={
          profileStudent
            ? `SR No: ${profileStudent.sr_no || profileStudent.admission_no} • Roll No: ${profileStudent.roll_no} • ${profileStudent.class_name}`
            : ''
        }
      >
        {profileStudent && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-blue-800">
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  <span>Academic & Personal</span>
                </p>
                <p className="text-xs text-slate-700"><strong>Class / Section:</strong> {profileStudent.class_name} ({profileStudent.section || 'NA'})</p>
                <p className="text-xs text-slate-700"><strong>Gender:</strong> {profileStudent.gender || '—'}</p>
                <p className="text-xs text-slate-700"><strong>Date of Birth:</strong> {formatDisplayDate(profileStudent.dob)}</p>
                <p className="text-xs text-slate-700"><strong>Admission Date:</strong> {formatDisplayDate(profileStudent.admission_date)}</p>
                <p className="text-xs text-slate-700"><strong>Category / Caste:</strong> {profileStudent.category || '—'} / {profileStudent.caste || '—'}</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-indigo-800">
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Family Details</span>
                </p>
                <p className="text-xs text-slate-700"><strong>Father:</strong> {profileStudent.father_name || profileStudent.parent_name || '—'}</p>
                <p className="text-xs text-slate-700"><strong>Father Mobile:</strong> {profileStudent.father_mobile || profileStudent.parent_whatsapp || '—'}</p>
                <p className="text-xs text-slate-700"><strong>Father Occupation:</strong> {profileStudent.father_occupation || '—'}</p>
                <p className="text-xs text-slate-700"><strong>Mother:</strong> {profileStudent.mother_name || '—'}</p>
                <p className="text-xs text-slate-700"><strong>Mother Mobile:</strong> {profileStudent.mother_mobile || '—'}</p>
                <p className="text-xs text-slate-700"><strong>Mother Occupation:</strong> {profileStudent.mother_occupation || '—'}</p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-emerald-800">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Contact & Address</span>
              </p>
              <div className="grid gap-2 sm:grid-cols-2 text-xs text-slate-700">
                <p><Phone className="mr-1 inline h-3.5 w-3.5 text-slate-400" /><strong>Primary Contact:</strong> {profileStudent.contact_no || profileStudent.parent_whatsapp || '—'}</p>
                <p><Home className="mr-1 inline h-3.5 w-3.5 text-slate-400" /><strong>Address:</strong> {profileStudent.address || '—'}{profileStudent.city ? `, ${profileStudent.city}` : ''}</p>
                <p><CalendarDays className="mr-1 inline h-3.5 w-3.5 text-slate-400" /><strong>Email:</strong> {profileStudent.email || 'Not provided'}</p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <a
                href={buildDirectWaLink(profileStudent)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Message on WhatsApp</span>
              </a>
              {canModify && (
                <button
                  type="button"
                  onClick={() => {
                    const st = profileStudent;
                    setProfileStudent(null);
                    openEditModal(st);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Student</span>
                </button>
              )}
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Add / Edit Student Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        titleId="student-modal-title"
        title={editingStudent ? `Edit Student: ${editingStudent.student_name}` : 'Add New Student'}
        subtitle={
          editingStudent
            ? `SR No ${editingStudent.sr_no || editingStudent.admission_no} • Roll No ${editingStudent.roll_no}`
            : 'Enter full student MIS details, family info & parent contact.'
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          {/* Academic & Personal */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="st-sr" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                SR No
              </label>
              <input
                id="st-sr"
                type="text"
                placeholder="e.g. 262"
                value={form.srNo}
                onChange={(e) => setForm((p) => ({ ...p, srNo: e.target.value }))}
                className="svn-input font-mono"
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

            <div>
              <label htmlFor="st-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Student Name *
              </label>
              <input
                id="st-name"
                type="text"
                required
                placeholder="e.g. AAROHI BARETH"
                value={form.studentName}
                onChange={(e) => setForm((p) => ({ ...p, studentName: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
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
                maxLength={4}
                value={form.section}
                onChange={(e) => setForm((p) => ({ ...p, section: e.target.value.toUpperCase() }))}
                className="svn-input"
              />
            </div>

            <div>
              <label htmlFor="st-gender" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Gender
              </label>
              <select
                id="st-gender"
                value={form.gender}
                onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}
                className="svn-input"
              >
                <option value="Boy">Boy</option>
                <option value="Girl">Girl</option>
              </select>
            </div>

            <div>
              <label htmlFor="st-dob" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Date of Birth
              </label>
              <input
                id="st-dob"
                type="date"
                value={form.dob}
                onChange={(e) => setForm((p) => ({ ...p, dob: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="st-category" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Category
              </label>
              <select
                id="st-category"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="svn-input"
              >
                <option value="OBC">OBC</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
                <option value="GENERAL">GENERAL</option>
              </select>
            </div>

            <div>
              <label htmlFor="st-caste" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Caste
              </label>
              <input
                id="st-caste"
                type="text"
                placeholder="e.g. REBARI"
                value={form.caste}
                onChange={(e) => setForm((p) => ({ ...p, caste: e.target.value }))}
                className="svn-input"
              />
            </div>

            <div>
              <label htmlFor="st-adm-date" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Admission Date
              </label>
              <input
                id="st-adm-date"
                type="date"
                value={form.admissionDate}
                onChange={(e) => setForm((p) => ({ ...p, admissionDate: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          {/* Father & Mother Details */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="st-father" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Father Name *
              </label>
              <input
                id="st-father"
                type="text"
                required
                value={form.fatherName}
                onChange={(e) => setForm((p) => ({ ...p, fatherName: e.target.value, parentName: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="st-father-mob" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Father Mobile *
              </label>
              <input
                id="st-father-mob"
                type="tel"
                required
                value={form.fatherMobile}
                onChange={(e) => setForm((p) => ({ ...p, fatherMobile: e.target.value, parentWhatsapp: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="st-father-occ" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Father Occupation
              </label>
              <input
                id="st-father-occ"
                type="text"
                placeholder="e.g. FARMING"
                value={form.fatherOccupation}
                onChange={(e) => setForm((p) => ({ ...p, fatherOccupation: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="st-mother" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Mother Name
              </label>
              <input
                id="st-mother"
                type="text"
                value={form.motherName}
                onChange={(e) => setForm((p) => ({ ...p, motherName: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="st-mother-mob" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Mother Mobile
              </label>
              <input
                id="st-mother-mob"
                type="tel"
                value={form.motherMobile}
                onChange={(e) => setForm((p) => ({ ...p, motherMobile: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="st-mother-occ" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Mother Occupation
              </label>
              <input
                id="st-mother-occ"
                type="text"
                placeholder="e.g. HOUSEWIFE"
                value={form.motherOccupation}
                onChange={(e) => setForm((p) => ({ ...p, motherOccupation: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="st-address" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Address / Village
              </label>
              <input
                id="st-address"
                type="text"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="st-city" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                City / District
              </label>
              <input
                id="st-city"
                type="text"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                className="svn-input"
              />
            </div>
            <div>
              <label htmlFor="st-email" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Email ID
              </label>
              <input
                id="st-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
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
                    placeholder="e.g. rahul401"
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
                          : 'Min 6 chars (e.g. svn@401)'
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
