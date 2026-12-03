import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export default function HolidaysModule({ role = 'guest', permissions = {}, onDataChanged }) {
  const canManage = role === 'admin' || (role === 'teacher' && permissions?.manageHolidays);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-indexed
  const [holidays, setHolidays] = useState([]);
  const [sundayEnabled, setSundayEnabled] = useState(true);
  const [loading, setLoading] = useState(true);

  // Add Holiday Form
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(now.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [type, setType] = useState('festival');
  const [notifyParents, setNotifyParents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const loadHolidays = async () => {
    setLoading(true);
    try {
      const data = await api.getHolidays();
      setHolidays(data.holidays || []);
      setSundayEnabled(Boolean(data.sundayHolidayEnabled));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHolidays();
  }, []);

  const handleToggleSunday = async () => {
    const next = !sundayEnabled;
    setSundayEnabled(next);
    await api.toggleSundayRule(next);
    setBanner(
      next
        ? 'Har Sunday automatic holiday ON kar diya gaya hai — Sunday ko koi absentee message nahi jayega.'
        : 'Automatic Sunday holiday OFF kiya gaya.'
    );
    onDataChanged?.();
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setBanner('');
    try {
      const res = await api.createHoliday({
        title,
        startDate,
        endDate: endDate || undefined,
        type,
        notifyParents,
      });
      setBanner(
        `Holiday "${title}" saved (${res.savedCount} day${res.savedCount > 1 ? 's' : ''})! In dino koi absentee WhatsApp message nahi jayega${
          res.broadcastCount ? ` — aur ${res.broadcastCount} parents ko notice bhej diya gaya!` : '.'
        }`
      );
      setTitle('');
      setEndDate('');
      setNotifyParents(false);
      await loadHolidays();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHoliday = async (h) => {
    await api.deleteHoliday(h.id);
    setBanner(`Removed holiday "${h.title}" (${h.date}).`);
    await loadHolidays();
    onDataChanged?.();
  };

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const firstDayOfMonth = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthLabel = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const holidayMap = new Map(holidays.map((h) => [h.date, h]));

  const cells = [];
  for (let i = 0; i < firstDayOfMonth; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${pad2(month + 1)}-${pad2(d)}`;
    const dayOfWeek = new Date(`${iso}T00:00:00Z`).getUTCDay();
    cells.push({
      day: d,
      iso,
      isSunday: dayOfWeek === 0,
      customHoliday: holidayMap.get(iso) || null,
    });
  }

  return (
    <div className="space-y-8">
      {/* Header + Sunday Auto Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Holiday Calendar & Message Guard</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Sunday & Festival Leave Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Teacher ek baar festival ya chhuti update kar dein — us din aur har Sunday ko bacho ke parents ko koi absentee message nahi jayega.
          </p>
        </div>

        {canManage ? (
          <button
            type="button"
            role="switch"
            aria-checked={sundayEnabled}
            onClick={handleToggleSunday}
            className={`inline-flex min-h-12 items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm font-bold shadow-xs transition ${
              sundayEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <ShieldCheck className={`h-5 w-5 ${sundayEnabled ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
            <span>Every Sunday Auto-Holiday: {sundayEnabled ? 'ON ✓' : 'OFF'}</span>
          </button>
        ) : (
          <span className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Sunday Weekly Off: {sundayEnabled ? 'Active' : 'Off'}</span>
          </span>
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

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Monthly Calendar Grid */}
        <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-xs ${canManage ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">{monthLabel}</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Previous month"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Next month"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold uppercase text-slate-500">
            {WEEKDAYS.map((w) => (
              <div key={w} className={`py-1.5 ${w === 'Sun' ? 'text-rose-600' : ''}`}>
                {w}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {cells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="min-h-16 rounded-xl bg-slate-50/50" />;

              const isHol = Boolean(cell.customHoliday) || (sundayEnabled && cell.isSunday);
              const isSelected = startDate === cell.iso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setStartDate(cell.iso)}
                  className={`flex min-h-16 flex-col items-start justify-between rounded-xl border p-2 text-left transition ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-300'
                      : cell.customHoliday
                        ? 'border-amber-300 bg-amber-50 hover:bg-amber-100'
                        : sundayEnabled && cell.isSunday
                          ? 'border-rose-200 bg-rose-50/80 hover:bg-rose-100/70'
                          : 'border-slate-200 bg-white hover:border-blue-300'
                  }`}
                >
                  <span
                    className={`text-xs font-extrabold ${
                      isHol ? 'text-rose-700' : 'text-slate-800'
                    }`}
                  >
                    {cell.day}
                  </span>

                  {cell.customHoliday ? (
                    <span className="line-clamp-2 w-full rounded bg-amber-200/80 px-1 py-0.5 text-[10px] font-bold leading-tight text-amber-950">
                      {cell.customHoliday.title}
                    </span>
                  ) : sundayEnabled && cell.isSunday ? (
                    <span className="w-full rounded bg-rose-100 px-1 py-0.5 text-[10px] font-bold text-rose-700">
                      Sunday
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-rose-200" /> Sunday Weekly Off
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-amber-300" /> Festival / Declared Holiday
            </span>
            <span className="text-slate-400">• Tip: Click any date to select it</span>
          </div>
        </section>

        {/* Add Festival / Leave Form (Admin / Authorized Teacher Only) */}
        {canManage && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">Declare Festival / Leave</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Single festival ya multi-day vacation (e.g. Winter Break) ek baar add karein.
          </p>

          <form onSubmit={handleAddHoliday} className="mt-4 space-y-4">
            <div>
              <label htmlFor="hol-title" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Festival / Holiday Name *
              </label>
              <input
                id="hol-title"
                type="text"
                required
                placeholder="e.g. Diwali, Holi, Winter Break"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="svn-input"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="hol-start" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Start Date *
                </label>
                <input
                  id="hol-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="svn-input"
                />
              </div>
              <div>
                <label htmlFor="hol-end" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  End Date (Optional)
                </label>
                <input
                  id="hol-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="svn-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="hol-type" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Holiday Type
              </label>
              <select
                id="hol-type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="svn-input"
              >
                <option value="festival">Festival Holiday</option>
                <option value="vacation">School Vacation / Break</option>
                <option value="other">Rainy Day / Special Leave</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs font-semibold text-blue-900">
              <input
                type="checkbox"
                checked={notifyParents}
                onChange={(e) => setNotifyParents(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
              <span>Also send holiday notice to all parents on WhatsApp & Notice Board</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Holiday (Pause Absent Alerts)'}</span>
            </button>
          </form>
        </section>
        )}
      </div>

      {/* Declared Holidays List */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Declared Holidays & Festivals ({holidays.length})
        </h2>

        {loading ? (
          <p className="text-sm text-slate-500">Loading holidays...</p>
        ) : holidays.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No custom festival holidays added yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {holidays.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">
                      {h.date}
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-slate-500">{h.type}</span>
                  </div>
                  <p className="mt-1 font-bold text-slate-900">{h.title}</p>
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(h)}
                    aria-label={`Remove ${h.title} holiday`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
