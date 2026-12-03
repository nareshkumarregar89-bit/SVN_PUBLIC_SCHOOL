import { useEffect, useState } from 'react';
import { CalendarOff, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../api';

export default function LeavesModule({ onDataChanged }) {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const loadLeaves = async () => {
    setLoading(true);
    try {
      const rows = await api.getLeaves();
      setLeaves(rows || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, []);

  const handleAction = async (item, status) => {
    setError('');
    setBanner('');
    try {
      await api.reviewLeave(item.id, { status });
      setBanner(`Leave request for ${item.student_name} marked ${status} & parent notified.`);
      await loadLeaves();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
          <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Parent Leave Applications</span>
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Student Leave Requests Inbox
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Parents apply for leave from their portal — approve or reject in 1 click with automatic WhatsApp confirmation.
        </p>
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

      <div tabIndex={0} role="region" aria-label="Leave Applications" className="table-wrapper">
        <table className="svn-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Dates</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="py-8 text-center text-sm text-slate-500">Loading leave requests...</td></tr>
            ) : leaves.length === 0 ? (
              <tr><td colSpan={5} className="py-8 text-center text-sm text-slate-500">No leave requests received yet.</td></tr>
            ) : (
              leaves.map((item) => (
                <tr key={item.id}>
                  <th>
                    <div className="font-bold text-slate-900">{item.student_name}</div>
                    <div className="text-xs font-normal text-slate-500">Roll {item.roll_no} • {item.class_name}-{item.section}</div>
                  </th>
                  <td data-label="Dates" className="font-mono text-xs font-semibold">
                    {item.from_date} → {item.to_date}
                  </td>
                  <td data-label="Reason" className="max-w-xs text-xs text-slate-700">{item.reason}</td>
                  <td data-label="Status">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      item.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : item.status === 'Rejected'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}>
                      {item.status}
                    </span>
                  </td>
                  <td data-label="Action">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAction(item, 'Approved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction(item, 'Rejected')}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
