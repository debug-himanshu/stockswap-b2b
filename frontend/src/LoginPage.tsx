import React, { useState } from 'react';
import { API_BASE } from './api';

interface LoginPageProps {
  onLoginSuccess: (userId: string, role: 'BUYER' | 'SELLER') => void;
}

type PortalView = 'create_account' | 'customer_login' | 'seller_login';
type AuthChannel = 'PASSWORD' | 'OTP';

async function postWithTimeout(
  url: string,
  payload: Record<string, unknown>,
  timeoutMs = 6000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        `Request timed out (${timeoutMs / 1000}s). Backend server (${API_BASE}) is not responding.`
      );
    }
    throw new Error(
      `Failed to fetch (${API_BASE}). Check if FastAPI backend is running on port 8000 and CORS allows localhost:5173.`
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [view, setView] = useState<PortalView>('customer_login');
  const [createRole, setCreateRole] = useState<'BUYER' | 'SELLER'>('BUYER');
  const [authChannel, setAuthChannel] = useState<AuthChannel>('OTP');

  const [userId, setUserId] = useState('');
  const [contactIdentifier, setContactIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');

  const [companyName, setCompanyName] = useState('');
  const [licenseNo, setLicenseNo] = useState('');
  const [gstin, setGstin] = useState('');
  const [hubCity, setHubCity] = useState('Greater Noida');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 12).toFixed(2)),
      ry: Number((nx * 14).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const getActiveRole = (): 'BUYER' | 'SELLER' =>
    view === 'create_account' ? createRole : view === 'seller_login' ? 'SELLER' : 'BUYER';

  const handleSendOtp = async () => {
    setErrorMessage('');
    setStatusMessage('');
    setDevOtpHint('');

    const targetId = (contactIdentifier.trim() || userId.trim()).trim();
    if (!targetId) {
      setErrorMessage('Please enter your Phone No. or Email ID first to send OTP.');
      return;
    }

    setContactIdentifier(targetId);
    const activeRole = getActiveRole();
    const purpose = view === 'create_account' ? 'REGISTER' : 'LOGIN';

    setLoading(true);
    try {
      const res = await postWithTimeout(`${API_BASE}/auth/send-otp`, {
        identifier: targetId,
        purpose,
        role: activeRole,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `Failed to send OTP (${res.status})`);
      }

      setOtpSent(true);
      if (data.dev_otp) {
        setDevOtpHint(String(data.dev_otp));
      }
      setStatusMessage(`OTP sent to ${targetId}. Enter the 6-digit OTP below.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSampleLogin = async (sampleRole: 'BUYER' | 'SELLER') => {
    setErrorMessage('');
    setStatusMessage('');
    const sampleUserId = sampleRole === 'BUYER' ? 'customer.sample.1' : 'seller.sample.1';
    const sampleCompany =
      sampleRole === 'BUYER' ? 'Sample Hospital / Customer' : 'Sample Pharma Seller Hub';
    const samplePassword = 'sample123';

    setUserId(sampleUserId);
    setPassword(samplePassword);
    setLoading(true);

    try {
      let res = await postWithTimeout(`${API_BASE}/auth/login`, {
        user_id: sampleUserId,
        password: samplePassword,
        role: sampleRole,
      });

      if (res.status === 404) {
        const regRes = await postWithTimeout(`${API_BASE}/auth/register`, {
          user_id: sampleUserId,
          company_name: sampleCompany,
          role: sampleRole,
          license_no: sampleRole === 'SELLER' ? 'DL-SAMPLE-101' : '',
          gstin: sampleRole === 'SELLER' ? '09AAACS1234A1Z5' : '',
          hub_city: 'Greater Noida',
          password: samplePassword,
        });
        const regData = await regRes.json().catch(() => ({}));
        if (!regRes.ok && regRes.status !== 409) {
          throw new Error(regData.detail || `Sample setup failed (${regRes.status})`);
        }

        res = await postWithTimeout(`${API_BASE}/auth/login`, {
          user_id: sampleUserId,
          password: samplePassword,
          role: sampleRole,
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `Sample login failed (${res.status})`);
      }

      const finalRole: 'BUYER' | 'SELLER' = data.role === 'SELLER' ? 'SELLER' : 'BUYER';

      try {
        localStorage.setItem('x-stockswap-user-id', sampleUserId);
        localStorage.setItem('x-stockswap-api-key', samplePassword);
        localStorage.setItem('x-stockswap-role', finalRole);
      } catch {
        // Ignore storage restrictions
      }

      onLoginSuccess(sampleUserId, finalRole);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to perform sample login.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const activeRole = getActiveRole();
    const cleanPhoneOrEmail = contactIdentifier.trim();
    const cleanCustomId = userId.trim();
    const cleanPassword = password.trim();
    const cleanCompany = companyName.trim();

    if (authChannel === 'OTP') {
      const identifierForOtp = (cleanPhoneOrEmail || cleanCustomId).trim();
      if (!identifierForOtp) {
        setErrorMessage('Please enter Phone No. or Email ID.');
        return;
      }
      if (!otpCode.trim()) {
        setErrorMessage('Please click Send OTP and enter the 6-digit OTP.');
        return;
      }

      setLoading(true);
      try {
        const res = await postWithTimeout(`${API_BASE}/auth/verify-otp`, {
          identifier: identifierForOtp,
          otp_code: otpCode.trim(),
          purpose: view === 'create_account' ? 'REGISTER' : 'LOGIN',
          role: activeRole,
          user_id: cleanCustomId || identifierForOtp,
          company_name:
            cleanCompany ||
            `${identifierForOtp} ${activeRole === 'BUYER' ? 'Buyer' : 'Seller'}`,
          password: cleanPassword || 'otp_verified',
          license_no: licenseNo.trim(),
          gstin: gstin.trim(),
          hub_city: hubCity.trim() || 'Greater Noida',
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.detail || `OTP verification failed (${res.status})`);
        }

        const finalUserId: string = data.user_id || cleanCustomId || identifierForOtp;
        const finalRole: 'BUYER' | 'SELLER' = data.role === 'SELLER' ? 'SELLER' : 'BUYER';

        try {
          localStorage.setItem('x-stockswap-user-id', finalUserId);
          localStorage.setItem('x-stockswap-api-key', cleanPassword || 'otp_verified');
          localStorage.setItem('x-stockswap-role', finalRole);
        } catch {
          // Ignore storage restrictions
        }

        onLoginSuccess(finalUserId, finalRole);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to verify OTP.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const loginId = (cleanPhoneOrEmail || cleanCustomId).trim();
    if (!loginId || !cleanPassword) {
      setErrorMessage('Please enter Phone No. / Email ID (or User ID) and Password.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = view === 'create_account' ? '/auth/register' : '/auth/login';
      const bodyPayload =
        view === 'create_account'
          ? {
              user_id: cleanCustomId || cleanPhoneOrEmail,
              company_name:
                cleanCompany || `${loginId} ${activeRole === 'BUYER' ? 'Buyer' : 'Seller'}`,
              role: activeRole,
              license_no: licenseNo.trim(),
              gstin: gstin.trim(),
              hub_city: hubCity.trim() || 'Greater Noida',
              password: cleanPassword,
            }
          : {
              user_id: loginId,
              password: cleanPassword,
              role: activeRole,
            };

      const res = await postWithTimeout(`${API_BASE}${endpoint}`, bodyPayload);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `Authentication failed (${res.status})`);
      }

      const finalUserId: string = data.user_id || loginId;
      const finalRole: 'BUYER' | 'SELLER' = data.role === 'SELLER' ? 'SELLER' : 'BUYER';

      try {
        localStorage.setItem('x-stockswap-user-id', finalUserId);
        localStorage.setItem('x-stockswap-api-key', cleanPassword);
        localStorage.setItem('x-stockswap-role', finalRole);
      } catch {
        // Ignore storage restrictions
      }

      onLoginSuccess(finalUserId, finalRole);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setLoading(false);
    }
  };

  const pageHeading =
    view === 'create_account'
      ? `Create ${createRole === 'BUYER' ? 'Buyer' : 'Seller'} Account`
      : view === 'seller_login'
      ? 'Seller Login Page'
      : 'Customer / Buyer Login Page';

  const pageSubtext =
    view === 'create_account'
      ? 'Create ID using Phone No. or Email ID and verify via OTP.'
      : view === 'seller_login'
      ? 'Login via OTP or Password using Phone No. or Email ID.'
      : 'Login via OTP or Password using Phone No. or Email ID.';

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 text-white"
    >
      <style>{`
        @keyframes lpGridScroll3D {
          0% { transform: perspective(900px) rotateX(65deg) translateY(0px); }
          100% { transform: perspective(900px) rotateX(65deg) translateY(48px); }
        }
        @keyframes lpGyroA {
          0% { transform: rotateX(64deg) rotateY(18deg) rotateZ(0deg); }
          100% { transform: rotateX(64deg) rotateY(18deg) rotateZ(360deg); }
        }
        @keyframes lpGyroB {
          0% { transform: rotateX(-52deg) rotateY(28deg) rotateZ(360deg); }
          100% { transform: rotateX(-52deg) rotateY(28deg) rotateZ(0deg); }
        }
        @keyframes lpCapsuleDrift {
          0%, 100% { transform: translate3d(0px, 0px, 16px) rotateZ(-22deg); }
          50% { transform: translate3d(18px, -22px, 44px) rotateZ(-12deg); }
        }
        @keyframes lpSyringeFloat {
          0%, 100% { transform: translate3d(0px, 0px, 24px) rotateZ(-28deg); }
          50% { transform: translate3d(-16px, -20px, 48px) rotateZ(-20deg); }
        }
        @keyframes lpPulseWave {
          0% { transform: scale(0.7); opacity: 0.75; }
          100% { transform: scale(1.85); opacity: 0; }
        }
        .lp-3d-floor {
          animation: lpGridScroll3D 5.5s linear infinite;
        }
        .lp-gyro-a {
          animation: lpGyroA 14s linear infinite;
        }
        .lp-gyro-b {
          animation: lpGyroB 19s linear infinite;
        }
        .lp-capsule-3d {
          animation: lpCapsuleDrift 6.8s ease-in-out infinite;
        }
        .lp-syringe-3d {
          animation: lpSyringeFloat 6s ease-in-out infinite;
        }
        .lp-pulse-3d {
          animation: lpPulseWave 3.2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `}</style>

      {/* Full-Page 3D Animated Clinical & Pharma Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 20% 22%, rgba(20, 184, 166, 0.28), transparent 46%), radial-gradient(circle at 82% 76%, rgba(14, 165, 233, 0.26), transparent 48%), linear-gradient(155deg, #042f2e 0%, #0f172a 55%, #082f49 100%)',
        }}
      >
        <div
          className="lp-3d-floor absolute -inset-x-36 bottom-[-30%] h-[75%]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(45, 212, 191, 0.24) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.24) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            transformOrigin: 'center top',
          }}
        />

        <div
          className="fixed inset-0 flex items-center justify-center"
          style={{
            perspective: '1300px',
            transform: `translate3d(${tilt.ry * 0.8}px, ${tilt.rx * 0.8}px, 0px)`,
            transition: 'transform 150ms ease-out',
          }}
        >
          <div className="lp-gyro-a absolute h-[480px] w-[480px] rounded-full border border-teal-300/25 shadow-[0_0_45px_rgba(45,212,191,0.16)]" />
          <div className="lp-gyro-b absolute h-[390px] w-[390px] rounded-full border border-cyan-300/25 shadow-[0_0_35px_rgba(56,189,248,0.16)]" />
        </div>

        <div
          className="fixed left-[4%] top-[16%] hidden flex-col items-center gap-6 lg:flex"
          style={{
            transform: `translate3d(${tilt.ry * 1.4}px, ${tilt.rx * 1.4}px, 0px)`,
            transition: 'transform 150ms ease-out',
          }}
        >
          <div className="relative flex h-36 w-36 items-center justify-center">
            <span className="lp-pulse-3d absolute h-28 w-28 rounded-full border-2 border-teal-300/40" />
            <div className="relative flex h-28 w-28 flex-col items-center justify-center rounded-3xl border border-white/25 bg-white/10 shadow-2xl backdrop-blur-md">
              <div className="relative h-9 w-9">
                <span className="absolute left-1/2 top-0 h-full w-2.5 -translate-x-1/2 rounded-full bg-teal-300 shadow-[0_0_12px_rgba(94,234,212,0.7)]" />
                <span className="absolute left-0 top-1/2 h-2.5 w-full -translate-y-1/2 rounded-full bg-teal-300 shadow-[0_0_12px_rgba(94,234,212,0.7)]" />
              </div>
              <span className="mt-2 text-[9px] font-bold tracking-widest text-teal-200">
                3D HOSPITAL
              </span>
            </div>
          </div>

          <div
            className="lp-capsule-3d flex h-14 w-32 items-center overflow-hidden rounded-full border border-white/30 shadow-xl backdrop-blur-sm"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.85) 0%, rgba(204,251,241,0.7) 48%, rgba(13,148,136,0.85) 52%, rgba(15,118,110,0.95) 100%)',
            }}
          >
            <div className="flex h-full w-1/2 items-center justify-center border-r border-slate-900/10" />
            <div className="flex h-full w-1/2 items-center justify-center">
              <span className="text-[9px] font-bold tracking-widest text-white">RX • 3D</span>
            </div>
          </div>
        </div>

        <div
          className="fixed bottom-[16%] right-[4%] hidden flex-col items-center gap-6 lg:flex"
          style={{
            transform: `translate3d(${-tilt.ry * 1.4}px, ${-tilt.rx * 1.4}px, 0px)`,
            transition: 'transform 150ms ease-out',
          }}
        >
          <div className="lp-syringe-3d rounded-3xl border border-cyan-300/30 bg-white/10 p-4 shadow-2xl backdrop-blur-md">
            <svg viewBox="0 0 240 96" className="h-20 w-48 overflow-visible">
              <line x1="176" y1="48" x2="226" y2="48" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
              <rect x="158" y="40" width="18" height="16" rx="4" fill="#2dd4bf" />
              <rect
                x="66"
                y="30"
                width="92"
                height="36"
                rx="8"
                fill="rgba(255,255,255,0.16)"
                stroke="#67e8f9"
                strokeWidth="2.5"
              />
              <rect x="70" y="34" width="60" height="28" rx="5" fill="#14b8a6" fillOpacity="0.72" />
              <rect x="20" y="44" width="46" height="8" rx="3" fill="#cbd5e1" />
              <rect x="10" y="30" width="10" height="36" rx="3" fill="#38bdf8" />
              <circle cx="232" cy="56" r="5" fill="#5eead4" />
            </svg>
            <p className="mt-1 text-center text-[9px] font-bold tracking-widest text-cyan-200">
              3D INJECTION
            </p>
          </div>
        </div>
      </div>

      {/* Transparent Glassmorphic Login Card */}
      <div
        className="relative z-10 w-full max-w-md rounded-3xl border border-white/30 bg-slate-900/55 p-6 text-white shadow-2xl backdrop-blur-xl sm:p-8"
        style={{
          transform: `perspective(1200px) rotateX(${tilt.rx * 0.35}deg) rotateY(${tilt.ry * 0.35}deg)`,
          transition: 'transform 150ms ease-out',
        }}
      >
        <div className="mb-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-300/35 bg-teal-400/15 px-3 py-1 text-[11px] font-semibold tracking-wider text-teal-200">
            <span className="h-2 w-2 rounded-full bg-teal-300" />
            STOCKSWAP B2B • PHONE / EMAIL & OTP AUTH
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">{pageHeading}</h1>
          <p className="mt-0.5 text-xs text-slate-300">{pageSubtext}</p>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/20 bg-white/10 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              setView('customer_login');
              setErrorMessage('');
              setStatusMessage('');
            }}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              view === 'customer_login'
                ? 'bg-teal-400 text-slate-950 shadow-sm'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            Customer Login
          </button>
          <button
            type="button"
            onClick={() => {
              setView('seller_login');
              setErrorMessage('');
              setStatusMessage('');
            }}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              view === 'seller_login'
                ? 'bg-teal-400 text-slate-950 shadow-sm'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            Seller Login
          </button>
          <button
            type="button"
            onClick={() => {
              setView('create_account');
              setErrorMessage('');
              setStatusMessage('');
            }}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              view === 'create_account'
                ? 'bg-teal-400 text-slate-950 shadow-sm'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Auth Mode Toggle: OTP vs Password */}
        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-white/5 p-1">
          <button
            type="button"
            onClick={() => {
              setAuthChannel('OTP');
              setErrorMessage('');
            }}
            className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
              authChannel === 'OTP'
                ? 'bg-cyan-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Phone / Email + OTP
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthChannel('PASSWORD');
              setErrorMessage('');
            }}
            className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
              authChannel === 'PASSWORD'
                ? 'bg-cyan-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            ID + Password
          </button>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-300/25 bg-teal-400/10 px-3 py-2 backdrop-blur-md">
          <span className="text-[11px] font-semibold text-teal-100">Quick Sample Login:</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSampleLogin('BUYER')}
              className="rounded-lg border border-teal-300/40 bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-teal-400/25 disabled:opacity-50"
            >
              Sample Customer
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSampleLogin('SELLER')}
              className="rounded-lg border border-teal-300/40 bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-teal-400/25 disabled:opacity-50"
            >
              Sample Seller
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="mb-3 rounded-xl border border-teal-300/35 bg-teal-500/20 px-4 py-2.5 text-xs text-teal-100">
            {statusMessage}
            {devOtpHint && (
              <span className="ml-1 font-bold text-cyan-200">(Demo OTP: {devOtpHint})</span>
            )}
          </div>
        )}

        {errorMessage && (
          <div className="mb-3 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-3 text-xs text-rose-100">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {view === 'create_account' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-200">
                Create Account As
              </label>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/20 bg-white/10 p-1">
                <button
                  type="button"
                  onClick={() => setCreateRole('BUYER')}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    createRole === 'BUYER'
                      ? 'bg-teal-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Buyer / Customer
                </button>
                <button
                  type="button"
                  onClick={() => setCreateRole('SELLER')}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    createRole === 'SELLER'
                      ? 'bg-teal-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Seller
                </button>
              </div>
            </div>
          )}

          {/* Phone No. or Email ID Input */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-200">
              Phone No. or Email ID
            </label>
            <input
              type="text"
              required
              value={contactIdentifier}
              onChange={(e) => setContactIdentifier(e.target.value)}
              placeholder="e.g. +91 9876543210 or name@hospital.com"
              className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition focus:border-teal-300 focus:ring-2 focus:ring-teal-400/25"
            />
          </div>

          {view === 'create_account' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-200">
                Custom User ID (Optional — defaults to Phone/Email)
              </label>
              <input
                type="text"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="e.g. himanshu.buyer"
                className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition focus:border-teal-300"
              />
            </div>
          )}

          {authChannel === 'OTP' ? (
            <div className="space-y-2 rounded-xl border border-cyan-300/25 bg-cyan-400/10 p-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-cyan-100">6-Digit OTP</label>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSendOtp}
                  className="rounded-lg bg-cyan-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
                >
                  {otpSent ? 'Resend OTP' : 'Send OTP'}
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-sm tracking-widest text-white placeholder-slate-400 outline-none focus:border-cyan-300"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-200">
                Enter Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Password"
                  className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 pr-16 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition focus:border-teal-300"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-[11px] font-semibold text-teal-200 hover:bg-white/10"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}

          {view === 'create_account' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  {createRole === 'BUYER'
                    ? 'Customer / Hospital / Buyer Name'
                    : 'Seller / Pharmacy / Distributor Name'}
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Enter firm or customer name"
                  className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition focus:border-teal-300"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    Drug License No.
                  </label>
                  <input
                    type="text"
                    value={licenseNo}
                    onChange={(e) => setLicenseNo(e.target.value)}
                    placeholder="e.g. DL-20841"
                    className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition focus:border-teal-300"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-200">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="15-char GSTIN"
                    className="w-full rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md transition focus:border-teal-300"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Operating Hub (All India)
                </label>
                <select
                  value={hubCity}
                  onChange={(e) => setHubCity(e.target.value)}
                  className="w-full rounded-xl border border-white/25 bg-slate-900/75 px-3.5 py-2 text-sm text-white outline-none backdrop-blur-md transition focus:border-teal-300"
                >
                  <optgroup label="Delhi NCR & Uttar Pradesh">
                    <option value="Greater Noida">Greater Noida</option>
                    <option value="Noida">Noida</option>
                    <option value="Ghaziabad">Ghaziabad</option>
                    <option value="Delhi NCR">Delhi NCR</option>
                    <option value="Lucknow">Lucknow</option>
                    <option value="Prayagraj">Prayagraj</option>
                    <option value="Agra">Agra</option>
                    <option value="Varanasi">Varanasi</option>
                    <option value="Kanpur">Kanpur</option>
                  </optgroup>
                  <optgroup label="West & Central India">
                    <option value="Mumbai">Mumbai</option>
                    <option value="Pune">Pune</option>
                    <option value="Ahmedabad">Ahmedabad</option>
                    <option value="Vadodara">Vadodara</option>
                    <option value="Surat">Surat</option>
                    <option value="Indore">Indore</option>
                    <option value="Nagpur">Nagpur</option>
                  </optgroup>
                  <optgroup label="South India">
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Bengaluru">Bengaluru</option>
                    <option value="Chennai">Chennai</option>
                    <option value="Kochi">Kochi</option>
                    <option value="Visakhapatnam">Visakhapatnam</option>
                  </optgroup>
                  <optgroup label="North & East India">
                    <option value="Chandigarh">Chandigarh</option>
                    <option value="Jaipur">Jaipur</option>
                    <option value="Kolkata">Kolkata</option>
                    <option value="Bhubaneswar">Bhubaneswar</option>
                    <option value="Guwahati">Guwahati</option>
                  </optgroup>
                </select>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full rounded-xl bg-teal-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
            style={{ boxShadow: '0 10px 26px rgba(45, 212, 191, 0.35)' }}
          >
            {loading
              ? 'Please wait...'
              : view === 'create_account'
              ? authChannel === 'OTP'
                ? `Verify OTP & Create ${createRole === 'BUYER' ? 'Buyer' : 'Seller'} Account`
                : `Create ${createRole === 'BUYER' ? 'Buyer' : 'Seller'} Account & Enter`
              : authChannel === 'OTP'
              ? 'Verify OTP & Login'
              : view === 'seller_login'
              ? 'Seller Login & Enter'
              : 'Customer Login & Enter'}
          </button>
        </form>
      </div>
    </div>
  );
}