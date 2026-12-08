import { useEffect, useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';

const ALL_CLASSES = [
  'Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4',
  'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function HomeworkTimetableModule({ role = 'admin', user, permissions = {}, onDataChanged }) {
  const isAdmin = role === 'admin';
  const canEditHw = isAdmin || (role === 'teacher' && permissions?.manageHomework);
  const canEditTt = isAdmin || (role === 'teacher' && permissions?.manageTimetable);

  const allowedClasses =
    isAdmin || permissions?.viewAllClasses || !user?.assignedClasses?.length || user.assignedClasses.includes('All')
      ? ALL_CLASSES
      : user.assignedClasses;

  const [tab, setTab] = useState('homework'); // 'homework' | 'timetable'
  const [filterClass, setFilterClass] = useState(allowedClasses[0] || 'Class 5');
  const [homework, setHomework] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const [hwForm, setHwForm] = useState({
    className: allowedClasses[0] || 'Class 5',
    section: 'A',
    subject: 'Mathematics',
    title: '',
    description: '',
    dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    notifyParents: false,
  });

  const [ttForm, setTtForm] = useState({
    className: allowedClasses[0] || 'Class 5',
    dayOfWeek: 'Monday',
    periodNo: '1',
    timeSlot: '08:15 - 09:00',
    subject: 'English',
    teacherName: user?.fullName || '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [hwRows, ttRows] = await Promise.all([
        api.getHomework(isAdmin ? 'All' : filterClass).catch(() => []),
        api.getTimetable(filterClass).catch(() => []),
      ]);
      setHomework(hwRows || []);
      setTimetable(ttRows || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterClass]);

  const handleAddHomework = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');
    try {
      const res = await api.createHomework(hwForm);
      setBanner(
        `Homework posted for ${hwForm.className}-${hwForm.section}${
          res.notifiedCount ? ` & WhatsApp sent to ${res.notifiedCount} parent(s)!` : '.'
        }`
      );
      setHwForm((p) => ({ ...p, title: '', description: '' }));
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteHomework = async (id) => {
    await api.deleteHomework(id);
    setBanner('Homework deleted.');
    await loadData();
  };

  const handleAddTimetable = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');
    try {
      await api.createTimetable({ ...ttForm, className: filterClass });
      setBanner(`Added period ${ttForm.periodNo} (${ttForm.subject}) to ${filterClass} timetable.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteTimetable = async (id) => {
    await api.deleteTimetable(id);
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Daily Homework & Class Timetable</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Academics Diary & Weekly Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Post daily homework for parents & students, and maintain each class’s weekly timetable.
          </p>
        </div>

        <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
          <button
            type="button"
            onClick={() => setTab('homework')}
            className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
              tab === 'homework' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            📚 Daily Homework
          </button>
          <button
            type="button"
            onClick={() => setTab('timetable')}
            className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
              tab === 'timetable' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            🕒 Class Timetable
          </button>
        </div>
      </div>

      {banner && (
        <div role="status" className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {tab === 'homework' ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {canEditHw && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 h-fit">
              <h2 className="font-display text-lg font-bold text-slate-900">Post Today’s Homework</h2>
              <form onSubmit={handleAddHomework} className="mt-4 space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="hw-class" className="mb-1 block text-xs font-bold uppercase text-slate-600">Class</label>
                    <select
                      id="hw-class"
                      value={hwForm.className}
                      onChange={(e) => setHwForm((p) => ({ ...p, className: e.target.value }))}
                      className="svn-input"
                    >
                      {allowedClasses.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="hw-subj" className="mb-1 block text-xs font-bold uppercase text-slate-600">Subject</label>
                    <input
                      id="hw-subj"
                      type="text"
                      required
                      value={hwForm.subject}
                      onChange={(e) => setHwForm((p) => ({ ...p, subject: e.target.value }))}
                      className="svn-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="hw-title" className="mb-1 block text-xs font-bold uppercase text-slate-600">Topic / Title *</label>
                  <input
                    id="hw-title"
                    type="text"
                    required
                    placeholder="e.g. Chapter 5 Exercise 5.1"
                    value={hwForm.title}
                    onChange={(e) => setHwForm((p) => ({ ...p, title: e.target.value }))}
                    className="svn-input"
                  />
                </div>

                <div>
                  <label htmlFor="hw-desc" className="mb-1 block text-xs font-bold uppercase text-slate-600">Instructions *</label>
                  <textarea
                    id="hw-desc"
                    required
                    placeholder="Write clear homework instructions..."
                    value={hwForm.description}
                    onChange={(e) => setHwForm((p) => ({ ...p, description: e.target.value }))}
                    className="svn-input"
                  />
                </div>

                <div>
                  <label htmlFor="hw-due" className="mb-1 block text-xs font-bold uppercase text-slate-600">Submission Due Date</label>
                  <input
                    id="hw-due"
                    type="date"
                    required
                    value={hwForm.dueDate}
                    onChange={(e) => setHwForm((p) => ({ ...p, dueDate: e.target.value }))}
                    className="svn-input"
                  />
                </div>

                <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={hwForm.notifyParents}
                    onChange={(e) => setHwForm((p) => ({ ...p, notifyParents: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>Also notify class parents on WhatsApp</span>
                </label>

                <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Publish Homework</span>
                </button>
              </form>
            </section>
          )}

          <section className={`space-y-3 ${canEditHw ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
            <h2 className="font-display text-lg font-bold text-slate-900">Recent Homework ({homework.length})</h2>
            {loading ? (
              <p className="text-sm text-slate-500">Loading homework...</p>
            ) : homework.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No homework posted yet.</p>
            ) : (
              <div className="space-y-3">
                {homework.map((hw) => (
                  <article key={hw.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800">
                          {hw.class_name}-{hw.section}
                        </span>
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                          {hw.subject}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          Due {hw.due_date}
                        </span>
                        {canEditHw && (
                          <button
                            type="button"
                            onClick={() => handleDeleteHomework(hw.id)}
                            aria-label={`Delete ${hw.title}`}
                            className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <h3 className="mt-2 font-bold text-slate-900">{hw.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">{hw.description}</p>
                    <p className="mt-2 text-[11px] text-slate-400">Posted by {hw.teacher_name}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <label htmlFor="tt-filter-class" className="text-xs font-bold uppercase text-slate-500">Class</label>
              <select
                id="tt-filter-class"
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
              >
                {allowedClasses.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {canEditTt && (
            <form onSubmit={handleAddTimetable} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-6">
              <select value={ttForm.dayOfWeek} onChange={(e) => setTtForm((p) => ({ ...p, dayOfWeek: e.target.value }))} className="svn-input">
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input type="number" min="1" max="10" placeholder="Period #" value={ttForm.periodNo} onChange={(e) => setTtForm((p) => ({ ...p, periodNo: e.target.value }))} className="svn-input" />
              <input type="text" placeholder="08:15 - 09:00" value={ttForm.timeSlot} onChange={(e) => setTtForm((p) => ({ ...p, timeSlot: e.target.value }))} className="svn-input" />
              <input type="text" required placeholder="Subject" value={ttForm.subject} onChange={(e) => setTtForm((p) => ({ ...p, subject: e.target.value }))} className="svn-input" />
              <input type="text" placeholder="Teacher Name" value={ttForm.teacherName} onChange={(e) => setTtForm((p) => ({ ...p, teacherName: e.target.value }))} className="svn-input" />
              <button type="submit" className="min-h-12 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800">
                + Add Slot
              </button>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {DAYS.map((day) => {
              const slots = timetable.filter((t) => t.day_of_week === day);
              return (
                <section key={day} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-blue-800">{day}</h3>
                  {slots.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-400">No periods added.</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {slots.map((slot) => (
                        <li key={slot.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                          <div>
                            <div className="font-bold text-slate-900">P{slot.period_no} • {slot.subject}</div>
                            <div className="flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span>{slot.time_slot}</span>
                              {slot.teacher_name && <span>• {slot.teacher_name}</span>}
                            </div>
                          </div>
                          {canEditTt && (
                            <button type="button" onClick={() => handleDeleteTimetable(slot.id)} aria-label="Delete slot" className="text-red-500 hover:text-red-700">
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
