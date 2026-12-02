import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  MessageCircle,
  QrCode,
  Save,
  Send,
  Settings,
} from 'lucide-react';
import { api } from '../api';

export default function SettingsModule({ onDataChanged }) {
  const [form, setForm] = useState({
    schoolName: 'SVN Public School',
    schoolTagline: 'Affiliated Senior Secondary School',
    schoolPhone: '+91 98765 43210',
    upiVpa: 'svnpublicschool@upi',
    upiPayeeName: 'SVN Public School',
    whatsappMode: 'simulator',
    whatsappPhoneNumberId: '',
    whatsappToken: '',
    autoFeeReminderEnabled: true,
    autoFeeReminderTime: '09:00',
    feeReminderDaysBefore: 3,
    feeReminderRepeatDays: 5,
    skipRemindersOnHoliday: true,
    whatsappUseTemplates: false,
    whatsappTemplateFee: 'fee_reminder_upi',
    whatsappTemplateAbsent: 'absent_alert',
    whatsappTemplateAdmission: 'admission_confirm',
    whatsappTemplateNotice: 'school_notice',
  });
  const [hasToken, setHasToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState('');
  const [testQr, setTestQr] = useState('');
  const [sampleUpiLink, setSampleUpiLink] = useState('');
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  // WhatsApp live test
  const [testPhone, setTestPhone] = useState('');
  const [testingWa, setTestingWa] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const loadSettings = async () => {
    try {
      const s = await api.getSettings();
      setForm({
        schoolName: s.schoolName,
        schoolTagline: s.schoolTagline,
        schoolPhone: s.schoolPhone,
        upiVpa: s.upiVpa,
        upiPayeeName: s.upiPayeeName,
        whatsappMode: s.whatsappMode,
        whatsappPhoneNumberId: s.whatsappPhoneNumberId || '',
        whatsappToken: '',
        autoFeeReminderEnabled: Boolean(s.autoFeeReminderEnabled),
        autoFeeReminderTime: s.autoFeeReminderTime || '09:00',
        feeReminderDaysBefore: s.feeReminderDaysBefore ?? 3,
        feeReminderRepeatDays: s.feeReminderRepeatDays ?? 5,
        skipRemindersOnHoliday: Boolean(s.skipRemindersOnHoliday),
        whatsappUseTemplates: Boolean(s.whatsappUseTemplates),
        whatsappTemplateFee: s.whatsappTemplateFee || 'fee_reminder_upi',
        whatsappTemplateAbsent: s.whatsappTemplateAbsent || 'absent_alert',
        whatsappTemplateAdmission: s.whatsappTemplateAdmission || 'admission_confirm',
        whatsappTemplateNotice: s.whatsappTemplateNotice || 'school_notice',
      });
      setHasToken(s.hasWhatsappToken);
      setMaskedToken(s.maskedWhatsappToken || '');
      setTestQr(s.testQrDataUrl || '');
      setSampleUpiLink(s.sampleUpiLink || '');
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setBanner('');
    try {
      const res = await api.updateSettings(form);
      setTestQr(res.settings.testQrDataUrl);
      setSampleUpiLink(res.settings.sampleUpiLink);
      setHasToken(res.settings.hasWhatsappToken);
      setForm((p) => ({ ...p, whatsappToken: '' }));
      setBanner('School UPI ID & WhatsApp integration settings saved! All new fee links & PDFs use these details.');
      onDataChanged?.();
      await loadSettings();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleClearToken = async () => {
    await api.updateSettings({ clearWhatsappToken: true, whatsappMode: 'simulator' });
    setHasToken(false);
    setMaskedToken('');
    setForm((p) => ({ ...p, whatsappMode: 'simulator', whatsappToken: '' }));
    setBanner('Cleared stored WhatsApp Cloud API token and switched to Simulator / Direct wa.me mode.');
    onDataChanged?.();
  };

  const handleTestWhatsApp = async (e) => {
    e.preventDefault();
    setTestingWa(true);
    setError('');
    try {
      const res = await api.testWhatsApp({ phone: testPhone, recipientName: 'Test Parent' });
      setTestResult(res.whatsappLog);
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setTestingWa(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-800">
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span>School Settings • UPI ID & Real WhatsApp Setup</span>
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          UPI Payment ID & Real WhatsApp Integration
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Apni school ki real UPI ID daalein taaki saari fee QR codes aur UPI links seedha aapke bank me aayein, aur real WhatsApp setup karein.
        </p>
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

      <form onSubmit={handleSave} className="grid gap-8 lg:grid-cols-12">
        {/* Left: Form Settings */}
        <div className="space-y-6 lg:col-span-8">
          {/* Card 1: School Info + UPI ID */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-bold text-slate-900">1. School UPI ID & Branding</h2>
            <p className="mt-1 text-xs text-slate-500">
              Yeh UPI ID har fee invoice QR code, WhatsApp fee reminder, aur PDF receipt me use hogi.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-school-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  School Name
                </label>
                <input
                  id="set-school-name"
                  type="text"
                  value={form.schoolName}
                  onChange={(e) => setForm((p) => ({ ...p, schoolName: e.target.value }))}
                  className="svn-input"
                />
              </div>

              <div>
                <label htmlFor="set-school-phone" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Office Phone / Helpline
                </label>
                <input
                  id="set-school-phone"
                  type="tel"
                  value={form.schoolPhone}
                  onChange={(e) => setForm((p) => ({ ...p, schoolPhone: e.target.value }))}
                  className="svn-input"
                />
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="set-tagline" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                School Tagline (Printed on PDFs)
              </label>
              <input
                id="set-tagline"
                type="text"
                value={form.schoolTagline}
                onChange={(e) => setForm((p) => ({ ...p, schoolTagline: e.target.value }))}
                className="svn-input"
              />
            </div>

            <div className="mt-4 grid gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-upi-vpa" className="mb-1 block text-xs font-bold uppercase text-blue-900">
                  School UPI ID (VPA) *
                </label>
                <input
                  id="set-upi-vpa"
                  type="text"
                  required
                  placeholder="e.g. 9876543210@ybl or school@oksbi"
                  value={form.upiVpa}
                  onChange={(e) => setForm((p) => ({ ...p, upiVpa: e.target.value }))}
                  className="svn-input font-mono"
                />
                <p className="mt-1 text-[11px] text-blue-800">
                  GPay, PhonePe, Paytm, ya Bank Merchant UPI ID daalein.
                </p>
              </div>

              <div>
                <label htmlFor="set-upi-name" className="mb-1 block text-xs font-bold uppercase text-blue-900">
                  UPI Payee / Account Name
                </label>
                <input
                  id="set-upi-name"
                  type="text"
                  placeholder="SVN Public School"
                  value={form.upiPayeeName}
                  onChange={(e) => setForm((p) => ({ ...p, upiPayeeName: e.target.value }))}
                  className="svn-input"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Real WhatsApp Integration */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-bold text-slate-900">
              2. Real WhatsApp Setup (2 Options)
            </h2>

            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900">
              <p className="font-bold">Option A — Direct 1-Click Real WhatsApp (`wa.me`) — Always Ready!</p>
              <p className="mt-1">
                Kisi API approval ke bina bhi har Fee Row, Student Row, aur WhatsApp Log par <strong>"Send on Real WhatsApp"</strong> button hai — click karte hi parent ke number par exact message + UPI link WhatsApp Web/App me khul jaata hai.
              </p>
            </div>

            <div className="mt-5 space-y-4">
              <fieldset>
                <legend className="mb-2 text-xs font-bold uppercase text-slate-600">
                  Option B — Automatic Background Sending Mode
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3.5 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50/50">
                    <input
                      type="radio"
                      name="whatsappMode"
                      value="simulator"
                      checked={form.whatsappMode === 'simulator'}
                      onChange={(e) => setForm((p) => ({ ...p, whatsappMode: e.target.value }))}
                      className="mt-1 accent-blue-700"
                    />
                    <div>
                      <span className="block text-sm font-bold text-slate-900">Built-in Simulator + wa.me</span>
                      <span className="text-xs text-slate-500">Free, instant local preview + 1-click real WhatsApp links.</span>
                    </div>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3.5 has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50/50">
                    <input
                      type="radio"
                      name="whatsappMode"
                      value="cloud_api"
                      checked={form.whatsappMode === 'cloud_api'}
                      onChange={(e) => setForm((p) => ({ ...p, whatsappMode: e.target.value }))}
                      className="mt-1 accent-emerald-600"
                    />
                    <div>
                      <span className="block text-sm font-bold text-slate-900">Meta WhatsApp Cloud API</span>
                      <span className="text-xs text-slate-500">Auto-sends in background using Meta Developer keys.</span>
                    </div>
                  </label>
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-wa-phone-id" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Meta Phone Number ID
                  </label>
                  <input
                    id="set-wa-phone-id"
                    type="text"
                    placeholder="e.g. 104928374651920"
                    value={form.whatsappPhoneNumberId}
                    onChange={(e) => setForm((p) => ({ ...p, whatsappPhoneNumberId: e.target.value }))}
                    className="svn-input font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="set-wa-token" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Meta Access Token {hasToken ? `(Saved: ${maskedToken})` : ''}
                  </label>
                  <input
                    id="set-wa-token"
                    type="password"
                    placeholder={hasToken ? 'Leave blank to keep existing token' : 'Paste EAA... token'}
                    value={form.whatsappToken}
                    onChange={(e) => setForm((p) => ({ ...p, whatsappToken: e.target.value }))}
                    className="svn-input font-mono"
                  />
                </div>
              </div>

              {hasToken && (
                <button
                  type="button"
                  onClick={handleClearToken}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Clear saved Meta API token
                </button>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <HelpCircle className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <span>How to get real Meta WhatsApp Cloud API keys (5 min setup):</span>
                </div>
                <ol className="mt-2 list-decimal space-y-1 pl-4">
                  <li>
                    Go to <strong>developers.facebook.com</strong> → Create App → Select <strong>Business</strong> → Add <strong>WhatsApp</strong>.
                  </li>
                  <li>
                    Open <strong>WhatsApp → API Setup</strong> and copy the <strong>Phone Number ID</strong> and <strong>Temporary / System User Access Token</strong>.
                  </li>
                  <li>
                    Paste both above, select <strong>Meta WhatsApp Cloud API</strong>, click Save, and test below!
                  </li>
                </ol>
              </div>

              {/* Meta Approved Templates Toggle */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <label className="flex items-center gap-2.5 text-sm font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.whatsappUseTemplates}
                    onChange={(e) => setForm((p) => ({ ...p, whatsappUseTemplates: e.target.checked }))}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Use Meta Approved Message Templates (Production Mode)</span>
                </label>
                <p className="text-xs text-slate-500">
                  Meta ke niyam ke hisaab se pehli baar parent ko message bhejne ke liye approved template names use hote hain.
                </p>

                {form.whatsappUseTemplates && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="tpl-fee" className="mb-1 block text-[11px] font-bold uppercase text-slate-600">
                        Fee Reminder Template
                      </label>
                      <input
                        id="tpl-fee"
                        type="text"
                        value={form.whatsappTemplateFee}
                        onChange={(e) => setForm((p) => ({ ...p, whatsappTemplateFee: e.target.value }))}
                        className="svn-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="tpl-absent" className="mb-1 block text-[11px] font-bold uppercase text-slate-600">
                        Absent Alert Template
                      </label>
                      <input
                        id="tpl-absent"
                        type="text"
                        value={form.whatsappTemplateAbsent}
                        onChange={(e) => setForm((p) => ({ ...p, whatsappTemplateAbsent: e.target.value }))}
                        className="svn-input font-mono text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Card 3: Daily Automatic Fee Reminder Scheduler */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-bold text-slate-900">
              3. Automatic Daily Fee Reminder Schedule
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Server har roz set kiye time par pending fees check karke automatically WhatsApp reminder bhejega.
            </p>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.autoFeeReminderEnabled}
                    onChange={(e) => setForm((p) => ({ ...p, autoFeeReminderEnabled: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>Enable Daily Auto-Reminders</span>
                </label>

                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.skipRemindersOnHoliday}
                    onChange={(e) => setForm((p) => ({ ...p, skipRemindersOnHoliday: e.target.checked }))}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>Skip on Sundays & Festival Holidays</span>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="sched-time" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Daily Send Time
                  </label>
                  <input
                    id="sched-time"
                    type="time"
                    value={form.autoFeeReminderTime}
                    onChange={(e) => setForm((p) => ({ ...p, autoFeeReminderTime: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="sched-days-before" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Remind Days Before Due
                  </label>
                  <input
                    id="sched-days-before"
                    type="number"
                    min="0"
                    max="30"
                    value={form.feeReminderDaysBefore}
                    onChange={(e) => setForm((p) => ({ ...p, feeReminderDaysBefore: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="sched-repeat" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Cooldown (Repeat Days)
                  </label>
                  <input
                    id="sched-repeat"
                    type="number"
                    min="1"
                    max="30"
                    value={form.feeReminderRepeatDays}
                    onChange={(e) => setForm((p) => ({ ...p, feeReminderRepeatDays: e.target.value }))}
                    className="svn-input"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save All Settings'}</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right: Live QR Preview + Live WhatsApp Tester */}
        <div className="space-y-6 lg:col-span-4">
          <section className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Live School UPI QR Preview</span>
            </div>

            {testQr && (
              <img
                src={testQr}
                alt="Live test UPI QR code"
                width={180}
                height={180}
                className="mt-4 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
              />
            )}

            <p className="mt-3 font-mono text-sm font-bold text-slate-900">{form.upiVpa}</p>
            <p className="text-xs text-slate-500">Payee: {form.upiPayeeName} • Sample ₹2,500</p>

            {sampleUpiLink && (
              <a
                href={sampleUpiLink}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Test UPI Deep Link</span>
              </a>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">Test Real WhatsApp Delivery</h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Apna WhatsApp number daalkar test karein ki message kaisa dikhta hai.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="test-wa-phone" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Your WhatsApp Number
                </label>
                <input
                  id="test-wa-phone"
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  className="svn-input"
                />
              </div>

              <button
                type="button"
                disabled={testingWa}
                onClick={handleTestWhatsApp}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{testingWa ? 'Sending...' : 'Send Test WhatsApp'}</span>
              </button>

              {testResult && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <p className="font-bold">
                    Mode: {testResult.delivery_mode} ({testResult.provider_status})
                  </p>
                  <p className="mt-1 whitespace-pre-line">{testResult.message_text}</p>
                  {testResult.wa_me_url && (
                    <a
                      href={testResult.wa_me_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open in Real WhatsApp</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}
