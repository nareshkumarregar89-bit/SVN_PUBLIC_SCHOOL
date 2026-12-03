import { useEffect, useState } from 'react';
import { Bus, CheckCircle2, Phone, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';

export default function TransportModule({ role = 'admin', onDataChanged }) {
  const isAdmin = role === 'admin';
  const [routes, setRoutes] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    routeName: '',
    vehicleNo: '',
    driverName: '',
    driverPhone: '',
    stopsText: '',
    monthlyFee: '600',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([
        api.getTransport().catch(() => []),
        isAdmin ? api.getStudents().catch(() => []) : Promise.resolve([]),
      ]);
      setRoutes(r || []);
      setStudents(s || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddRoute = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');
    try {
      await api.createTransport(form);
      setBanner(`Added bus route "${form.routeName}".`);
      setForm({ routeName: '', vehicleNo: '', driverName: '', driverPhone: '', stopsText: '', monthlyFee: '600' });
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRoute = async (r) => {
    if (!window.confirm(`Delete route "${r.route_name}"?`)) return;
    await api.deleteTransport(r.id);
    setBanner(`Deleted route "${r.route_name}".`);
    await loadData();
  };

  const handleAssignStudent = async (studentId, routeId) => {
    await api.assignStudentTransport(studentId, routeId || null);
    setBanner('Updated student transport route.');
    await loadData();
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
          <Bus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>School Transport & Bus Routes</span>
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          School Bus / Van Routes & Driver Directory
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage bus routes, driver contact numbers, pickup stops, and student transport assignments.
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

      <div className="grid gap-8 lg:grid-cols-12">
        <div className={`space-y-4 ${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <h2 className="font-display text-lg font-bold text-slate-900">Active Routes ({routes.length})</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Loading routes...</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {routes.map((r) => (
                <article key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900">{r.route_name}</h3>
                      <p className="font-mono text-xs font-semibold text-blue-700">{r.vehicle_no}</p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRoute(r)}
                        aria-label={`Delete ${r.route_name}`}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-600"><strong>Stops:</strong> {r.stops_text}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      {r.driver_name} ({r.driver_phone})
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                      ₹{r.monthly_fee}/mo
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {isAdmin && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 h-fit">
            <h2 className="font-display text-lg font-bold text-slate-900">Add New Bus / Van Route</h2>
            <form onSubmit={handleAddRoute} className="mt-4 space-y-3.5">
              <input type="text" required placeholder="Route Name (e.g. Route 3 — Bus Stand)" value={form.routeName} onChange={(e) => setForm((p) => ({ ...p, routeName: e.target.value }))} className="svn-input" />
              <div className="grid gap-3 sm:grid-cols-2">
                <input type="text" required placeholder="Vehicle No (RJ-06-...)" value={form.vehicleNo} onChange={(e) => setForm((p) => ({ ...p, vehicleNo: e.target.value }))} className="svn-input font-mono" />
                <input type="number" required placeholder="Monthly Fee (₹)" value={form.monthlyFee} onChange={(e) => setForm((p) => ({ ...p, monthlyFee: e.target.value }))} className="svn-input" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input type="text" required placeholder="Driver Name" value={form.driverName} onChange={(e) => setForm((p) => ({ ...p, driverName: e.target.value }))} className="svn-input" />
                <input type="tel" required placeholder="Driver Phone" value={form.driverPhone} onChange={(e) => setForm((p) => ({ ...p, driverPhone: e.target.value }))} className="svn-input" />
              </div>
              <textarea required placeholder="Stops (e.g. Gate 1 → Chowk → School)" value={form.stopsText} onChange={(e) => setForm((p) => ({ ...p, stopsText: e.target.value }))} className="svn-input" />
              <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Route</span>
              </button>
            </form>
          </section>
        )}
      </div>

      {isAdmin && students.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Assign Students to Bus Routes</h2>
          <div tabIndex={0} role="region" aria-label="Student Transport Assignment" className="table-wrapper">
            <table className="svn-table">
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Assigned Route</th>
                </tr>
              </thead>
              <tbody>
                {students.map((st) => (
                  <tr key={st.id}>
                    <th className="font-mono text-blue-700">{st.roll_no}</th>
                    <td data-label="Student" className="font-bold text-slate-900">{st.student_name}</td>
                    <td data-label="Class">{st.class_name}-{st.section}</td>
                    <td data-label="Assigned Route">
                      <select
                        aria-label={`Assign route for ${st.student_name}`}
                        value={st.transport_route_id || ''}
                        onChange={(e) => handleAssignStudent(st.id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        <option value="">No School Transport</option>
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>{r.route_name} (₹{r.monthly_fee})</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
