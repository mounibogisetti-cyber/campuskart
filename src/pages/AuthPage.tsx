import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '@/src/context/AppContext';
import { YEAR_OF_STUDY_OPTIONS, getEmailDomain, isDomainRecognized } from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import {
  loginStudent,
  loginWithGoogle,
  registerStudent,
  requestPasswordReset,
} from '@/src/services/authService';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = (searchParams.get('mode') as AuthMode) || 'login';
  const [mode, setMode] = useState<AuthMode>(
    ['login', 'register', 'reset'].includes(initialMode) ? initialMode : 'login'
  );
  const { settings, showToast, refreshProfile } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [department, setDepartment] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState(YEAR_OF_STUDY_OPTIONS[0]);
  const [phone, setPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const emailDomain = getEmailDomain(email);
  const domainRecognized = emailDomain ? isDomainRecognized(emailDomain, settings.approvedDomains) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        if (!email.trim() || !password) {
          throw new Error('Enter both your email and password.');
        }
        await loginStudent(email, password);
        await refreshProfile();
        showToast('Signed in to CampusKart.', 'success');
        navigate(from, { replace: true });
      } else if (mode === 'register') {
        if (!settings.allowPublicRegistration) {
          throw new Error('New student registrations are temporarily paused by an administrator.');
        }
        if (fullName.trim().length < 2) throw new Error('Please enter your full name.');
        if (!email.includes('@')) throw new Error('Please enter a valid email address.');
        if (password.length < 6) throw new Error('Password must be at least 6 characters.');
        if (collegeName.trim().length < 2) throw new Error('Please enter your college name.');
        if (!department.trim()) throw new Error('Please enter your department.');
        await registerStudent({
          fullName,
          email,
          password,
          collegeName,
          department,
          yearOfStudy,
          phone,
        });
        await refreshProfile();
        showToast('Account created! Please verify your email inbox to publish listings.', 'success');
        navigate('/dashboard', { replace: true });
      } else {
        if (!email.includes('@')) throw new Error('Please enter your registered email address.');
        await requestPasswordReset(email);
        setNotice('Password reset instructions have been sent to your email address.');
      }
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      await refreshProfile();
      showToast('Signed in with Google.', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[520px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
          {mode === 'login' && 'Sign in to CampusKart'}
          {mode === 'register' && 'Create your student account'}
          {mode === 'reset' && 'Reset your password'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {mode === 'login' && 'Access your listings, messages, rentals, and exchanges.'}
          {mode === 'register' && 'Use your college email to get verified and start publishing listings.'}
          {mode === 'reset' && 'We will send a password reset link to your email.'}
        </p>

        {/* Mode switch */}
        <div className="mt-6 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError('');
              setNotice('');
            }}
            className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError('');
              setNotice('');
            }}
            className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {notice && (
          <div className="mt-5 p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#14532D]">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" className="block text-sm font-medium text-slate-800 mb-1">
                Full name
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-slate-800 mb-1">
              {mode === 'register' ? 'College email address' : 'Email address'}
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@iitb.ac.in"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
            {mode === 'register' && emailDomain && (
              <p
                className={`mt-1.5 text-xs ${
                  domainRecognized ? 'text-[#166534]' : 'text-amber-700'
                }`}
              >
                {domainRecognized
                  ? `Recognized college domain (@${emailDomain}). After verifying your email, submit your campus ID note in Dashboard for admin approval to publish.`
                  : `Domain @${emailDomain} is not listed yet. You can still browse, save items, and request manual campus verification from your dashboard.`}
              </p>
            )}
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError('');
                      setNotice('');
                    }}
                    className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-college" className="block text-sm font-medium text-slate-800 mb-1">
                  College or university name
                </label>
                <input
                  id="auth-college"
                  type="text"
                  required
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="IIT Bombay"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="auth-dept" className="block text-sm font-medium text-slate-800 mb-1">
                    Department
                  </label>
                  <input
                    id="auth-dept"
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Mechanical Eng."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-year" className="block text-sm font-medium text-slate-800 mb-1">
                    Year of study
                  </label>
                  <select
                    id="auth-year"
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    {YEAR_OF_STUDY_OPTIONS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="auth-phone" className="block text-sm font-medium text-slate-800 mb-1">
                  Phone number <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Stored privately. Never displayed publicly on your listings.
                </p>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign in'
              : mode === 'register'
              ? 'Create account'
              : 'Send reset link'}
          </button>
        </form>

        {mode !== 'reset' && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px bg-slate-200 flex-1" />
              <span className="text-xs text-slate-500">or</span>
              <div className="h-px bg-slate-200 flex-1" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>
          </>
        )}

        {mode === 'reset' && (
          <button
            type="button"
            onClick={() => setMode('login')}
            className="mt-4 w-full text-center text-sm text-[#14532D] font-medium hover:underline cursor-pointer"
          >
            Back to sign in
          </button>
        )}
      </div>

      <p className="mt-5 text-center text-xs text-slate-500">
        Approved email endings currently include{' '}
        {settings.approvedDomains.slice(0, 5).map((d) => `@${d}`).join(', ')}
        {settings.approvedDomains.length > 5 ? ` and ${settings.approvedDomains.length - 5} more.` : '.'}
      </p>
    </div>
  );
}
