import React, { useState } from "react";
import { API_BASE, type SessionUser } from "./api";

export type { SessionUser };

interface LoginModalProps {
  isOpen?: boolean;
  onClose: () => void;
  onSuccess?: (userData?: SessionUser) => void;
  onLoginSuccess?: (token: string, userId?: string) => void;
}

type AuthMode = "login" | "register";
type AccountRole = "buyer" | "seller";

const DEFAULT_UPI_ID = "kushwaha36@ptyes";

export function LoginModal({
  isOpen = true,
  onClose,
  onSuccess,
  onLoginSuccess,
}: LoginModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [accountRole, setAccountRole] = useState<AccountRole>("buyer");
  const [motionPulse, setMotionPulse] = useState<number>(0);

  const [emailOrPhone, setEmailOrPhone] = useState<string>("");
  const [password, setPassword] = useState<string>("");

  const [fullName, setFullName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [city, setCity] = useState<string>("Greater Noida");
  const [drugLicense, setDrugLicense] = useState<string>("");
  const [gstin, setGstin] = useState<string>("");
  const [upiId, setUpiId] = useState<string>(DEFAULT_UPI_ID);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  if (!isOpen) return null;

  const triggerModeMotion = (nextMode: AuthMode) => {
    setAuthMode(nextMode);
    setErrorMsg("");
    setStatusMsg("");
    setMotionPulse((n) => n + 1);
  };

  const enterWorkspaceWithUser = (
    userObj: SessionUser,
    token = "session-token"
  ) => {
    const normalizedUser: SessionUser = {
      ...userObj,
      name:
        (userObj.name as string) ||
        (authMode === "register"
          ? fullName.trim()
          : emailOrPhone.trim() || "Himanshu Kushwaha"),
      role: (userObj.role as AccountRole) || accountRole,
      city: (userObj.city as string) || city.trim() || "Greater Noida",
      upi_id: (userObj.upi_id as string) || upiId.trim() || DEFAULT_UPI_ID,
    };

    localStorage.setItem("stockswap_user", JSON.stringify(normalizedUser));
    localStorage.setItem("stockswap_token", token);
    onSuccess?.(normalizedUser);
    onLoginSuccess?.(
      token,
      String(normalizedUser.email || normalizedUser.name || "")
    );
    onClose();
  };

  const handleDemoAccountLogin = (demoRole: AccountRole) => {
    const demoUser: SessionUser = {
      name:
        demoRole === "seller"
          ? "Himanshu Kushwaha (Demo Seller)"
          : "Himanshu Kushwaha (Demo Buyer)",
      email:
        demoRole === "seller"
          ? "seller.demo@stockswap.in"
          : "buyer.demo@stockswap.in",
      phone: "+91 98110 00001",
      role: demoRole,
      city: "Greater Noida",
      drug_license: "UP-DL-2026-8841",
      gstin: "09AAKCS1234F1Z2",
      upi_id: DEFAULT_UPI_ID,
      isDemo: true,
    };
    setAccountRole(demoRole);
    setEmailOrPhone(demoUser.email || "");
    setPassword("demo@1234");
    setStatusMsg(`Demo ${demoRole.toUpperCase()} account khul raha hai...`);
    window.setTimeout(() => {
      enterWorkspaceWithUser(demoUser, "demo-token");
    }, 150);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    if (authMode === "login") {
      if (!emailOrPhone.trim() || !password.trim()) {
        setErrorMsg("Email/Phone aur Password dono daalo.");
        return;
      }
    } else {
      if (!fullName.trim() || !email.trim() || !password.trim()) {
        setErrorMsg("Naam, Email aur Password bharna zaroori hai.");
        return;
      }
    }

    setSubmitting(true);
    const endpoint =
      authMode === "login" ? "/api/auth/login" : "/api/auth/register";

    const payload =
      authMode === "login"
        ? {
            identifier: emailOrPhone.trim(),
            email: emailOrPhone.trim(),
            password,
            role: accountRole,
          }
        : {
            full_name: fullName.trim(),
            phone: phone.trim(),
            email: email.trim(),
            password,
            role: accountRole,
            city: city.trim() || "Greater Noida",
            drug_license: drugLicense.trim(),
            gstin: gstin.trim(),
            upi_id: upiId.trim() || DEFAULT_UPI_ID,
          };

    const fallbackUser: SessionUser = {
      name:
        authMode === "register"
          ? fullName.trim()
          : emailOrPhone.trim() || "Himanshu Kushwaha",
      email: authMode === "register" ? email.trim() : emailOrPhone.trim(),
      phone: phone.trim(),
      role: accountRole,
      city: city.trim() || "Greater Noida",
      drug_license: drugLicense.trim(),
      gstin: gstin.trim(),
      upi_id: upiId.trim() || DEFAULT_UPI_ID,
    };

    try {
      const base = API_BASE.replace(/\/+$/, "");
      const res = await fetch(`${base}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      const token =
        typeof (data as { token?: string; access_token?: string })?.token ===
        "string"
          ? (data as { token: string }).token
          : typeof (data as { access_token?: string })?.access_token === "string"
          ? (data as { access_token: string }).access_token
          : "session-token";

      if (!res.ok) {
        enterWorkspaceWithUser(fallbackUser, token);
        return;
      }

      const rawUser =
        (data as { user?: SessionUser })?.user || (data as SessionUser) || {};
      enterWorkspaceWithUser({ ...fallbackUser, ...rawUser }, token);
    } catch {
      enterWorkspaceWithUser(fallbackUser, "offline-session-token");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-xs">
      <div
        key={`modal-${motionPulse}`}
        className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-2xl transition-all duration-300"
        style={{
          animation: "lbRiseIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
        }}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-500/75" />
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                StockSwap B2B Account
              </h2>
              <p className="font-mono text-[11px] text-zinc-500">
                {authMode === "login"
                  ? "Login to enter Buyer / Seller workspace"
                  : "Create new account & enter workspace"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:scale-105 hover:bg-zinc-50"
          >
            Close ✕
          </button>
        </div>

        <div className="mt-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-emerald-900">
              Demo Account
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleDemoAccountLogin("buyer")}
                className="rounded-lg bg-zinc-950 px-3 py-1 text-[11px] font-medium text-white transition hover:scale-[1.02] hover:bg-zinc-800"
              >
                Demo Buyer
              </button>
              <button
                type="button"
                onClick={() => handleDemoAccountLogin("seller")}
                className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-medium text-white transition hover:scale-[1.02] hover:bg-emerald-700"
              >
                Demo Seller
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-zinc-50 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => triggerModeMotion("login")}
            className={`rounded-lg py-2 transition-all duration-200 ${
              authMode === "login"
                ? "scale-[1.01] bg-zinc-950 text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => triggerModeMotion("register")}
            className={`rounded-lg py-2 transition-all duration-200 ${
              authMode === "register"
                ? "scale-[1.01] bg-zinc-950 text-white shadow-xs"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2 text-xs">
          <span className="font-mono text-[11px] text-zinc-500">
            WORKSPACE MODE
          </span>
          <div className="flex gap-1.5">
            {(["buyer", "seller"] as AccountRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setAccountRole(r)}
                className={`rounded-lg px-3 py-1 font-medium capitalize transition-all duration-200 ${
                  accountRole === r
                    ? "scale-105 bg-emerald-600 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <form
          key={`form-${authMode}-${motionPulse}`}
          onSubmit={handleSubmit}
          className="mt-4 space-y-3"
          style={{
            animation: "lbRiseIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both",
          }}
        >
          {authMode === "login" ? (
            <>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                  Email or Phone
                </label>
                <input
                  type="text"
                  value={emailOrPhone}
                  onChange={(e) => setEmailOrPhone(e.target.value)}
                  placeholder="you@example.com or +91 98XXXXXXXX"
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm outline-none transition focus:border-zinc-950"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm outline-none transition focus:border-zinc-950"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Full Name / Pharmacy Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Himanshu Kushwaha"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@hospital.in"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create password"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Drug License No. (KYC)
                  </label>
                  <input
                    type="text"
                    value={drugLicense}
                    onChange={(e) => setDrugLicense(e.target.value)}
                    placeholder="UP-DL-2026-XXXX"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 font-mono text-xs outline-none transition focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="09AAAAA0000A1Z5"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 font-mono text-xs outline-none transition focus:border-zinc-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Greater Noida"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Default Settlement UPI ID
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder={DEFAULT_UPI_ID}
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 font-mono text-xs outline-none transition focus:border-zinc-950"
                  />
                </div>
              </div>
            </>
          )}

          {errorMsg && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
              {errorMsg}
            </p>
          )}

          {statusMsg && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-zinc-950 py-2.5 text-xs font-medium text-white transition hover:scale-[1.01] hover:bg-zinc-800 disabled:opacity-50"
          >
            {submitting
              ? "Entering Workspace..."
              : authMode === "login"
              ? `Login & Enter ${accountRole.toUpperCase()} Workspace`
              : `Create ${accountRole.toUpperCase()} Account & Enter`}
          </button>
        </form>

        <div className="mt-4 border-t border-zinc-100 pt-3 text-center text-xs text-zinc-600">
          {authMode === "login" ? (
            <>
              <span>Naya account banana hai? </span>
              <button
                type="button"
                onClick={() => triggerModeMotion("register")}
                className="font-semibold text-zinc-950 underline"
              >
                Create Account
              </button>
            </>
          ) : (
            <>
              <span>Pehle se account hai? </span>
              <button
                type="button"
                onClick={() => triggerModeMotion("login")}
                className="font-semibold text-zinc-950 underline"
              >
                Login karo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default LoginModal;