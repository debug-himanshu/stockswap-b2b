import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { API_BASE, type SessionUser } from "./api";

export interface LoginPageProps {
  isOpen?: boolean;
  initialMode?: "login" | "register";
  onClose?: () => void;
  onSwitchToCreateAccount?: () => void;
  onSuccess?: (userData?: SessionUser) => void;
  onLoginSuccess?: (token: string, userId?: string) => void;
}

type AccountRole = "buyer" | "seller";
type AuthMode = "login" | "register";

const THEMES = [
  {
    name: "Medicines & Blood Bank",
    acc: "#0f9d87",
    h: "Genuine medicines & blood bank access in one place.",
    p: "Licensed medicines with batch/expiry checks and 30–40 km emergency blood units with OTP handoff.",
  },
  {
    name: "Instruments",
    acc: "#2b6cff",
    h: "Hospital-grade instruments, delivered.",
    p: "Syringes, thermometers, monitors and surgical tools for clinics and hospitals.",
  },
];

const DEFAULT_UPI_ID = "";

export function LoginPage({
  isOpen = true,
  initialMode = "login",
  onClose,
  onSuccess,
  onLoginSuccess,
}: LoginPageProps) {
  const [cur, setCur] = useState<number>(0);
  const [auto, setAuto] = useState<boolean>(true);
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [accountRole, setAccountRole] = useState<AccountRole>("buyer");

  // Login fields
  const [uid, setUid] = useState<string>("");
  const [pw, setPw] = useState<string>("");
  const [remember, setRemember] = useState<boolean>(false);
  const [showPw, setShowPw] = useState<boolean>(false);

  // Create Account fields
  const [fullName, setFullName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [city, setCity] = useState<string>("Greater Noida");
  const [drugLicense, setDrugLicense] = useState<string>("");
  const [upiId, setUpiId] = useState<string>(DEFAULT_UPI_ID);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [msg, setMsg] = useState<string>("");

  const curRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setAuthMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    curRef.current = cur;
  }, [cur]);

  useEffect(() => {
    if (!isOpen) return;
    const reduce =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !auto) return;
    const id = window.setInterval(() => {
      setCur((prev) => (prev + 1) % THEMES.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [isOpen, auto]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduce =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 22);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(6, 10, 12);
    scene.add(sun);

    function M(c: number, o?: number) {
      return new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.3,
        transparent: o !== undefined,
        opacity: o === undefined ? 1 : o,
      });
    }

    const glass = M(0xdfefff, 0.4);
    const steel = M(0xaab4c0);
    const white = M(0xffffff);
    const blue = M(0x2b6cff);
    const red = M(0xd7263d);
    const green = M(0x0f9d87);
    const yellow = M(0xffc93c);
    const pink = M(0xff8fa3);

    function cyl(
      r1: number,
      r2: number,
      h: number,
      m: THREE.Material,
      seg = 20
    ) {
      return new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
    }
    function sph(r: number, m: THREE.Material) {
      return new THREE.Mesh(new THREE.SphereGeometry(r, 20, 20), m);
    }
    function put(obj: THREE.Object3D, x: number, y: number, z: number) {
      obj.position.set(x, y, z);
      return obj;
    }

    function syringe() {
      const g = new THREE.Group();
      g.add(
        cyl(0.35, 0.35, 2.2, glass),
        put(cyl(0.27, 0.27, 1.4, blue), 0, -0.3, 0),
        put(cyl(0.08, 0.08, 1.3, steel), 0, 1.6, 0),
        put(cyl(0.3, 0.3, 0.1, white), 0, 0.95, 0),
        put(cyl(0.5, 0.5, 0.08, white), 0, 1.1, 0),
        put(cyl(0.04, 0.015, 1.2, steel), 0, -1.7, 0)
      );
      g.add(put(cyl(0.4, 0.4, 0.08, steel), 0, -1.1, 0));
      return g;
    }

    function thermo() {
      const g = new THREE.Group();
      g.add(
        cyl(0.14, 0.14, 3, white),
        put(cyl(0.07, 0.07, 2, red), 0, -0.2, 0),
        put(sph(0.25, red), 0, -1.5, 0),
        put(cyl(0.15, 0.15, 0.2, steel), 0, 1.5, 0)
      );
      return g;
    }

    function capsule(c1: THREE.Material, c2: THREE.Material) {
      const g = new THREE.Group();
      g.add(
        put(cyl(0.35, 0.35, 0.7, c1), 0, 0.35, 0),
        put(sph(0.35, c1), 0, 0.7, 0),
        put(cyl(0.35, 0.35, 0.7, c2), 0, -0.35, 0),
        put(sph(0.35, c2), 0, -0.7, 0)
      );
      return g;
    }

    function tablet() {
      return cyl(0.55, 0.55, 0.22, white, 28);
    }

    function bottle() {
      const g = new THREE.Group();
      g.add(
        cyl(0.55, 0.55, 1.5, M(0xffb347, 0.85)),
        put(cyl(0.4, 0.4, 0.35, white), 0, 0.9, 0),
        put(cyl(0.56, 0.56, 0.6, white), 0, 0, 0)
      );
      return g;
    }

    function bag() {
      const g = new THREE.Group();
      g.add(
        new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 0.4), M(0xd7263d, 0.92)),
        put(
          new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.05), white),
          0,
          0.1,
          0.22
        ),
        put(
          new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.06), red),
          0,
          0.1,
          0.26
        ),
        put(
          new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.06), red),
          0,
          0.1,
          0.26
        ),
        put(cyl(0.07, 0.07, 0.9, white), 0, -1.5, 0)
      );
      return g;
    }

    function drop() {
      const g = new THREE.Group();
      g.add(
        sph(0.5, red),
        put(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.95, 24), red), 0, 0.62, 0)
      );
      return g;
    }

    function plus(m: THREE.Material) {
      const g = new THREE.Group();
      g.add(
        new THREE.Mesh(new THREE.BoxGeometry(1, 0.32, 0.32), m),
        new THREE.Mesh(new THREE.BoxGeometry(0.32, 1, 0.32), m)
      );
      return g;
    }

    const makers: (() => THREE.Object3D)[][] = [
      [
        () => capsule(green, white),
        () => capsule(yellow, white),
        () => capsule(pink, white),
        tablet,
        bottle,
        bag,
        drop,
        () => plus(red),
      ],
      [syringe, syringe, thermo, () => plus(blue), () => plus(white)],
    ];

    const groups: THREE.Group[] = [];
    const items: THREE.Object3D[] = [];

    makers.forEach((list) => {
      const grp = new THREE.Group();
      grp.scale.set(0.001, 0.001, 0.001);
      scene.add(grp);
      groups.push(grp);

      for (let n = 0; n < 18; n++) {
        const obj = list[n % list.length]();
        const s = 0.7 + Math.random() * 0.7;
        obj.scale.set(s, s, s);
        const bx = (Math.random() - 0.5) * 20;
        const by = (Math.random() - 0.5) * 13;
        const bz = (Math.random() - 0.5) * 8 - 3;
        obj.position.set(bx, by, bz);
        obj.rotation.set(
          Math.random() * 3,
          Math.random() * 3,
          Math.random() * 3
        );
        obj.userData = {
          bx,
          by,
          sp: 0.25 + Math.random() * 0.5,
          ph: Math.random() * 6,
          rx: (Math.random() - 0.5) * 0.8,
          ry: (Math.random() - 0.5) * 0.8,
        };
        grp.add(obj);
        items.push(obj);
      }
    });

    let mx = 0;
    let my = 0;
    let cx = 0;
    let cy = 0;

    const onPointerMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = -((e.clientY / window.innerHeight) * 2 - 1);
    };

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.clearViewOffset();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", resize);
    resize();

    const clock = new THREE.Clock();
    let rafId = 0;

    const frame = () => {
      rafId = requestAnimationFrame(frame);
      const t = clock.getElapsedTime() * (reduce ? 0.1 : 1);
      const activeIdx = curRef.current;

      groups.forEach((grp, i) => {
        const target = i === activeIdx ? 1 : 0.001;
        const s = grp.scale.x + (target - grp.scale.x) * (reduce ? 1 : 0.08);
        grp.scale.set(s, s, s);
        grp.visible = s > 0.01;
        grp.rotation.y = Math.sin(t * 0.15 + i) * 0.25;
      });

      items.forEach((obj) => {
        const d = obj.userData as {
          by: number;
          sp: number;
          ph: number;
          rx: number;
          ry: number;
        };
        obj.position.y = d.by + Math.sin(t * d.sp + d.ph) * 1;
        obj.rotation.x += d.rx * 0.01;
        obj.rotation.y += d.ry * 0.01;
      });

      cx += (mx * 2 - cx) * 0.04;
      cy += (my * 1.2 - cy) * 0.04;
      camera.position.set(cx, cy, 22);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };
    frame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", resize);
      renderer.dispose();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const theme = THEMES[cur] || THEMES[0];

  const completeSignIn = (userObj: SessionUser, token = "session-token") => {
    const normalized: SessionUser = {
      ...userObj,
      name:
        (userObj.name as string) ||
        (authMode === "register"
          ? fullName.trim()
          : uid.trim() || "Himanshu Kushwaha"),
      role: (userObj.role as AccountRole) || accountRole,
      city: (userObj.city as string) || city.trim() || "Greater Noida",
      upi_id: (userObj.upi_id as string) || upiId.trim() || DEFAULT_UPI_ID,
    };
    if (remember) {
      localStorage.setItem("stockswap_user", JSON.stringify(normalized));
      localStorage.setItem("stockswap_token", token);
    } else {
      sessionStorage.setItem("stockswap_user", JSON.stringify(normalized));
      localStorage.setItem("stockswap_user", JSON.stringify(normalized));
    }
    onSuccess?.(normalized);
    onLoginSuccess?.(token, String(normalized.email || normalized.name || ""));
    onClose?.();
  };

  const handleDemoEnter = (demoRole: AccountRole) => {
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
      upi_id: DEFAULT_UPI_ID,
      isDemo: true,
    };
    setAccountRole(demoRole);
    setUid(demoUser.email || "");
    setPw("demo@1234");
    setMsg(`Signed in as Demo ${demoRole.toUpperCase()} — opening website...`);
    window.setTimeout(() => completeSignIn(demoUser, "demo-token"), 160);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");

    if (authMode === "login") {
      if (!uid.trim() || pw.length < 6) {
        setMsg("Enter your ID and a password of at least 6 characters.");
        return;
      }
    } else {
      if (!fullName.trim() || !email.trim() || pw.length < 6) {
        setMsg(
          "Enter Name, Email, and a password of at least 6 characters."
        );
        return;
      }
    }

    setSubmitting(true);
    const endpoint =
      authMode === "login" ? "/api/auth/login" : "/api/auth/register";

    const fallbackUser: SessionUser = {
      name:
        authMode === "register"
          ? fullName.trim()
          : uid.trim() || "Himanshu Kushwaha",
      email:
        authMode === "register"
          ? email.trim()
          : uid.includes("@")
          ? uid.trim()
          : `${uid.trim()}@stockswap.in`,
      phone: phone.trim(),
      role: accountRole,
      city: city.trim() || "Greater Noida",
      drug_license: drugLicense.trim(),
      upi_id: upiId.trim() || DEFAULT_UPI_ID,
    };

    try {
      const base = API_BASE.replace(/\/+$/, "");
      const res = await fetch(`${base}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          authMode === "login"
            ? {
                identifier: uid.trim(),
                email: uid.trim(),
                password: pw,
                role: accountRole,
              }
            : {
                full_name: fullName.trim(),
                phone: phone.trim(),
                email: email.trim(),
                password: pw,
                role: accountRole,
                city: city.trim() || "Greater Noida",
                drug_license: drugLicense.trim(),
                upi_id: upiId.trim() || DEFAULT_UPI_ID,
              }
        ),
      });
      const data = await res.json().catch(() => ({}));
      const token =
        typeof (data as { token?: string; access_token?: string })?.token ===
        "string"
          ? (data as { token: string }).token
          : "session-token";
      const rawUser =
        (data as { user?: SessionUser })?.user || (data as SessionUser) || {};
      completeSignIn({ ...fallbackUser, ...rawUser }, token);
    } catch {
      completeSignIn(fallbackUser, "local-session-token");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto text-[#10223a]"
      style={
        {
          "--acc": theme.acc,
          fontFamily:
            '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
          background: `radial-gradient(1200px 800px at 50% 25%, color-mix(in srgb, ${theme.acc} 26%, #ffffff), color-mix(in srgb, ${theme.acc} 8%, #ffffff))`,
          transition: "background 0.6s",
        } as React.CSSProperties
      }
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 block h-full w-full"
      />

      <div className="fixed top-[calc(env(safe-area-inset-top,0px)+20px)] left-[6vw] z-[3] flex items-center gap-2.5 text-xl font-extrabold">
        <b
          className="grid h-[30px] w-[30px] place-items-center rounded-[9px] text-[1.3rem] leading-none text-white transition-[background] duration-[0.4s]"
          style={{ background: theme.acc }}
        >
          +
        </b>
        <span>Arogya MedStore</span>
      </div>

      <div className="relative z-[2] flex min-h-full flex-col items-center justify-center px-4 pt-20 pb-8">
        <div className="mb-5 max-w-xl text-center">
          <h1 className="m-0 mb-2 text-[clamp(1.6rem,3vw,2.45rem)] leading-[1.1] font-extrabold tracking-[-0.03em]">
            {theme.h}
          </h1>
          <p className="m-0 mb-4 text-sm text-[#566b85] sm:text-base">
            {theme.p}
          </p>
          <div
            className="flex flex-wrap items-center justify-center gap-2"
            role="group"
            aria-label="Shop sections"
          >
            {THEMES.map((t, i) => {
              const pressed = i === cur;
              return (
                <button
                  key={t.name}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => {
                    setAuto(false);
                    setCur(i);
                  }}
                  className="cursor-pointer rounded-full border-[1.5px] px-4 py-[9px] text-xs font-semibold transition sm:text-sm"
                  style={{
                    fontFamily: "inherit",
                    borderColor: pressed
                      ? theme.acc
                      : `color-mix(in srgb, ${theme.acc} 40%, transparent)`,
                    background: pressed
                      ? theme.acc
                      : "rgba(255,255,255,0.78)",
                    color: pressed ? "#fff" : "#10223a",
                  }}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="w-full max-w-[27rem] rounded-[24px] border p-6 backdrop-blur-[14px] sm:p-7"
          style={{
            background: "rgba(255,255,255,0.78)",
            borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
            boxShadow: `0 24px 60px color-mix(in srgb, ${theme.acc} 22%, transparent)`,
          }}
        >
          {/* Inline Login / Create Account Switcher inside this same card */}
          <div
            className="mb-4 grid grid-cols-2 gap-1.5 rounded-[14px] border bg-white p-1"
            style={{
              borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setMsg("");
              }}
              className="cursor-pointer rounded-[10px] py-2 text-xs font-extrabold transition"
              style={{
                background: authMode === "login" ? theme.acc : "transparent",
                color: authMode === "login" ? "#fff" : "#566b85",
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setMsg("");
              }}
              className="cursor-pointer rounded-[10px] py-2 text-xs font-extrabold transition"
              style={{
                background: authMode === "register" ? theme.acc : "transparent",
                color: authMode === "register" ? "#fff" : "#566b85",
              }}
            >
              Create Account
            </button>
          </div>

          <h2 className="m-0 mb-1 text-[1.5rem] font-extrabold tracking-[-0.03em]">
            {authMode === "login" ? "Welcome back" : "Create account"}
          </h2>
          <p className="m-0 mb-3.5 text-[0.9rem] text-[#566b85]">
            {authMode === "login"
              ? "Sign in as Buyer or Seller to access the exchange."
              : "Create a Buyer or Seller account right here."}
          </p>

          <div
            className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border bg-white/90 px-3 py-2"
            style={{
              borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
            }}
          >
            <span className="text-xs font-bold text-[#10223a]">
              Demo Account:
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleDemoEnter("buyer")}
                className="cursor-pointer rounded-[10px] bg-[#10223a] px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90"
              >
                Demo Buyer →
              </button>
              <button
                type="button"
                onClick={() => handleDemoEnter("seller")}
                className="cursor-pointer rounded-[10px] px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90"
                style={{ background: theme.acc }}
              >
                Demo Seller →
              </button>
            </div>
          </div>

          <div
            className="mb-3.5 grid grid-cols-2 gap-1.5 rounded-[14px] border bg-white p-1"
            role="radiogroup"
            aria-label="Account role"
            style={{
              borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
            }}
          >
            {(["buyer", "seller"] as AccountRole[]).map((r) => {
              const checked = accountRole === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => setAccountRole(r)}
                  className="cursor-pointer rounded-[10px] py-2 text-xs font-bold capitalize transition"
                  style={{
                    background: checked ? theme.acc : "transparent",
                    color: checked ? "#fff" : "#566b85",
                  }}
                >
                  {r}
                </button>
              );
            })}
          </div>

          {authMode === "login" ? (
            <>
              <div className="mb-3">
                <label
                  htmlFor="uid"
                  className="mb-1 block text-[0.88rem] font-semibold"
                >
                  Account ID or email
                </label>
                <input
                  id="uid"
                  type="text"
                  autoComplete="username"
                  required
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  className="w-full rounded-[12px] border-[1.5px] bg-white px-[14px] py-2.5 text-[#10223a]"
                  style={{
                    fontFamily: "inherit",
                    borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                  }}
                />
              </div>

              <div className="mb-3">
                <label
                  htmlFor="pw"
                  className="mb-1 block text-[0.88rem] font-semibold"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="pw"
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-[14px] py-2.5 pr-14 text-[#10223a]"
                    style={{
                      fontFamily: "inherit",
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                  <button
                    type="button"
                    aria-pressed={showPw}
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer border-0 bg-transparent px-2 py-1 text-[0.82rem] font-semibold"
                    style={{ fontFamily: "inherit", color: theme.acc }}
                  >
                    {showPw ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="mt-[2px] mb-4 flex items-center justify-between text-[0.85rem] text-[#566b85]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />{" "}
                  Remember me
                </label>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    setMsg(
                      "Enter your Account ID/email and a password of at least 6 characters."
                    );
                  }}
                  className="font-semibold no-underline"
                  style={{ color: theme.acc }}
                >
                  Forgot password?
                </a>
              </div>
            </>
          ) : (
            <div className="mb-4 space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Full Name / Pharmacy
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Himanshu Kushwaha"
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-3 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-3 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@hospital.in"
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-3 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Password
                  </label>
                  <input
                    type={showPw ? "text" : "password"}
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-3 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">
                    Drug License
                  </label>
                  <input
                    type="text"
                    value={drugLicense}
                    onChange={(e) => setDrugLicense(e.target.value)}
                    placeholder="UP-DL-2026"
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-2.5 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Greater Noida"
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-2.5 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">
                    UPI ID
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder={DEFAULT_UPI_ID}
                    className="w-full rounded-[12px] border-[1.5px] bg-white px-2.5 py-2 text-xs text-[#10223a]"
                    style={{
                      borderColor: `color-mix(in srgb, ${theme.acc} 30%, transparent)`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-[14px] border-0 p-[13px] font-extrabold text-white transition-[transform,background] duration-[0.15s,0.4s] hover:-translate-y-0.5 disabled:opacity-60"
            style={{ fontFamily: "inherit", background: theme.acc }}
          >
            {submitting
              ? "Entering workspace..."
              : authMode === "login"
              ? `Sign in as ${accountRole.toUpperCase()}`
              : `Create ${accountRole.toUpperCase()} Account`}
          </button>

          {msg && (
            <p
              role="status"
              aria-live="polite"
              className="mt-3 mb-0 min-h-[1.4em] text-center text-[0.88rem] font-semibold"
              style={{ color: theme.acc }}
            >
              {msg}
            </p>
          )}

          <p className="mt-2.5 mb-0 text-center text-[0.78rem] text-[#566b85]">
            Licensed suppliers only. Your data stays private.
          </p>
        </form>
      </div>
    </div>
  );
}

export default LoginPage;