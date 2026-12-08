import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  MessageCircle,
  QrCode,
  RefreshCw,
  Save,
  Send,
  Settings,
  Smartphone,
  Unplug,
} from 'lucide-react';
import { api } from '../api';

export default function SettingsModule({ onDataChanged }) {
  const [form, setForm] = useState({
    schoolName: 'SVN Public School',
    schoolTagline: 'Affiliated Senior Secondary School',
    schoolPhone: '+91 98765 43210',
    upiVpa: 'svnpublicschool@upi',
    upiPayeeName: 'SVN Public School',
    whatsappMode: 'wa_web',
    whatsappPhoneNumberId: '',
    whatsappToken: '',
    whatsappWebhookUrl: '',
    whatsappWebhookSecret: '',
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
  const [hasWebhookSecret, setHasWebhookSecret] = useState(false);
  const [maskedWebhookSecret, setMaskedWebhookSecret] = useState('');
  const [testQr, setTestQr] = useState('');
  const [sampleUpiLink, setSampleUpiLink] = useState('');
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  // WhatsApp live test & Live QR status
  const [testPhone, setTestPhone] = useState('');
  const [testingWa, setTestingWa] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [waWeb, setWaWeb] = useState({
    status: 'disconnected',
    qrDataUrl: '',
    connectedPhone: '',
    connectedName: '',
    lastError: '',
  });
  const [waWebBusy, setWaWebBusy] = useState(false);

  // Firebase Firestore Hybrid Sync
  const [fbStatus, setFbStatus] = useState(null);
  const [fbSyncing, setFbSyncing] = useState(false);
  const [fbMessage, setFbMessage] = useState('');

  const loadFirebaseStatus = async () => {
    try {
      const s = await api.getFirebaseStatus();
      setFbStatus(s);
    } catch {
      // Ignore if non-admin or unavailable
    }
  };

  const handleSyncFirebase = async () => {
    setFbSyncing(true);
    setFbMessage('');
    try {
      const res = await api.syncFirebase();
      setFbMessage(`✓ Synced ${res.totalDocs} documents to Firestore (${res.projectId}).`);
      await loadFirebaseStatus();
    } catch (err) {
      setFbMessage(`✗ ${err.message}`);
    } finally {
      setFbSyncing(false);
    }
  };

  const loadWaWebStatus = async () => {
    try {
      const s = await api.getWaWebStatus();
      setWaWeb(s);
      return s;
    } catch {
      return null;
    }
  };

  const loadSettings = async () => {
    try {
      const s = await api.getSettings();
      setForm({
        schoolName: s.schoolName,
        schoolTagline: s.schoolTagline,
        schoolPhone: s.schoolPhone,
        upiVpa: s.upiVpa,
        upiPayeeName: s.upiPayeeName,
        whatsappMode: 'wa_web',
        whatsappPhoneNumberId: s.whatsappPhoneNumberId || '',
        whatsappToken: '',
        whatsappWebhookUrl: s.whatsappWebhookUrl || '',
        whatsappWebhookSecret: '',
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
      setHasWebhookSecret(Boolean(s.hasWhatsappWebhookSecret));
      setMaskedWebhookSecret(s.maskedWhatsappWebhookSecret || '');
      setTestQr(s.testQrDataUrl || '');
      setSampleUpiLink(s.sampleUpiLink || '');
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSettings();
    loadWaWebStatus();
    loadFirebaseStatus();
  }, []);

  useEffect(() => {
    if (form.whatsappMode !== 'wa_web' && waWeb.status !== 'connecting' && waWeb.status !== 'qr') {
      return undefined;
    }
    if (waWeb.status !== 'connecting' && waWeb.status !== 'qr') {
      return undefined;
    }
    const timer = setInterval(async () => {
      const next = await loadWaWebStatus();
      if (next?.status === 'connected') {
        onDataChanged?.();
      }
    }, 2200);
    return () => clearInterval(timer);
  }, [form.whatsappMode, waWeb.status]);

  const handleConnectWaWeb = async (resetAuth = false) => {
    setWaWebBusy(true);
    setError('');
    try {
      setForm((p) => ({ ...p, whatsappMode: 'wa_web' }));
      const st = await api.connectWaWeb({ resetAuth, activateMode: true });
      setWaWeb(st);
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setWaWebBusy(false);
    }
  };

  const handleDisconnectWaWeb = async () => {
    setWaWebBusy(true);
    setError('');
    try {
      const st = await api.disconnectWaWeb({ clearAuth: true });
      setWaWeb(st);
      setBanner('Disconnected WhatsApp Web device cleanly.');
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setWaWebBusy(false);
    }
  };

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
      setHasWebhookSecret(Boolean(res.settings.hasWhatsappWebhookSecret));
      setForm((p) => ({ ...p, whatsappToken: '', whatsappWebhookSecret: '' }));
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

  const handleTestWhatsApp = async (e, useHelloWorld = false) => {
    e?.preventDefault?.();
    setTestingWa(true);
    setError('');
    try {
      const res = await api.testWhatsApp({
        phone: testPhone,
        recipientName: 'Test Parent',
        useHelloWorld,
      });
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
                  Option B — Automatic Live Sending Mode
                </legend>
                <div className="grid gap-3">
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-600 bg-emerald-50/60 p-3.5">
                    <input
                      type="radio"
                      name="whatsappMode"
                      value="wa_web"
                      checked={form.whatsappMode === 'wa_web'}
                      onChange={(e) => setForm((p) => ({ ...p, whatsappMode: e.target.value }))}
                      className="mt-1 accent-emerald-600"
                    />
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <span>Live WhatsApp Web (Scan QR)</span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          Active
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Apne school phone ka WhatsApp QR scan karke 10 sec me live connect karein (No Meta approval needed).
                      </span>
                    </div>
                  </label>
                </div>
              </fieldset>

              {form.whatsappMode === 'wa_web' && (
                <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                        <Smartphone className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-extrabold text-slate-900">
                          School WhatsApp Live Device Connection
                        </h3>
                        <p className="text-xs text-slate-600">
                          Status:{' '}
                          <strong
                            className={
                              waWeb.status === 'connected'
                                ? 'text-emerald-700'
                                : waWeb.status === 'error'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }
                          >
                            {waWeb.status === 'connected'
                              ? `Connected ✓ (${waWeb.connectedName || 'WhatsApp'} • ${waWeb.connectedPhone})`
                              : waWeb.status === 'qr'
                                ? 'Waiting for QR Scan...'
                                : waWeb.status === 'connecting'
                                  ? 'Connecting to WhatsApp servers...'
                                  : 'Not Connected'}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {waWeb.status === 'connected' ? (
                        <button
                          type="button"
                          disabled={waWebBusy}
                          onClick={handleDisconnectWaWeb}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Disconnect / Switch Number</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={waWebBusy}
                            onClick={() => handleConnectWaWeb(waWeb.status === 'error')}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {waWebBusy
                                ? 'Starting...'
                                : waWeb.status === 'qr'
                                  ? 'Regenerate QR'
                                  : 'Connect WhatsApp (Show QR)'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={loadWaWebStatus}
                            className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Refresh</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {waWeb.lastError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                      {waWeb.lastError}
                    </div>
                  )}

                  {waWeb.status === 'qr' && waWeb.qrDataUrl && (
                    <div className="flex flex-col items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4 sm:flex-row">
                      <img
                        src={waWeb.qrDataUrl}
                        alt="Scan this QR in WhatsApp Linked Devices"
                        width={200}
                        height={200}
                        className="rounded-xl border border-slate-200 p-1.5 shadow-2xs"
                      />
                      <div className="space-y-2 text-xs text-slate-700">
                        <p className="font-bold text-slate-900">10-Second Scan Steps:</p>
                        <ol className="list-decimal space-y-1 pl-4">
                          <li>Apne school phone me <strong>WhatsApp / WhatsApp Business</strong> kholein.</li>
                          <li>Top right <strong>3 Dots (⋮)</strong> ya <strong>Settings → Linked Devices</strong> par tap karein.</li>
                          <li><strong>Link a Device</strong> dabakar yeh QR code scan karein.</li>
                          <li>Connect hote hi sabhi <strong>Notices, Fee Reminders, Absent Alerts, Homework</strong> aur custom WhatsApp messages live jaane lagenge!</li>
                        </ol>
                      </div>
                    </div>
                  )}

                  {waWeb.status === 'connected' && (
                    <p className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                      ✓ Live WhatsApp active on <strong>{waWeb.connectedPhone}</strong>. Ab aap <strong>Notices</strong>, <strong>Fees</strong>, <strong>Attendance</strong>, aur <strong>WA Live Direct Sender</strong> se seedha parents ke phone par real WhatsApp bhej sakte hain.
                    </p>
                  )}
                </div>
              )}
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
                onClick={(e) => handleTestWhatsApp(e, false)}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{testingWa ? 'Sending...' : 'Send Test WhatsApp'}</span>
              </button>

              {form.whatsappMode === 'cloud_api' && (
                <button
                  type="button"
                  disabled={testingWa}
                  onClick={(e) => handleTestWhatsApp(e, true)}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
                >
                  <span>Test Meta Pre-Approved &quot;hello_world&quot; Template</span>
                </button>
              )}

              {testResult && (
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    String(testResult.provider_status || '').includes('error')
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  <p className="font-bold break-words">
                    Mode: {testResult.delivery_mode} ({testResult.provider_status})
                  </p>
                  {String(testResult.provider_status || '').includes('#132001') && (
                    <p className="mt-1.5 rounded-lg bg-white/80 p-2 text-[11px] font-medium text-red-800">
                      Yeh error isliye aaya kyunki aapke Meta account me abhi custom template (jaise <code>school_notice</code>) create/approve nahi hua hai. Pehle upar wala <strong>&quot;Test Meta Pre-Approved &apos;hello_world&apos; Template&quot;</strong> button click karein, ya Meta Business Manager me templates banayein.
                    </p>
                  )}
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

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-amber-600" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-900">Firebase Firestore Sync</h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  fbStatus?.configured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {fbStatus?.configured ? 'Connected' : 'Not Configured'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Hybrid cloud backup &amp; real-time mirror of admissions, students, fees, notices, and homework.
            </p>

            {fbStatus?.configured ? (
              <div className="mt-3 space-y-2 text-xs text-slate-700">
                <p>
                  Project ID: <strong className="font-mono">{fbStatus.projectId}</strong>
                </p>
                {fbStatus.lastSyncAt && (
                  <p className="text-[11px] text-slate-500">
                    Last sync: {new Date(fbStatus.lastSyncAt).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                {fbStatus?.initError ||
                  'Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON) in server/.env to enable Firestore sync.'}
              </p>
            )}

            <button
              type="button"
              disabled={fbSyncing || !fbStatus?.configured}
              onClick={handleSyncFirebase}
              className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${fbSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{fbSyncing ? 'Syncing to Firestore...' : 'Sync All Data to Firestore'}</span>
            </button>

            {fbMessage && (
              <p
                className={`mt-2.5 rounded-lg p-2 text-xs font-medium ${
                  fbMessage.startsWith('✓')
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-800'
                }`}
              >
                {fbMessage}
              </p>
            )}
          </section>
        </div>
      </form>
    </div>
  );
}
