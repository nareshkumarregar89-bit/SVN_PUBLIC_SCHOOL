import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  MessageCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';

const ROLE_OPTIONS = [
  {
    id: 'admin',
    label: 'Admin',
    hint: 'Full CRM control',
    icon: ShieldCheck,
    idLabel: 'Admin Username',
    idPlaceholder: 'admin',
    secretLabel: 'Admin Password',
    secretPlaceholder: 'Enter admin password',
  },
  {
    id: 'teacher',
    label: 'Teacher',
    hint: 'Class & marks portal',
    icon: GraduationCap,
    idLabel: 'Teacher Username or Phone',
    idPlaceholder: 'teacher1 or 9811110001',
    secretLabel: 'Teacher Password',
    secretPlaceholder: 'Enter teacher password',
  },
  {
    id: 'parent',
    label: 'Parent',
    hint: 'Child progress & fees',
    icon: Users,
    idLabel: 'Parent Username or Mobile Number',
    idPlaceholder: 'e.g. rameshwar1103 or 9876543210',
    secretLabel: 'Parent Password',
    secretPlaceholder: 'Enter your parent password',
  },
];

export default function LoginModal({ open, onClose, onLoginSuccess, initialRole = 'admin' }) {
  const [role, setRole] = useState(initialRole);
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Parent Forgot Password state
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'verify' | 'done'
  const [resetMobile, setResetMobile] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [resetAccounts, setResetAccounts] = useState([]);

  useEffect(() => {
    if (open) {
      setRole(initialRole);
      setForgotMode(false);
      setForgotStep('request');
      setError('');
    }
  }, [open, initialRole]);

  const activeRole = ROLE_OPTIONS.find((r) => r.id === role) || ROLE_OPTIONS[0];

  const handleRoleChange = (nextRole) => {
    setRole(nextRole);
    setIdentifier('');
    setSecret('');
    setError('');
    setForgotMode(false);
    setForgotStep('request');
  };

  const openForgotFlow = () => {
    setForgotMode(true);
    setForgotStep('request');
    const maybeDigits = identifier.replace(/\D/g, '');
    setResetMobile(maybeDigits.length >= 10 ? identifier : '');
    setResetOtp('');
    setNewPassword('');
    setMaskedPhone('');
    setResetAccounts([]);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !secret.trim()) {
      setError('Please enter both fields to sign in.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.login({
        role,
        identifier: identifier.trim(),
        secret: secret.trim(),
      });
      setIdentifier('');
      setSecret('');
      onLoginSuccess?.(res);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.requestParentForgotPassword(resetMobile.trim());
      setMaskedPhone(res.maskedPhone || resetMobile);
      setForgotStep('verify');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.resetParentPassword({
        mobile: resetMobile.trim(),
        otp: resetOtp.trim(),
        newPassword: newPassword.trim(),
      });
      setResetAccounts(res.accounts || []);
      setForgotStep('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const returnToLoginWithResetAccount = () => {
    const firstUsername = resetAccounts.find((a) => a.parentUsername)?.parentUsername;
    setRole('parent');
    setIdentifier(firstUsername || resetMobile.trim());
    setSecret('');
    setForgotMode(false);
    setForgotStep('request');
    setError('');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="crm-login-title"
      title={forgotMode ? 'Reset Parent Password' : 'School CRM Portal Login'}
      subtitle={
        forgotMode
          ? 'Verify your registered WhatsApp mobile number with a 6-digit OTP to set a new password.'
          : 'Sign in as Admin, Teacher, or Parent to access your role dashboard.'
      }
    >
      {forgotMode ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setForgotMode(false);
              setError('');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Parent Sign In</span>
          </button>

          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
            >
              {error}
            </div>
          )}

          {forgotStep === 'request' && (
            <form onSubmit={handleRequestOtp} className="space-y-4" aria-labelledby="crm-login-title">
              <div>
                <label htmlFor="parent-forgot-mobile" className="mb-1 block text-sm font-semibold text-slate-700">
                  Registered Mobile / WhatsApp Number <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <p id="parent-mobile-hint" className="mb-1.5 text-xs text-slate-500">
                  Enter the 10-digit mobile number registered with your child’s school profile.
                </p>
                <input
                  id="parent-forgot-mobile"
                  name="mobile"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="done"
                  required
                  autoFocus
                  aria-describedby="parent-mobile-hint"
                  placeholder="e.g. 9664320534"
                  value={resetMobile}
                  onChange={(e) => {
                    setResetMobile(e.target.value);
                    setError('');
                  }}
                  className="svn-input"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Sending OTP...' : 'Send Reset OTP on WhatsApp'}</span>
              </button>
            </form>
          )}

          {forgotStep === 'verify' && (
            <form onSubmit={handleResetPassword} className="space-y-4" aria-labelledby="crm-login-title">
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
              >
                If <strong>{maskedPhone}</strong> is registered with the school, a 6-digit OTP has been sent to your WhatsApp (valid for 10 minutes). Not receiving it? Ask School Admin to verify your registered number.
              </div>

              <div>
                <label htmlFor="parent-reset-otp" className="mb-1 block text-sm font-semibold text-slate-700">
                  6-Digit OTP <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <p id="parent-otp-hint" className="mb-1.5 text-xs text-slate-500">
                  Enter the 6-digit verification code sent to {maskedPhone}.
                </p>
                <input
                  id="parent-reset-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  enterKeyHint="next"
                  required
                  autoFocus
                  aria-describedby="parent-otp-hint"
                  placeholder="6-digit code"
                  value={resetOtp}
                  onChange={(e) => {
                    setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setError('');
                  }}
                  className="svn-input font-mono text-lg tracking-[0.35em]"
                />
              </div>

              <div>
                <label htmlFor="parent-new-password" className="mb-1 block text-sm font-semibold text-slate-700">
                  New Parent Password <span className="text-red-600" aria-hidden="true">*</span>
                </label>
                <p id="parent-new-pw-hint" className="mb-1.5 text-xs text-slate-500">
                  Choose a strong password (minimum 6 characters).
                </p>
                <div className="relative">
                  <input
                    id="parent-new-password"
                    name="newPassword"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    enterKeyHint="done"
                    required
                    aria-describedby="parent-new-pw-hint"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setError('');
                    }}
                    className="svn-input pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-pressed={showNewPw}
                    aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                    className="absolute top-1/2 right-2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Updating Password...' : 'Reset Password'}</span>
              </button>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep('request');
                    setError('');
                  }}
                  className="font-semibold text-slate-600 hover:underline"
                >
                  Change Mobile Number
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRequestOtp}
                  className="font-bold text-blue-700 hover:underline disabled:opacity-50"
                >
                  Resend OTP
                </button>
              </div>
            </form>
          )}

          {forgotStep === 'done' && (
            <div className="space-y-4">
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
              >
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  <span>Password Reset Successful!</span>
                </div>
                <p className="mt-1.5 text-xs">
                  Your Parent Portal password has been updated. You can now sign in with your new password.
                </p>
                {resetAccounts.length > 0 && (
                  <ul className="mt-2.5 space-y-1 text-xs">
                    {resetAccounts.map((acc) => (
                      <li key={acc.rollNo} className="rounded-lg bg-white px-3 py-1.5 font-medium text-slate-800">
                        {acc.studentName} (Roll {acc.rollNo})
                        {acc.parentUsername ? (
                          <span className="ml-2 font-mono font-bold text-blue-700">
                            • Username: {acc.parentUsername}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="button"
                onClick={returnToLoginWithResetAccount}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Sign In with New Password</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5" aria-labelledby="crm-login-title">
          <fieldset>
            <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Select Your Role
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const checked = role === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer flex-col items-center rounded-xl border p-3 text-center transition ${
                      checked
                        ? 'border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="loginRole"
                      value={opt.id}
                      checked={checked}
                      onChange={() => handleRoleChange(opt.id)}
                      className="sr-only"
                    />
                    <Icon className={`h-5 w-5 ${checked ? 'text-blue-700' : 'text-slate-500'}`} aria-hidden="true" />
                    <span className="mt-1.5 text-xs font-extrabold">{opt.label}</span>
                    <span className="mt-0.5 text-[10px] leading-tight text-slate-500">{opt.hint}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="crm-login-id" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {activeRole.idLabel} <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <input
              id="crm-login-id"
              name="username"
              type="text"
              inputMode="text"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              autoFocus
              placeholder={activeRole.idPlaceholder}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setError('');
              }}
              className="svn-input"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="crm-login-secret" className="block text-sm font-semibold text-slate-700">
                {activeRole.secretLabel} <span className="text-red-600" aria-hidden="true">*</span>
              </label>
              {role === 'parent' && (
                <button
                  type="button"
                  onClick={openForgotFlow}
                  className="text-xs font-bold text-blue-700 hover:underline"
                >
                  Forgot Password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="crm-login-secret"
                name="password"
                type={showSecret ? 'text' : 'password'}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                placeholder={activeRole.secretPlaceholder}
                value={secret}
                onChange={(e) => {
                  setSecret(e.target.value);
                  setError('');
                }}
                className="svn-input pr-12"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-pressed={showSecret}
                aria-label={showSecret ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                {showSecret ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Signing In...' : `Sign In as ${activeRole.label}`}</span>
          </button>
        </form>
      )}
    </ModalDialog>
  );
}
