import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { API_BASE, type SessionUser } from "./api";

export interface CreateAccountPageProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSwitchToLogin?: () => void;
  onSuccess?: (userData?: SessionUser) => void;
  onLoginSuccess?: (token: string, userId?: string) => void;
}

type AccountRole = "buyer" | "seller";

const DEFAULT_UPI_ID = "kushwaha36@ptyes";

function Medical3DAuthCanvas() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 6.5;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 1.0);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0x059669, 1.35);
    dirLight.position.set(5, 6, 7);
    scene.add(dirLight);

    const bgGroup = new THREE.Group();
    scene.add(bgGroup);

    // 1. 3D Medical Cross in background
    const crossGroup = new THREE.Group();
    const crossMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      transparent: true,
      opacity: 0.24,
      roughness: 0.3,
    });
    const crossWireMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });

    const vBarGeo = new THREE.BoxGeometry(0.55, 1.8, 0.42);
    const hBarGeo = new THREE.BoxGeometry(1.8, 0.55, 0.42);
    crossGroup.add(
      new THREE.Mesh(vBarGeo, crossMat),
      new THREE.Mesh(hBarGeo, crossMat),
      new THREE.Mesh(vBarGeo, crossWireMat),
      new THREE.Mesh(hBarGeo, crossWireMat)
    );
    crossGroup.position.set(-2.6, 0.3, -1.2);
    bgGroup.add(crossGroup);

    // 2. Orbiting 3D Medicine Capsules across background
    const capsules: {
      group: THREE.Group;
      angle: number;
      radiusX: number;
      radiusY: number;
      speed: number;
    }[] = [];
    const capColors = [0x059669, 0x0284c7, 0x10b981, 0x18181b];

    for (let i = 0; i < 4; i++) {
      const capGroup = new THREE.Group();
      const topGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.38, 18);
      const botGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.38, 18);
      const topMat = new THREE.MeshStandardMaterial({
        color: capColors[i % capColors.length],
        transparent: true,
        opacity: 0.32,
      });
      const botMat = new THREE.MeshStandardMaterial({
        color: 0xe4e4e7,
        transparent: true,
        opacity: 0.32,
      });

      const topMesh = new THREE.Mesh(topGeo, topMat);
      topMesh.position.y = 0.19;
      const botMesh = new THREE.Mesh(botGeo, botMat);
      botMesh.position.y = -0.19;

      capGroup.add(topMesh, botMesh);
      capGroup.rotation.z = Math.PI / 5 + i * 0.4;
      bgGroup.add(capGroup);

      capsules.push({
        group: capGroup,
        angle: (i * Math.PI) / 2,
        radiusX: 3.4 + (i % 2) * 1.1,
        radiusY: 1.9 + (i % 3) * 0.55,
        speed: 0.28 + i * 0.06,
      });
    }

    // 3. Diagnostic Scanner Rings
    const ring1Geo = new THREE.TorusGeometry(3.2, 0.015, 16, 120);
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0x059669,
      transparent: true,
      opacity: 0.22,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI / 2.8;
    ring1.position.set(1.8, -0.4, -1.5);
    bgGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(4.1, 0.012, 16, 120);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x18181b,
      transparent: true,
      opacity: 0.12,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.position.set(-1.2, 0.6, -2.0);
    bgGroup.add(ring2);

    // 4. Floating Molecular Particles
    const count = 220;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: 0x059669,
      size: 0.045,
      transparent: true,
      opacity: 0.45,
    });
    const pts = new THREE.Points(ptsGeo, ptsMat);
    bgGroup.add(pts);

    let pointerX = 0;
    let pointerY = 0;
    const onMove = (e: MouseEvent) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 0.9;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 0.9;
    };
    window.addEventListener("mousemove", onMove, { passive: true });

    let rafId = 0;
    const start = performance.now();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = (performance.now() - start) * 0.001;

      crossGroup.rotation.y = t * 0.55;
      crossGroup.rotation.x = Math.sin(t * 1.1) * 0.25;
      crossGroup.position.y = 0.3 + Math.sin(t * 1.8) * 0.22;

      capsules.forEach((c, idx) => {
        const a = c.angle + t * c.speed;
        c.group.position.x = Math.cos(a) * c.radiusX;
        c.group.position.y = Math.sin(a) * c.radiusY;
        c.group.position.z = Math.sin(t * 1.5 + idx) * 1.1 - 0.6;
        c.group.rotation.x += 0.012;
        c.group.rotation.y += 0.016;
      });

      ring1.rotation.z = t * 0.22;
      ring2.rotation.y = -t * 0.16;
      pts.rotation.y = t * 0.04;

      bgGroup.rotation.y += (pointerX - bgGroup.rotation.y) * 0.04;
      bgGroup.rotation.x += (-pointerY - bgGroup.rotation.x) * 0.04;

      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}

export function CreateAccountPage({
  isOpen = true,
  onClose,
  onSwitchToLogin,
  onSuccess,
  onLoginSuccess,
}: CreateAccountPageProps) {
  const [accountRole, setAccountRole] = useState<AccountRole>("seller");
  const [fullName, setFullName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [city, setCity] = useState<string>("Greater Noida");
  const [drugLicense, setDrugLicense] = useState<string>("");
  const [gstin, setGstin] = useState<string>("");
  const [upiId, setUpiId] = useState<string>(DEFAULT_UPI_ID);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string>("");

  if (!isOpen) return null;

  const closeView = () => {
    onClose?.();
  };

  const enterWorkspace = (userObj: SessionUser, token = "session-token") => {
    const normalized: SessionUser = {
      ...userObj,
      name: (userObj.name as string) || fullName.trim() || "Himanshu Kushwaha",
      role: (userObj.role as AccountRole) || accountRole,
      city: (userObj.city as string) || city.trim() || "Greater Noida",
      upi_id: (userObj.upi_id as string) || upiId.trim() || DEFAULT_UPI_ID,
    };
    localStorage.setItem("stockswap_user", JSON.stringify(normalized));
    localStorage.setItem("stockswap_token", token);
    onSuccess?.(normalized);
    onLoginSuccess?.(token, String(normalized.email || normalized.name || ""));
    closeView();
  };

  const handleDemoCreate = (demoRole: AccountRole) => {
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
    setFullName(demoUser.name || "");
    setPhone(demoUser.phone || "");
    setEmail(demoUser.email || "");
    setStatusMsg(
      `Demo ${demoRole.toUpperCase()} account ready — website khul rahi hai...`
    );
    window.setTimeout(() => enterWorkspace(demoUser, "demo-token"), 150);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    if (!fullName.trim() || !email.trim() || !password.trim()) {
      setErrorMsg("Full Name, Email aur Password bharna zaroori hai.");
      return;
    }

    setSubmitting(true);
    const fallbackUser: SessionUser = {
      name: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      role: accountRole,
      city: city.trim() || "Greater Noida",
      drug_license: drugLicense.trim(),
      gstin: gstin.trim(),
      upi_id: upiId.trim() || DEFAULT_UPI_ID,
    };

    try {
      const base = API_BASE.replace(/\/+$/, "");
      const res = await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
          role: accountRole,
          city: city.trim() || "Greater Noida",
          drug_license: drugLicense.trim(),
          gstin: gstin.trim(),
          upi_id: upiId.trim() || DEFAULT_UPI_ID,
        }),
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
        enterWorkspace(fallbackUser, token);
        return;
      }
      const rawUser =
        (data as { user?: SessionUser })?.user || (data as SessionUser) || {};
      enterWorkspace({ ...fallbackUser, ...rawUser }, token);
    } catch {
      enterWorkspace(fallbackUser, "offline-session-token");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="lb-grid-bg fixed inset-0 z-50 overflow-y-auto bg-white/80 text-zinc-950 backdrop-blur-[2px]">
      {/* Full-Screen 3D Medical Animation in Background */}
      <Medical3DAuthCanvas />

      <div className="relative z-10 flex min-h-screen items-center justify-center p-4">
        <div
          className="w-full max-w-lg rounded-3xl border border-zinc-200/90 bg-white/92 p-6 text-zinc-950 shadow-2xl backdrop-blur-md sm:p-8"
          style={{
            animation: "lbRiseIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
          }}
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-500/75" />
              <div>
                <h1 className="text-base font-semibold tracking-tight sm:text-lg">
                  StockSwap B2B — Create Account Page
                </h1>
                <p className="font-mono text-[11px] text-zinc-500">
                  Register Buyer / Seller account &amp; KYC
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-800">
              {accountRole.toUpperCase()}
            </span>
          </div>

          {/* Demo Account Quick Access */}
          <div className="mt-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase text-emerald-900">
                Demo Account
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDemoCreate("buyer")}
                  className="rounded-xl bg-zinc-950 px-3 py-1.5 text-[11px] font-medium text-white transition hover:scale-[1.03] hover:bg-zinc-800"
                >
                  Demo Buyer →
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoCreate("seller")}
                  className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white transition hover:scale-[1.03] hover:bg-emerald-700"
                >
                  Demo Seller →
                </button>
              </div>
            </div>
          </div>

          {/* Role Selector */}
          <div className="mt-3.5 flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2 text-xs">
            <span className="font-mono text-[11px] text-zinc-500">
              ACCOUNT TYPE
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
                      : "border border-zinc-200 bg-white text-zinc-700"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                  Full Name / Pharmacy
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Himanshu Kushwaha"
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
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
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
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
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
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
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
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
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none transition focus:border-zinc-950"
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
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none transition focus:border-zinc-950"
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
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-950"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                  UPI ID
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder={DEFAULT_UPI_ID}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none transition focus:border-zinc-950"
                />
              </div>
            </div>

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
              className="w-full rounded-xl bg-zinc-950 py-2.5 text-xs font-semibold text-white transition hover:scale-[1.01] hover:bg-zinc-800 disabled:opacity-50"
            >
              {submitting
                ? "Creating & Entering..."
                : `Create ${accountRole.toUpperCase()} Account & Enter Website →`}
            </button>
          </form>

          {onSwitchToLogin && (
            <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-600">
              <span>Pehle se account hai?</span>
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-1.5 font-semibold text-zinc-950 transition hover:bg-zinc-100"
              >
                ← Login Page
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CreateAccountPage;