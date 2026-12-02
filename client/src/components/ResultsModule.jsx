import { useEffect, useState } from 'react';
import { Award, Download, FileSpreadsheet, Search } from 'lucide-react';
import { api } from '../api';

export default function ResultsModule() {
  const [rollNo, setRollNo] = useState('1042');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (targetRoll) => {
    const clean = String(targetRoll || '').trim();
    if (!clean) {
      setError('Please enter a student Roll Number.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.lookupResult(clean);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    lookup('1042');
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    lookup(rollNo);
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">
          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>04 • Instant Result & PDF Report Card</span>
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Annual Result 2026 (Class 1 to 10)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter Roll Number to view marks and download the official Report Card PDF immediately — no queues, no office calls.
        </p>
      </div>

      <div className="mx-auto max-w-2xl space-y-6">
        {/* Roll Number Lookup Card */}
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

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold">Quick sample roll numbers:</span>
                {[
                  { roll: '1042', name: 'Aarav Sharma' },
                  { roll: '1041', name: 'Aanya Gupta' },
                  { roll: '1044', name: 'Meera Das' },
                  { roll: '1081', name: 'Kabir Verma' },
                  { roll: '1101', name: 'Devansh Patel' },
                ].map((sample) => (
                  <button
                    key={sample.roll}
                    type="button"
                    onClick={() => {
                      setRollNo(sample.roll);
                      lookup(sample.roll);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    {sample.roll} ({sample.name})
                  </button>
                ))}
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

        {/* Report Card Display matching video's clean mobile/web card */}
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
    </div>
  );
}
