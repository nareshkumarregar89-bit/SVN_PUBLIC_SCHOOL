import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, Edit3, FileSpreadsheet, Plus, Save, Search, Trash2 } from 'lucide-react';
import { api } from '../api';

export default function ResultsModule({ role = 'guest', permissions = {}, publicConfig = {}, onOpenLogin }) {
  const isAdmin = role === 'admin';
  const canEdit = isAdmin || (role === 'teacher' && permissions?.editResults);
  const isStaff = role === 'admin' || role === 'teacher';

  const [tab, setTab] = useState(canEdit ? 'manage' : 'lookup'); // 'lookup' | 'manage'
  const [rollNo, setRollNo] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Staff marks editor state
  const [students, setStudents] = useState([]);
  const [allResults, setAllResults] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [examName, setExamName] = useState('Annual Examination');
  const [academicYear, setAcademicYear] = useState('2026');
  const [subjects, setSubjects] = useState([
    { subject: 'English', marks: 85, max: 100 },
    { subject: 'Mathematics', marks: 88, max: 100 },
    { subject: 'Science', marks: 82, max: 100 },
    { subject: 'Hindi', marks: 84, max: 100 },
  ]);
  const [savingMarks, setSavingMarks] = useState(false);
  const [banner, setBanner] = useState('');

  const loadStaffData = async () => {
    if (!isStaff) return;
    try {
      const [stList, resList] = await Promise.all([api.getStudents(), api.getAllResults()]);
      setStudents(stList || []);
      setAllResults(Array.isArray(resList) ? resList : []);
      if (stList?.length > 0 && !selectedStudentId) {
        selectStudentForEdit(stList[0].id, resList || []);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const selectStudentForEdit = (sid, resultsSource = allResults) => {
    setSelectedStudentId(String(sid));
    const existing = resultsSource.find((r) => String(r.student_id) === String(sid));
    if (existing) {
      setExamName(existing.exam_name);
      setAcademicYear(existing.academic_year);
      setSubjects(existing.subjects.map((s) => ({ subject: s.subject, marks: s.marks, max: s.max })));
    } else {
      setExamName('Annual Examination');
      setAcademicYear('2026');
      setSubjects([
        { subject: 'English', marks: 80, max: 100 },
        { subject: 'Mathematics', marks: 80, max: 100 },
        { subject: 'Science', marks: 80, max: 100 },
        { subject: 'Hindi', marks: 80, max: 100 },
      ]);
    }
  };

  useEffect(() => {
    if (isStaff) {
      loadStaffData();
    } else if (role === 'parent' || publicConfig?.showPublicResultLookup) {
      lookup(role === 'parent' ? '' : '1042');
    }
  }, [role]);

  const lookup = async (targetRoll) => {
    const clean = String(targetRoll || '').trim();
    if (!clean && role !== 'parent') {
      setError('Please enter a student Roll Number.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = clean ? await api.lookupResult(clean) : await api.getAllResults();
      const chosen = Array.isArray(data) ? data[0] || null : data;
      setResult(chosen);
      if (chosen?.roll_no) setRollNo(chosen.roll_no);
    } catch (err) {
      setResult(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    lookup(rollNo);
  };

  const handleSaveMarks = async (e) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setSavingMarks(true);
    setError('');
    setBanner('');
    try {
      const saved = await api.saveResult(selectedStudentId, {
        examName,
        academicYear,
        subjects,
      });
      setBanner(
        `Saved marks for ${saved.student_name} (Roll ${saved.roll_no}) — ${saved.percentage}% (${saved.grade}).`
      );
      await loadStaffData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingMarks(false);
    }
  };

  const updateSubjectRow = (idx, field, value) => {
    setSubjects((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: field === 'subject' ? value : Number(value) } : row))
    );
  };

  const addSubjectRow = () => {
    setSubjects((prev) => [...prev, { subject: '', marks: 0, max: 100 }]);
  };

  const removeSubjectRow = (idx) => {
    setSubjects((prev) => prev.filter((_, i) => i !== idx));
  };

  if (role === 'guest' && !publicConfig?.showPublicResultLookup) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-4">
        <FileSpreadsheet className="mx-auto h-10 w-10 text-indigo-600" aria-hidden="true" />
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          Student Results Are Protected
        </h1>
        <p className="text-sm text-slate-600">
          School Admin has restricted public roll-number lookup. Please sign in to the Parent Portal using your Parent Username (or registered mobile number) &amp; Password to view your child’s report card.
        </p>
        {onOpenLogin && (
          <button
            type="button"
            onClick={() => onOpenLogin('parent')}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800"
          >
            Sign In as Parent / Staff
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>04 • Exam Results & PDF Report Cards</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Annual Result 2026 (Class 1 to 10)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {canEdit
              ? 'Enter or update subject marks for students and download official Report Card PDFs.'
              : 'View subject-wise marks and download the official Report Card PDF.'}
          </p>
        </div>

        {canEdit && (
          <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setTab('manage')}
              className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
                tab === 'manage' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              ✏️ Enter / Edit Marks
            </button>
            <button
              type="button"
              onClick={() => setTab('lookup')}
              className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
                tab === 'lookup' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              🔍 Lookup Report Card
            </button>
          </div>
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

      {tab === 'manage' && canEdit ? (
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Enter / Update Student Marks</h2>
            <form onSubmit={handleSaveMarks} className="mt-4 space-y-4">
              <div>
                <label htmlFor="res-student" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Select Student
                </label>
                <select
                  id="res-student"
                  value={selectedStudentId}
                  onChange={(e) => selectStudentForEdit(e.target.value)}
                  className="svn-input"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.roll_no} — {st.student_name} ({st.class_name}-{st.section})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="res-exam" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Exam Name
                  </label>
                  <input
                    id="res-exam"
                    type="text"
                    required
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="res-year" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Academic Year
                  </label>
                  <input
                    id="res-year"
                    type="text"
                    required
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="svn-input"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-600">Subjects & Marks</span>
                  <button
                    type="button"
                    onClick={addSubjectRow}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Subject</span>
                  </button>
                </div>

                {subjects.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2">
                    <input
                      type="text"
                      placeholder="Subject"
                      required
                      value={row.subject}
                      onChange={(e) => updateSubjectRow(idx, 'subject', e.target.value)}
                      className="svn-input col-span-5"
                    />
                    <input
                      type="number"
                      min="0"
                      max={row.max || 100}
                      placeholder="Marks"
                      required
                      value={row.marks}
                      onChange={(e) => updateSubjectRow(idx, 'marks', e.target.value)}
                      className="svn-input col-span-3"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Max"
                      required
                      value={row.max}
                      onChange={(e) => updateSubjectRow(idx, 'max', e.target.value)}
                      className="svn-input col-span-3"
                    />
                    <button
                      type="button"
                      onClick={() => removeSubjectRow(idx)}
                      aria-label="Remove subject"
                      className="col-span-1 inline-flex h-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={savingMarks}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{savingMarks ? 'Saving...' : 'Save Marks & Update Report Card'}</span>
              </button>
            </form>
          </section>

          <section className="space-y-3 lg:col-span-6">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Class Results ({allResults.length})
            </h2>
            <div tabIndex={0} role="region" aria-label="All Student Results" className="table-wrapper">
              <table className="svn-table">
                <thead>
                  <tr>
                    <th>Roll</th>
                    <th>Student</th>
                    <th>Score</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allResults.map((r) => (
                    <tr key={r.id}>
                      <th className="font-mono text-blue-700">{r.roll_no}</th>
                      <td data-label="Student">
                        <div className="font-bold text-slate-900">{r.student_name}</div>
                        <div className="text-xs text-slate-500">
                          {r.class_name}-{r.section}
                        </div>
                      </td>
                      <td data-label="Score">
                        <span className="font-bold text-emerald-700">
                          {r.percentage}% ({r.grade})
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => selectStudentForEdit(r.student_id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <a
                            href={r.pdfUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>PDF</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <search>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="result-roll-no" className="mb-1.5 block text-sm font-bold text-slate-800">
                    Student Roll Number
                  </label>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      id="result-roll-no"
                      name="rollNo"
                      type="text"
                      inputMode="numeric"
                      placeholder="Enter roll no (e.g. 1042)"
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value)}
                      className="svn-input flex-1 font-mono"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                      <span>{loading ? 'Searching...' : 'View Result'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </search>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                {error}
              </div>
            )}
          </section>

          {result && (
            <section
              aria-live="polite"
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-slate-900">{result.student_name}</h2>
                  <p className="text-sm text-slate-600">
                    Roll No: <span className="font-mono font-bold">{result.roll_no}</span> • {result.class_name}-
                    {result.section}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1.5 text-sm font-extrabold text-emerald-800">
                  <Award className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {result.status} — {result.percentage}%
                  </span>
                </span>
              </div>

              <div className="p-6">
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {result.subjects.map((subj) => (
                    <div key={subj.subject} className="flex items-center justify-between px-4 py-3 text-sm">
                      <span className="font-semibold text-slate-800">{subj.subject}</span>
                      <div className="flex items-center gap-4">
                        <span className="text-slate-500">
                          {subj.marks} / {subj.max}
                        </span>
                        <span className="w-8 text-right font-extrabold text-blue-700">{subj.grade}</span>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-blue-50/70 px-4 py-3 text-sm font-bold text-blue-900">
                    <span>Grand Total</span>
                    <span>
                      {result.total_marks} / {result.max_marks} ({result.grade})
                    </span>
                  </div>
                </div>

                <a
                  href={`/api/results/${encodeURIComponent(result.roll_no)}/report-card.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download Official Report Card PDF</span>
                </a>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
