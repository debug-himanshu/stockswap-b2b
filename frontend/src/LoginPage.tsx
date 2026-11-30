import React, { useState } from "react";
import { Medical3DBackground } from "./Medical3DBackground";

interface LoginPageProps {
  onLoginSuccess: (token: string, userId?: string) => void;
}

interface SavedAccount {
  userId: string;
  orgName: string;
  role: "BUYER" | "SELLER";
  emailOrPhone: string;
  password: string;
}

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem("stockswap_accounts");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [authTab, setAuthTab] = useState<"LOGIN" | "SIGNUP">("LOGIN");
  const [role, setRole] = useState<"BUYER" | "SELLER">("BUYER");

  const [userId, setUserId] = useState<string>("USR-2410");
  const [orgName, setOrgName] = useState<string>("");
  const [emailOrPhone, setEmailOrPhone] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");

  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => loadSavedAccounts());
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [infoMsg, setInfoMsg] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");

    const cleanId = userId.trim();
    if (!cleanId) {
      setErrorMsg("Please enter your User ID or Hospital / Blood Bank ID.");
      return;
    }

    const matched = savedAccounts.find(
      (acc) => acc.userId.toLowerCase() === cleanId.toLowerCase()
    );
    if (matched && matched.password && password && matched.password !== password) {
      setErrorMsg("Incorrect password for this account ID.");
      return;
    }

    setLoading(true);
    setTimeout(() => {
      const effectiveRole = matched ? matched.role : role;
      const token = `stockswap_${effectiveRole.toLowerCase()}_${Date.now()}`;
      if (matched?.orgName) {
        localStorage.setItem("stockswap_org_name", matched.orgName);
      }
      onLoginSuccess(token, matched ? matched.userId : cleanId);
      setLoading(false);
    }, 200);
  }

  function handleCreateAccountSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");

    const cleanId = userId.trim();
    const cleanOrg = orgName.trim();
    const cleanContact = emailOrPhone.trim();

    if (!cleanId || !cleanOrg || !cleanContact) {
      setErrorMsg("Please fill User ID, Hospital / Blood Bank Name, and Email or Mobile.");
      return;
    }

    if (!password || password.length < 4) {
      setErrorMsg("Please enter a password (at least 4 characters).");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("Password and Confirm Password do not match.");
      return;
    }

    const exists = savedAccounts.some(
      (acc) => acc.userId.toLowerCase() === cleanId.toLowerCase()
    );
    if (exists) {
      setErrorMsg(`Account ID "${cleanId}" already exists. Switch to Sign In or use another ID.`);
      return;
    }

    const newAccount: SavedAccount = {
      userId: cleanId,
      orgName: cleanOrg,
      role,
      emailOrPhone: cleanContact,
      password,
    };

    const updated = [newAccount, ...savedAccounts];
    setSavedAccounts(updated);
    try {
      localStorage.setItem("stockswap_accounts", JSON.stringify(updated));
      localStorage.setItem("stockswap_org_name", cleanOrg);
    } catch {
      // Ignore storage quota errors
    }

    setLoading(true);
    setTimeout(() => {
      const token = `stockswap_${role.toLowerCase()}_${Date.now()}`;
      onLoginSuccess(token, cleanId);
      setLoading(false);
    }, 200);
  }

  function handleQuickDemoLogin(demoRole: "BUYER" | "SELLER") {
    const demoId = demoRole === "SELLER" ? "SLR-2410" : "USR-2410";
    onLoginSuccess(`demo_${demoRole.toLowerCase()}_token`, demoId);
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-br from-teal-50 via-white to-cyan-50 text-slate-900 flex flex-col justify-center px-4 py-10 med-3d-stage">
      <Medical3DBackground variant="LIGHT" />

      <div className="relative z-10 mx-auto w-full max-w-md rounded-3xl border border-teal-200/80 bg-white/95 p-6 sm:p-8 shadow-xl backdrop-blur-md med-3d-card">
        {/* Medical Brand Header */}
        <div className="text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-bold text-teal-700 med-3d-float">
            <span className="h-2 w-2 rounded-full bg-teal-600" />
            MediSwap &amp; Blood Cold-Chain Portal
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
            {authTab === "LOGIN" ? "Healthcare Portal Sign In" : "Register Medical / Blood Account"}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            {authTab === "LOGIN"
              ? "Verified medicines, surgical equipment & within-40 km blood dispatch"
              : "Create an account for hospitals, pharmacies, blood banks & donors"}
          </p>
        </div>

        {/* Sign In vs Create Account */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-teal-50/80 p-1 border border-teal-200/70">
          <button
            type="button"
            onClick={() => {
              setAuthTab("LOGIN");
              setErrorMsg("");
              setInfoMsg("");
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              authTab === "LOGIN"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab("SIGNUP");
              setErrorMsg("");
              setInfoMsg("");
              if (userId === "USR-2410") {
                setUserId(`MED-${Math.floor(1000 + Math.random() * 9000)}`);
              }
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              authTab === "SIGNUP"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Role Selector */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => setRole("BUYER")}
            className={`rounded-lg py-1.5 text-xs font-bold transition ${
              role === "BUYER"
                ? "bg-white text-teal-800 shadow-sm border border-teal-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Hospital / Buyer
          </button>
          <button
            type="button"
            onClick={() => setRole("SELLER")}
            className={`rounded-lg py-1.5 text-xs font-bold transition ${
              role === "SELLER"
                ? "bg-white text-teal-800 shadow-sm border border-teal-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Pharma / Blood Bank
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-800">
            {infoMsg}
          </div>
        )}

        {authTab === "LOGIN" ? (
          <form onSubmit={handleLoginSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                User / Hospital / Blood Bank ID
              </label>
              <input
                type="text"
                required
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="e.g., USR-2410"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Hospital Email or Emergency Mobile
              </label>
              <input
                type="text"
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                placeholder="pharmacy@hospital.org or +91 98XXXXXXXX"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">Password</label>
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password (or use instant demo below)"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {loading
                ? "Signing in..."
                : `Continue as ${role === "BUYER" ? "Hospital / Buyer" : "Pharma / Blood Bank"}`}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreateAccountSubmit} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">New ID</label>
                <input
                  type="text"
                  required
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="e.g., MED-5012"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {role === "SELLER" ? "Pharma / Blood Bank Name" : "Hospital / Clinic Name"}
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder={role === "SELLER" ? "LifeCare Blood Bank" : "Yatharth / City Hospital"}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Email or Mobile Number</label>
              <input
                type="text"
                required
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                placeholder="care@hospital.in or +91 98XXXXXXXX"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[11px] font-semibold text-teal-700"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 4 chars"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Confirm Password</label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {loading ? "Creating account..." : "Create Healthcare Account"}
            </button>
          </form>
        )}

        {savedAccounts.length > 0 && authTab === "LOGIN" && (
          <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/60 p-3">
            <p className="text-[11px] font-bold text-teal-800">Saved Accounts on This Device</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {savedAccounts.slice(0, 4).map((acc) => (
                <button
                  key={acc.userId}
                  type="button"
                  onClick={() => {
                    setUserId(acc.userId);
                    setRole(acc.role);
                    setEmailOrPhone(acc.emailOrPhone);
                    setInfoMsg(`Selected ${acc.userId} (${acc.orgName})`);
                  }}
                  className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-teal-50"
                >
                  {acc.userId} • {acc.role}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Instant Demo Access
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleQuickDemoLogin("BUYER")}
              className="rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 transition"
            >
              Demo Hospital Buyer
            </button>
            <button
              type="button"
              onClick={() => handleQuickDemoLogin("SELLER")}
              className="rounded-xl border border-cyan-200 bg-cyan-50/70 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition"
            >
              Demo Medical Seller
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
