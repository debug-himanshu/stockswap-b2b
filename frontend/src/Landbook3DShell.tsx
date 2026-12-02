import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import * as api from "./api";
import type { OrderRecord, SessionUser } from "./api";
import BloodQuickPage from "./BloodQuickPage";
import { LoginPage } from "./LoginPage";
import StockSwapAgent from "./stockswapAgent";

type UserMode = "buyer" | "seller";
type CatalogTab = "all" | "medicine" | "instrument" | "blood";
type PaymentPlan = "FULL_100" | "ADVANCE_40_DELIVERY_60";
type MotionMode = "orbit" | "pulse" | "scan";
type UpiAppChoice = "gpay" | "paytm" | "phonepe" | "generic";
type CheckoutStepPage = "none" | "address" | "payment";
type VoiceLang = "hi-IN" | "en-IN";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEFAULT_UPI_ID = "kushwaha36@ptyes";
const DEFAULT_PAYEE_NAME = "Himanshu Kushwaha";
const DEFAULT_QR_PATH = "/himanshu-paytm-qr.jpg";

interface CatalogItem {
  id: string | number;
  item_type?: string;
  name: string;
  code_or_batch?: string;
  mfg_company?: string;
  expiry_date?: string;
  days_to_expiry?: number | null;
  city?: string;
  qty?: number;
  rate?: number;
  details?: string;
  uses?: string;
  cold_chain?: boolean;
  seller_name?: string;
  seller_upi_id?: string;
  seller_qr_url?: string;
}

interface CartEntry {
  item: CatalogItem;
  qty: number;
}

interface DeliveryAddressDetails {
  recipientName: string;
  phone: string;
  addressLine: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

const FALLBACK_CATALOG: CatalogItem[] = [
  {
    id: "MED-101",
    item_type: "MEDICINE",
    name: "Cefotaxime Sodium Injection 1g",
    code_or_batch: "CTX-2608A",
    mfg_company: "Apex Pharma Labs",
    expiry_date: "2027-02-15",
    days_to_expiry: 42,
    city: "Greater Noida",
    qty: 180,
    rate: 64,
    details:
      "Third-generation cephalosporin antibiotic vial · Cold chain 2°C–8°C",
    uses: "Severe bacterial infections, respiratory & surgical prophylaxis",
    cold_chain: true,
    seller_name: DEFAULT_PAYEE_NAME,
    seller_upi_id: DEFAULT_UPI_ID,
    seller_qr_url: DEFAULT_QR_PATH,
  },
  {
    id: "MED-102",
    item_type: "MEDICINE",
    name: "Pantoprazole IV 40mg + Domperidone",
    code_or_batch: "PNT-2609B",
    mfg_company: "CureWell Formulations",
    expiry_date: "2027-01-20",
    days_to_expiry: 24,
    city: "Prayagraj",
    qty: 320,
    rate: 38,
    details: "Intravenous proton pump inhibitor & antiemetic combo",
    uses: "Acute acid reflux, ICU gastroprotection, nausea control",
    cold_chain: false,
    seller_name: DEFAULT_PAYEE_NAME,
    seller_upi_id: DEFAULT_UPI_ID,
    seller_qr_url: DEFAULT_QR_PATH,
  },
  {
    id: "INST-201",
    item_type: "INSTRUMENT",
    name: "Portable Pulse Oximeter & Patient Monitor",
    code_or_batch: "MED-OX-902",
    mfg_company: "BioPulse Devices",
    expiry_date: "N/A",
    days_to_expiry: null,
    city: "Greater Noida",
    qty: 14,
    rate: 4850,
    details:
      "SpO2 + PR + perfusion index clinical monitor with rechargeable battery",
    uses: "Ward monitoring, ambulance & emergency triage",
    cold_chain: false,
    seller_name: DEFAULT_PAYEE_NAME,
    seller_upi_id: DEFAULT_UPI_ID,
    seller_qr_url: DEFAULT_QR_PATH,
  },
  {
    id: "BLD-301",
    item_type: "BLOOD",
    name: "O+ Packed Red Blood Cells (350ml)",
    code_or_batch: "BLD-OP-350",
    mfg_company: "NCR Regional Blood Bank",
    expiry_date: "2027-01-05",
    days_to_expiry: 18,
    city: "Greater Noida",
    qty: 12,
    rate: 1450,
    details:
      "Screened PRBC unit · Within 30–40 km dispatch zone · Pickup/Drop OTP",
    uses: "Trauma, surgical blood loss, acute anemia",
    cold_chain: true,
    seller_name: DEFAULT_PAYEE_NAME,
    seller_upi_id: DEFAULT_UPI_ID,
    seller_qr_url: DEFAULT_QR_PATH,
  },
];

const KNOWN_CITIES: Array<{ canonical: string; patterns: RegExp }> = [
  {
    canonical: "Greater Noida",
    patterns: /\b(greater\s*noida|ग्रेटर\s*नोएडा)\b/i,
  },
  { canonical: "Noida", patterns: /\b(noida|नोएडा)\b/i },
  {
    canonical: "Prayagraj",
    patterns: /\b(prayagraj|allahabad|प्रयागराज|इलाहाबाद)\b/i,
  },
  { canonical: "Lucknow", patterns: /\b(lucknow|लखनऊ)\b/i },
  { canonical: "Kanpur", patterns: /\b(kanpur|कानपुर)\b/i },
  {
    canonical: "Varanasi",
    patterns: /\b(varanasi|banaras|वाराणसी|बनारस)\b/i,
  },
  { canonical: "Delhi", patterns: /\b(delhi|new\s*delhi|दिल्ली)\b/i },
];

const HINDI_MEDICAL_TERMS: Array<{ pattern: RegExp; english: string }> = [
  {
    pattern: /\b(पैंटोप्राजोल|पैंटाप्राजोल|पेंटोप्राजोल)\b/gi,
    english: "Pantoprazole",
  },
  {
    pattern: /\b(सेफोटैक्सिम|सेफोटैक्सिम\s*सोडियम)\b/gi,
    english: "Cefotaxime Sodium",
  },
  { pattern: /\b(इंजेक्शन)\b/gi, english: "Injection" },
  { pattern: /\b(टैबलेट|गोली)\b/gi, english: "Tablet" },
  { pattern: /\b(कैप्सूल)\b/gi, english: "Capsule" },
  { pattern: /\b(सिरप)\b/gi, english: "Syrup" },
  { pattern: /\b(पल्स\s*ऑक्सीमीटर|ऑक्सीमीटर)\b/gi, english: "Pulse Oximeter" },
  { pattern: /\b(पेशेंट\s*मॉनिटर|मॉनिटर)\b/gi, english: "Patient Monitor" },
  { pattern: /\b(थर्मामीटर)\b/gi, english: "Thermometer" },
  { pattern: /\b(सिरिंज)\b/gi, english: "Syringe" },
  { pattern: /\b(ब्लड|रक्त)\b/gi, english: "Blood" },
];

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function formatIsoDate(year: number, month: number, day: number): string {
  const safeMonth = Math.min(12, Math.max(1, month));
  const safeDay = Math.min(28, Math.max(1, day));
  return `${year}-${String(safeMonth).padStart(2, "0")}-${String(
    safeDay
  ).padStart(2, "0")}`;
}

function parseExpiryFromText(text: string): {
  expiryDate: string;
  daysToExpiry: number;
  matchedSnippet: string;
} {
  const now = new Date();

  const relDaysMatch = text.match(
    /(?:expiry|exp|expire|एक्सपायरी)?\s*(\d{1,3})\s*(?:days?|din|दिन)\b/i
  );
  if (relDaysMatch) {
    const days = Math.max(1, Number(relDaysMatch[1]));
    const target = new Date(now.getTime() + days * 86400000);
    return {
      expiryDate: formatIsoDate(
        target.getFullYear(),
        target.getMonth() + 1,
        target.getDate()
      ),
      daysToExpiry: days,
      matchedSnippet: relDaysMatch[0],
    };
  }

  const monthYearMatch = text.match(
    /(?:expiry|exp|expire|एक्सपायरी)?\s*\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*(?:of\s*)?(20\d{2})\b/i
  );
  if (monthYearMatch) {
    const mKey = monthYearMatch[1].slice(0, 3).toLowerCase();
    const month = MONTH_MAP[mKey] || 6;
    const year = Number(monthYearMatch[2]);
    const iso = formatIsoDate(year, month, 15);
    const diffDays = Math.max(
      1,
      Math.round((new Date(iso).getTime() - now.getTime()) / 86400000)
    );
    return {
      expiryDate: iso,
      daysToExpiry: diffDays,
      matchedSnippet: monthYearMatch[0],
    };
  }

  const fullDateMatch = text.match(
    /\b(20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/](?:20\d{2}|\d{2}))\b/
  );
  if (fullDateMatch) {
    const raw = fullDateMatch[1];
    let iso = "2027-06-30";
    if (/^20\d{2}[-/]/.test(raw)) {
      const [y, m, d] = raw.split(/[-/]/).map(Number);
      iso = formatIsoDate(y, m, d);
    } else {
      const [d, m, yRaw] = raw.split(/[-/]/).map(Number);
      const y = yRaw < 100 ? 2000 + yRaw : yRaw;
      iso = formatIsoDate(y, m, d);
    }
    const diffDays = Math.max(
      1,
      Math.round((new Date(iso).getTime() - now.getTime()) / 86400000)
    );
    return {
      expiryDate: iso,
      daysToExpiry: diffDays,
      matchedSnippet: fullDateMatch[0],
    };
  }

  return {
    expiryDate: "2027-06-30",
    daysToExpiry: 45,
    matchedSnippet: "",
  };
}

function normalizeToEnglishTitle(rawName: string): string {
  let out = rawName;
  for (const term of HINDI_MEDICAL_TERMS) {
    out = out.replace(term.pattern, ` ${term.english} `);
  }
  out = out
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!out) {
    return "Medical Stock Item";
  }

  return out
    .split(" ")
    .map((word) =>
      word.length > 0 && /^[a-z]/.test(word)
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word
    )
    .join(" ");
}

function parseSellerVoiceTranscript(transcript: string): {
  name: string;
  batch: string;
  expiry: string;
  daysToExpiry: number;
  qty: number;
  rate: number;
  itemType: "MEDICINE" | "INSTRUMENT";
  city: string;
} {
  let working = transcript.trim();
  const lower = working.toLowerCase();

  const batchMatch = working.match(
    /(?:batch(?:\s*(?:no|number|code|#))?|बैच(?:\s*(?:नंबर|कोड))?)\s*[:\-]?\s*([A-Za-z0-9-]{2,20})/i
  );
  const batch = batchMatch ? batchMatch[1].toUpperCase() : "BATCH-01";
  if (batchMatch) {
    working = working.replace(batchMatch[0], " ");
  }

  const parsedExpiry = parseExpiryFromText(working);
  if (parsedExpiry.matchedSnippet) {
    working = working.replace(parsedExpiry.matchedSnippet, " ");
  }

  let city = "Greater Noida";
  for (const entry of KNOWN_CITIES) {
    if (entry.patterns.test(working)) {
      city = entry.canonical;
      working = working.replace(entry.patterns, " ");
      break;
    }
  }
  const explicitCityMatch = working.match(
    /(?:city|शहर)\s*[:\-]?\s*([A-Za-z\s]{2,24}?)(?=\s+(?:qty|quantity|rate|price|batch|expiry|exp|rs|₹)\b|$)/i
  );
  if (explicitCityMatch) {
    if (city === "Greater Noida") {
      city = normalizeToEnglishTitle(explicitCityMatch[1]);
    }
    working = working.replace(explicitCityMatch[0], " ");
  }

  const qtyMatch =
    working.match(
      /(?:qty|quantity|units?|pieces?|pcs|मात्रा)\s*[:\-]?\s*(\d+)/i
    ) ||
    working.match(/(\d+)\s*(?:units?|pieces?|pcs|vials?|strips?|qty|मात्रा)\b/i);
  const rateMatch =
    working.match(/(?:rate|price|rs\.?|₹|रुपये|रेट)\s*[:\-]?\s*(\d+)/i) ||
    working.match(/(\d+)\s*(?:rs\.?|₹|per\s*unit|रुपये)\b/i);

  const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 50;
  const rate = rateMatch ? Math.max(1, Number(rateMatch[1])) : 120;

  if (qtyMatch) working = working.replace(qtyMatch[0], " ");
  if (rateMatch) working = working.replace(rateMatch[0], " ");

  const isInstrument =
    /monitor|oximeter|syringe|thermometer|instrument|device|machine|उपकरण|मशीन|ऑक्सीमीटर|मॉनिटर/i.test(
      lower
    );

  const stripped = working
    .replace(
      /\b(add|upload|list|publish|create|product|medicine|instrument|item|batch|no|number|code|expiry|exp|expire|city|in|at|from|rate|price|qty|quantity|units?|pieces?|pcs|rs|for|करो|डालो|जोड़ो|बेचना|अपलोड|बैच|एक्सपायरी|शहर|रेट|मात्रा|रुपये|लिस्ट)\b/gi,
      " "
    )
    .replace(/[₹:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const englishName = normalizeToEnglishTitle(stripped);

  return {
    name: englishName,
    batch,
    expiry: parsedExpiry.expiryDate,
    daysToExpiry: parsedExpiry.daysToExpiry,
    qty,
    rate,
    itemType: isInstrument ? "INSTRUMENT" : "MEDICINE",
    city,
  };
}

function buildUpiPaymentLink(params: {
  app: UpiAppChoice;
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const query = new URLSearchParams({
    pa: params.upiId.trim() || DEFAULT_UPI_ID,
    pn: params.payeeName.trim() || DEFAULT_PAYEE_NAME,
    am: params.amount.toFixed(2),
    cu: "INR",
    tn: params.note.trim() || "StockSwap B2B Payment",
  }).toString();

  switch (params.app) {
    case "gpay":
      return `tez://upi/pay?${query}`;
    case "paytm":
      return `paytmmp://pay?${query}`;
    case "phonepe":
      return `phonepe://pay?${query}`;
    default:
      return `upi://pay?${query}`;
  }
}

class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-white p-6 font-mono text-xs text-rose-700">
          <div className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-rose-50 p-5">
            <div className="font-semibold">Render Error Catch Hua:</div>
            <pre className="mt-2 whitespace-pre-wrap">
              {this.state.error.message}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ThreeMotionBentoStage({
  motionScale,
  motionMode,
}: {
  motionScale: number;
  motionMode: MotionMode;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef<number>(motionScale);
  const modeRef = useRef<MotionMode>(motionMode);
  const scrollRef = useRef<number>(0);

  useEffect(() => {
    scaleRef.current = motionScale;
  }, [motionScale]);

  useEffect(() => {
    modeRef.current = motionMode;
  }, [motionMode]);

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      scrollRef.current = window.scrollY / maxScroll;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const width = host.clientWidth || 360;
    const height = host.clientHeight || 195;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.z = 3.6;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();

    const innerGeo = new THREE.OctahedronGeometry(0.66, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x059669,
      wireframe: true,
      transparent: true,
      opacity: 0.52,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    rootGroup.add(innerMesh);

    const outerGeo = new THREE.IcosahedronGeometry(1.08, 1);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    rootGroup.add(outerMesh);

    const ring1Geo = new THREE.TorusGeometry(1.42, 0.014, 12, 80);
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0x059669,
      transparent: true,
      opacity: 0.7,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI / 3;
    rootGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(1.58, 0.01, 12, 80);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x27272a,
      transparent: true,
      opacity: 0.35,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.y = Math.PI / 4;
    rootGroup.add(ring2);

    const nodeCount = 130;
    const positions = new Float32Array(nodeCount * 3);
    for (let i = 0; i < nodeCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 1.68 + (i % 7) * 0.045;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: 0x18181b,
      size: 0.032,
    });
    const pts = new THREE.Points(ptsGeo, ptsMat);
    rootGroup.add(pts);

    scene.add(rootGroup);

    let pointerX = 0;
    let pointerY = 0;
    const handleMove = (e: MouseEvent) => {
      const rect = host.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 1.4;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 1.4;
    };
    host.addEventListener("mousemove", handleMove);

    let rafId = 0;
    const startTime = performance.now();

    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      const elapsed = (performance.now() - startTime) * 0.001;
      const s = scaleRef.current;
      const mode = modeRef.current;
      const scrollBoost = 1 + scrollRef.current * 1.5;

      outerMesh.rotation.y += 0.007 * s * scrollBoost;
      outerMesh.rotation.x += 0.003 * s;
      innerMesh.rotation.y -= 0.012 * s;
      innerMesh.rotation.z += 0.006 * s;

      ring1.rotation.z += 0.007 * s;
      ring2.rotation.x -= 0.006 * s;
      pts.rotation.y -= 0.0035 * s;

      if (mode === "pulse") {
        const beat = 1 + Math.sin(elapsed * 3.2 * s) * 0.08;
        outerMesh.scale.setScalar(beat);
        innerMesh.scale.setScalar(1 + Math.cos(elapsed * 3.2 * s) * 0.12);
      } else if (mode === "scan") {
        outerMesh.scale.setScalar(1);
        innerMesh.scale.setScalar(1);
        ring1.position.y = Math.sin(elapsed * 2.4 * s) * 0.45;
      } else {
        outerMesh.scale.setScalar(1);
        innerMesh.scale.setScalar(1);
        ring1.position.y = 0;
      }

      rootGroup.rotation.y += (pointerX - rootGroup.rotation.y) * 0.06;
      rootGroup.rotation.x += (-pointerY - rootGroup.rotation.x) * 0.06;
      rootGroup.position.y = Math.sin(elapsed * 2.0) * 0.07;

      renderer.render(scene, camera);
    };
    renderLoop();

    const handleResize = () => {
      if (!host) return;
      const w = host.clientWidth || 360;
      const h = host.clientHeight || 195;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      host.removeEventListener("mousemove", handleMove);
      window.removeEventListener("resize", handleResize);
      innerGeo.dispose();
      innerMat.dispose();
      outerGeo.dispose();
      outerMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      ptsGeo.dispose();
      ptsMat.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="h-44 w-full cursor-grab" />;
}

function StockSwapLandbookApp() {
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [activeAuthPage, setActiveAuthPage] = useState<
    "login" | "create" | null
  >("login");

  const [role, setRole] = useState<UserMode>("buyer");
  const [activeTab, setActiveTab] = useState<CatalogTab>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cityFilter, setCityFilter] = useState<string>("");
  const [rescueOnly, setRescueOnly] = useState<boolean>(false);
  const [suggestedItemIds, setSuggestedItemIds] = useState<string[]>([]);
  const [motionScale, setMotionScale] = useState<number>(1.2);
  const [motionMode, setMotionMode] = useState<MotionMode>("orbit");
  const [items, setItems] = useState<CatalogItem[]>(FALLBACK_CATALOG);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [syncingDb, setSyncingDb] = useState<boolean>(false);
  const [bannerMsg, setBannerMsg] = useState<string>("");

  const [showBloodPage, setShowBloodPage] = useState<boolean>(false);

  const [voiceRole, setVoiceRole] = useState<UserMode>("buyer");
  const [voiceLang, setVoiceLang] = useState<VoiceLang>("hi-IN");
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>("");
  const [voiceFeedback, setVoiceFeedback] = useState<string>("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [checkoutPage, setCheckoutPage] = useState<CheckoutStepPage>("none");
  const [addressError, setAddressError] = useState<string>("");

  const [deliveryAddress, setDeliveryAddress] = useState<DeliveryAddressDetails>(
    {
      recipientName: "Himanshu Kushwaha",
      phone: "+91 98110 00001",
      addressLine: "",
      landmark: "",
      city: "Greater Noida",
      state: "Uttar Pradesh",
      pincode: "201310",
    }
  );

  const [paymentPlan, setPaymentPlan] =
    useState<PaymentPlan>("ADVANCE_40_DELIVERY_60");
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppChoice>("paytm");
  const [utrRef, setUtrRef] = useState<string>("");
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState<string>(
    () => `idem-${Date.now()}`
  );
  const [customUpiId, setCustomUpiId] = useState<string>(DEFAULT_UPI_ID);
  const [customPayeeName, setCustomPayeeName] =
    useState<string>(DEFAULT_PAYEE_NAME);
  const [customQrSrc, setCustomQrSrc] = useState<string>(DEFAULT_QR_PATH);
  const [useCustomPaymentOverride, setUseCustomPaymentOverride] =
    useState<boolean>(false);
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [handoffOtp, setHandoffOtp] = useState<string>("4829");
  const [orderStatus, setOrderStatus] = useState<string>("");

  const [newName, setNewName] = useState<string>("");
  const [newType, setNewType] = useState<"MEDICINE" | "INSTRUMENT">("MEDICINE");
  const [newBatch, setNewBatch] = useState<string>("");
  const [newExpiry, setNewExpiry] = useState<string>("");
  const [newCity, setNewCity] = useState<string>("Greater Noida");
  const [newQty, setNewQty] = useState<number>(50);
  const [newRate, setNewRate] = useState<number>(120);
  const [newUses, setNewUses] = useState<string>("");

  const syncListingsFromDb = async (qVal = "", cityVal = "") => {
    setSyncingDb(true);
    try {
      const res = await api.getListings({
        q: qVal.trim(),
        city: cityVal.trim(),
      });
      const rows = Array.isArray(res?.items)
        ? (res.items as unknown as CatalogItem[])
        : null;
      if (rows && rows.length > 0) {
        setItems(rows);
      }
    } catch {
      // Keep local catalog fallback smoothly
    }
    setSyncingDb(false);
  };

  const syncOrdersFromDb = async () => {
    if (!api.getAuthToken()) return;
    try {
      const res = await api.getOrders();
      if (Array.isArray(res?.orders)) {
        setOrders(res.orders);
      }
    } catch {
      // ignore if token not active yet
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void syncListingsFromDb(searchQuery, cityFilter);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, cityFilter]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const c = cityFilter.trim().toLowerCase();
    const matched = items.filter((item) => {
      const typeUpper = (item.item_type || "MEDICINE").toUpperCase();
      if (activeTab === "medicine" && typeUpper !== "MEDICINE") return false;
      if (activeTab === "instrument" && typeUpper !== "INSTRUMENT") return false;
      if (activeTab === "blood" && typeUpper !== "BLOOD") return false;

      if (
        rescueOnly &&
        !(
          typeof item.days_to_expiry === "number" && item.days_to_expiry <= 60
        )
      ) {
        return false;
      }

      if (c && !(item.city || "").toLowerCase().includes(c)) return false;

      if (q) {
        const hay = `${item.name || ""} ${item.uses || ""} ${
          item.details || ""
        } ${item.code_or_batch || ""} ${item.mfg_company || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (suggestedItemIds.length === 0) return matched;
    const suggestedSet = new Set(suggestedItemIds);
    return [...matched].sort((a, b) => {
      const aSugg = suggestedSet.has(String(a.id)) ? 0 : 1;
      const bSugg = suggestedSet.has(String(b.id)) ? 0 : 1;
      return aSugg - bSugg;
    });
  }, [items, activeTab, searchQuery, cityFilter, rescueOnly, suggestedItemIds]);

  const handleOrderQrFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUseCustomPaymentOverride(true);
        setCustomQrSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const publishListingRecord = async (params: {
    name: string;
    itemType: "MEDICINE" | "INSTRUMENT";
    batch?: string;
    expiry?: string;
    daysToExpiry?: number;
    city: string;
    qty: number;
    rate: number;
    uses?: string;
    forceEnglish?: boolean;
  }) => {
    const finalName = params.forceEnglish
      ? normalizeToEnglishTitle(params.name)
      : params.name.trim();
    const finalCity = params.forceEnglish
      ? normalizeToEnglishTitle(params.city)
      : params.city.trim() || "Greater Noida";
    const finalUses = params.forceEnglish
      ? "Clinical B2B inventory (English catalog entry)"
      : (params.uses || "").trim() || "Clinical B2B inventory";

    const draft: CatalogItem = {
      id: `LST-${Date.now().toString().slice(-5)}`,
      item_type: params.itemType,
      name: finalName,
      code_or_batch: (params.batch || "").trim() || "BATCH-01",
      expiry_date: (params.expiry || "").trim() || "2027-06-30",
      days_to_expiry:
        typeof params.daysToExpiry === "number" ? params.daysToExpiry : 45,
      city: finalCity,
      qty: Math.max(1, Number(params.qty) || 1),
      rate: Math.max(1, Number(params.rate) || 1),
      uses: finalUses,
      cold_chain: /insulin|vaccine|vial|inject|blood/i.test(
        `${finalName} ${finalUses}`
      ),
      seller_name: currentUser?.name || DEFAULT_PAYEE_NAME,
    };

    try {
      await api.createListing(draft as unknown as Record<string, unknown>);
      void syncListingsFromDb(searchQuery, cityFilter);
    } catch {
      setItems((prev) => [draft, ...prev]);
    }

    setBannerMsg(
      `Listing published: ${draft.name} · Batch ${draft.code_or_batch} · Exp ${draft.expiry_date} · ${draft.city} (${draft.qty} units @ ₹${draft.rate})`
    );
    return draft;
  };

  const handleAdjustAvailability = async (
    item: CatalogItem,
    deltaQty: number
  ) => {
    const currentQty = Number(item.qty ?? 0);
    const nextQty = Math.max(0, currentQty + deltaQty);
    const updatedItem: CatalogItem = { ...item, qty: nextQty };

    setItems((prev) =>
      prev.map((row) =>
        String(row.id) === String(item.id) ? updatedItem : row
      )
    );

    try {
      await api.createListing(
        updatedItem as unknown as Record<string, unknown>
      );
    } catch {
      // keep local optimistic state
    }

    setBannerMsg(
      nextQty === 0
        ? `Marked unavailable (0 qty): ${item.name}`
        : `Updated availability for ${item.name}: ${nextQty} units`
    );
  };

  const handleRemoveProduct = async (item: CatalogItem) => {
    setItems((prev) =>
      prev.filter((row) => String(row.id) !== String(item.id))
    );
    setCart((prev) =>
      prev.filter((entry) => String(entry.item.id) !== String(item.id))
    );
    setSuggestedItemIds((prev) => prev.filter((id) => id !== String(item.id)));
    try {
      await api.deleteListing(item.id);
    } catch {
      // keep removed locally
    }
    setBannerMsg(`Removed product from catalog: ${item.name}`);
  };

  const handleAddSellerListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setBannerMsg("Medicine ya instrument ka naam daalo.");
      return;
    }

    await publishListingRecord({
      name: newName,
      itemType: newType,
      batch: newBatch,
      expiry: newExpiry,
      city: newCity,
      qty: newQty,
      rate: newRate,
      uses: newUses,
    });

    setNewName("");
    setNewBatch("");
    setNewExpiry("");
    setNewUses("");
  };

  const addToCart = (item: CatalogItem, qtyToAdd = 1) => {
    if (Number(item.qty ?? 0) <= 0) {
      setBannerMsg(`${item.name} is currently Out of Stock.`);
      return;
    }
    const safeQty = Math.max(1, qtyToAdd);
    setOrderStatus("");
    setCheckoutIdempotencyKey(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    setCart((prev) => {
      const existing = prev.find((c) => String(c.item.id) === String(item.id));
      if (existing) {
        return prev.map((c) =>
          String(c.item.id) === String(item.id)
            ? { ...c, qty: c.qty + safeQty }
            : c
        );
      }
      return [...prev, { item, qty: safeQty }];
    });
    setBannerMsg(`Added ${safeQty}x to cart: ${item.name}`);
  };

  const processVoiceCommand = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;
    setVoiceTranscript(clean);

    if (voiceRole === "seller") {
      const parsed = parseSellerVoiceTranscript(clean);
      setRole("seller");
      await publishListingRecord({
        name: parsed.name,
        itemType: parsed.itemType,
        batch: parsed.batch,
        expiry: parsed.expiry,
        daysToExpiry: parsed.daysToExpiry,
        city: parsed.city,
        qty: parsed.qty,
        rate: parsed.rate,
        forceEnglish: true,
      });
      setVoiceFeedback(
        `Seller Voice (English): Listed "${parsed.name}" · Batch ${parsed.batch} · Exp ${parsed.expiry} · ${parsed.city} (${parsed.qty} units @ ₹${parsed.rate}). Not added to cart.`
      );
      return;
    }

    setRole("buyer");
    const englishQuery = normalizeToEnglishTitle(clean);
    const tokens = `${clean} ${englishQuery}`
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((w) => w.length >= 2);

    const matchedItems = items.filter((item) => {
      const hay = `${item.name} ${item.uses || ""} ${item.details || ""} ${
        item.code_or_batch || ""
      }`.toLowerCase();
      return tokens.some((word) => hay.includes(word));
    });

    if (matchedItems.length > 0) {
      setSuggestedItemIds(matchedItems.map((m) => String(m.id)));
      setSearchQuery(englishQuery);
      const namesPreview = matchedItems
        .slice(0, 3)
        .map((m) => m.name)
        .join(", ");
      setVoiceFeedback(
        voiceLang === "hi-IN"
          ? `Customer Voice: Aapke liye suggest kiye gaye items front mein dikh rahe hain (${namesPreview}). Cart mein add karne ke liye card par "+ Add to Cart" dabayein.`
          : `Customer Voice: Suggested items are highlighted up front (${namesPreview}). Click "+ Add to Cart" on a card to add manually.`
      );
    } else {
      setSuggestedItemIds([]);
      setSearchQuery(englishQuery);
      setVoiceFeedback(
        voiceLang === "hi-IN"
          ? `Customer Voice: "${englishQuery}" ke liye search suggestions front mein update kiye gaye hain. Pasand aane par manually "+ Add to Cart" dabayein.`
          : `Customer Voice: Showing search results up front for "${englishQuery}". Click "+ Add to Cart" manually on your choice.`
      );
    }
  };

  const toggleVoiceRecognition = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setVoiceFeedback(
        "Is browser mein SpeechRecognition available nahi hai. Chrome/Edge use karein ya neeche voice command box se test karein."
      );
      return;
    }

    const recognition = new SpeechRecCtor();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      setIsListening(false);
      void processVoiceCommand(spoken);
    };

    recognition.onerror = () => {
      setIsListening(false);
      setVoiceFeedback(
        "Mic permission ya audio capture mein dikkat aayi. Neeche command type karke bhi test kar sakte hain."
      );
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    setVoiceFeedback(
      voiceLang === "hi-IN"
        ? `Sun raha hoon (${
            voiceRole === "seller"
              ? "Seller -> English List"
              : "Customer -> Suggest Only"
          } · Hindi)...`
        : `Listening (${
            voiceRole === "seller"
              ? "Seller -> English List"
              : "Customer -> Suggest Only"
          } · English)...`
    );
    recognition.start();
  };

  const updateCartQty = (itemId: string | number, nextQty: number) => {
    setOrderStatus("");
    if (nextQty <= 0) {
      setCart((prev) => {
        const updated = prev.filter((c) => String(c.item.id) !== String(itemId));
        if (updated.length === 0) setCheckoutPage("none");
        return updated;
      });
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        String(c.item.id) === String(itemId) ? { ...c, qty: nextQty } : c
      )
    );
  };

  const cartSummary = useMemo(() => {
    const totalUnits = cart.reduce((acc, c) => acc + c.qty, 0);
    const totalAmount = cart.reduce(
      (acc, c) => acc + Number(c.item.rate || 0) * c.qty,
      0
    );
    return { totalUnits, totalAmount };
  }, [cart]);

  const handleOpenDeliveryAddressPage = () => {
    if (cart.length === 0) return;
    setAddressError("");
    setOrderStatus("");
    setCheckoutPage("address");
  };

  const handleProceedFromAddressToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !deliveryAddress.recipientName.trim() ||
      !deliveryAddress.addressLine.trim() ||
      !deliveryAddress.city.trim() ||
      !deliveryAddress.pincode.trim()
    ) {
      setAddressError(
        "Recipient Name, Delivery Address, City aur Pincode bharo."
      );
      return;
    }
    setAddressError("");
    setCheckoutPage("payment");
  };

  const handlePlaceCartOrder = async (
    activeUpi: string,
    activePayNow: number
  ) => {
    if (cart.length === 0) return;
    const total = cartSummary.totalAmount;
    const combinedNames = cart
      .map((c) => `${c.item.name} x${c.qty}`)
      .join(", ");
    const fullAddressText = `${deliveryAddress.addressLine.trim()}${
      deliveryAddress.landmark.trim()
        ? `, ${deliveryAddress.landmark.trim()}`
        : ""
    }, ${deliveryAddress.city.trim()}, ${
      deliveryAddress.state.trim()
    } - ${deliveryAddress.pincode.trim()}`;

    const idemKey = checkoutIdempotencyKey;

    try {
      const res = await api.createOrder(
        {
          item_id: cart.map((c) => c.item.id).join(","),
          item_name: combinedNames,
          qty: cartSummary.totalUnits,
          total_amount: total,
          payment_plan: paymentPlan,
          upi_id: activeUpi,
          upi_app: selectedUpiApp,
          utr_ref: utrRef.trim(),
          otp: handoffOtp,
          delivery_address: fullAddressText,
          recipient_name: deliveryAddress.recipientName.trim(),
          phone: deliveryAddress.phone.trim(),
          idempotency_key: idemKey,
        },
        idemKey
      );
      const savedOrder = res.order;
      setOrderStatus(
        `Order ${savedOrder.id} [${savedOrder.payment_status}] — Total: ₹${savedOrder.total_amount} | Paid Now: ₹${savedOrder.paid_amount} | Balance Due: ₹${savedOrder.balance_due} | OTP: ${savedOrder.otp}`
      );
      setCheckoutIdempotencyKey(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      void syncOrdersFromDb();
    } catch (err) {
      const fallbackBalance = Math.round((total - activePayNow) * 100) / 100;
      const msg = err instanceof Error ? err.message : "Backend sync pending";
      setOrderStatus(
        `Local checkout preview (${msg}) — Total: ₹${total} | Paid Now: ₹${activePayNow} | Balance: ₹${fallbackBalance} | OTP: ${handoffOtp}`
      );
    }
  };

  const handleSettleBalance = async (orderId: string) => {
    try {
      await api.settleOrderBalance(orderId, {
        otp: handoffOtp,
        utr_ref: utrRef.trim(),
      });
      setBannerMsg(`Order ${orderId} balance settled (₹0 due).`);
      void syncOrdersFromDb();
    } catch (err) {
      setBannerMsg(
        err instanceof Error ? err.message : "Could not settle order balance."
      );
    }
  };

  const handleAuthSuccess = (userData?: SessionUser) => {
    if (userData) {
      setCurrentUser(userData);
      if (userData.role === "seller" || userData.role === "buyer") {
        setRole(userData.role);
        setVoiceRole(userData.role);
      }
      if (typeof userData.name === "string" && userData.name.trim()) {
        setDeliveryAddress((prev) => ({
          ...prev,
          recipientName: userData.name || prev.recipientName,
        }));
      }
      setBannerMsg(
        `Welcome ${userData.name || "User"} (${(
          userData.role || role
        ).toUpperCase()}) — StockSwap B2B workspace open.`
      );
    }
    setActiveAuthPage(null);
    void syncListingsFromDb(searchQuery, cityFilter);
    void syncOrdersFromDb();
  };

  const handleLogout = () => {
    api.setAuthToken(null);
    localStorage.removeItem("stockswap_user");
    sessionStorage.removeItem("stockswap_user");
    setCurrentUser(null);
    setOrders([]);
    setRole("buyer");
    setCart([]);
    setCheckoutPage("none");
    setActiveAuthPage("login");
  };

  const formattedAddressPreview = `${
    deliveryAddress.addressLine.trim() || "Hospital / Clinic Address"
  }${
    deliveryAddress.landmark.trim() ? `, ${deliveryAddress.landmark.trim()}` : ""
  }, ${deliveryAddress.city.trim() || "Greater Noida"} - ${
    deliveryAddress.pincode.trim() || "201310"
  }`;

  return (
    <div
      className="lb-grid-bg min-h-screen text-zinc-950"
      style={{
        animation: "lbRiseIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
      <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-600" />
            <span className="text-sm font-semibold tracking-tight">
              StockSwap B2B
            </span>
            <span className="hidden rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-[11px] text-zinc-600 md:inline-block">
              deadstock-engine · {DEFAULT_UPI_ID}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setRole("buyer");
                  setVoiceRole("buyer");
                }}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  role === "buyer"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Buyer Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setRole("seller");
                  setVoiceRole("seller");
                }}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  role === "seller"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Seller Mode
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowBloodPage(true)}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
            >
              Blood 30–40 km
            </button>

            <a
              href="#customer-cart-section"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100"
            >
              Cart ({cartSummary.totalUnits})
            </a>

            <button
              type="button"
              onClick={() => setActiveAuthPage("login")}
              className="rounded-xl bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800"
            >
              {currentUser?.name ? String(currentUser.name) : "Login Page"}
            </button>

            {currentUser && (
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
              >
                Logout
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6">
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lb-card flex flex-col justify-between p-6 lg:col-span-8">
            <div>
              <span className="inline-block rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 font-mono text-[11px] text-zinc-600">
                B2B MEDICAL EXCHANGE · RBAC AUTH · BALANCE LEDGER · HINDI/ENGLISH
                VOICE
              </span>
              <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-zinc-950 sm:text-4xl sm:leading-[1.12]">
                Medical deadstock exchange, emergency blood network &amp; voice
                copilot.
              </h1>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-600">
                Seller voice automatically lists products in English without
                adding to cart; customer voice highlights matching items up
                front; orders track paid advance and remaining delivery balance.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-4">
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="font-mono text-[10px] text-zinc-400">
                  ACTIVE ITEMS
                </div>
                <div className="mt-0.5 text-base font-semibold">
                  {items.length}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="font-mono text-[10px] text-zinc-400">
                  ORDERS TRACKED
                </div>
                <div className="mt-0.5 text-base font-semibold">
                  {orders.length}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="font-mono text-[10px] text-zinc-400">
                  DB SYNC
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-emerald-700">
                  {syncingDb ? "AUTO-SYNCING..." : "AUTO ON"}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="font-mono text-[10px] text-zinc-400">
                  VOICE ROLE
                </div>
                <div className="mt-0.5 text-base font-semibold uppercase">
                  {voiceRole === "buyer" ? "CUSTOMER" : "SELLER"}
                </div>
              </div>
            </div>
          </div>

          <div className="lb-card flex flex-col justify-between p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium text-zinc-600">
                3D MOTION STAGE
              </span>
              <div className="flex gap-1">
                {(["orbit", "pulse", "scan"] as MotionMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMotionMode(m)}
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] uppercase transition ${
                      motionMode === m
                        ? "bg-zinc-950 text-white"
                        : "border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="my-1 rounded-xl border border-zinc-200/70 bg-zinc-50/50">
              <ThreeMotionBentoStage
                motionScale={motionScale}
                motionMode={motionMode}
              />
            </div>

            <div>
              <div className="flex items-center justify-between font-mono text-[10px] text-zinc-500">
                <span>MOTION SPEED</span>
                <span>{motionScale.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.8}
                step={0.1}
                value={motionScale}
                onChange={(e) => setMotionScale(Number(e.target.value))}
                className="mt-1 w-full accent-zinc-950"
              />
            </div>
          </div>
        </section>

        <section className="lb-card mt-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                BILINGUAL VOICE ASSISTANT · HINDI &amp; ENGLISH
              </span>
              <h2 className="mt-2 text-lg font-semibold tracking-tight">
                {voiceRole === "seller"
                  ? "Seller Voice: Speak Product Details to List in English (No Cart Add)"
                  : "Customer Voice: Speak to Suggest Matching Products Up Front"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVoiceRole("buyer")}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    voiceRole === "buyer"
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  Customer Voice
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceRole("seller")}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    voiceRole === "seller"
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  Seller Voice
                </button>
              </div>

              <div className="flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVoiceLang("hi-IN")}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    voiceLang === "hi-IN"
                      ? "bg-emerald-600 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  Hindi (हिन्दी)
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceLang("en-IN")}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    voiceLang === "en-IN"
                      ? "bg-emerald-600 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  English
                </button>
              </div>

              <button
                type="button"
                onClick={toggleVoiceRecognition}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white transition ${
                  isListening
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-zinc-950 hover:bg-zinc-800"
                }`}
              >
                {isListening ? "Stop Mic ●" : "Start Voice Mic 🎤"}
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={voiceTranscript}
              onChange={(e) => setVoiceTranscript(e.target.value)}
              placeholder={
                voiceRole === "seller"
                  ? "Seller: Bol kar ya type karke English mein list karein (e.g., पैंटोप्राजोल बैच PNT-2609B एक्सपायरी Jan 2027 शहर Prayagraj मात्रा 80 रेट 40)"
                  : "Customer: Bol kar ya type karke front suggestions dekhein (e.g., Pantoprazole IV ya Pulse Oximeter)"
              }
              className="flex-1 rounded-xl border border-zinc-200 px-3.5 py-2 text-sm outline-none focus:border-zinc-950"
            />
            <button
              type="button"
              onClick={() => void processVoiceCommand(voiceTranscript)}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100"
            >
              Run Voice Command
            </button>
          </div>

          {voiceFeedback && (
            <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
              {voiceFeedback}
            </p>
          )}
        </section>

        {bannerMsg && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
            {bannerMsg}
          </div>
        )}

        {role === "seller" && (
          <section className="lb-card mt-6 p-6">
            <h2 className="text-lg font-semibold tracking-tight">
              Seller Listing — Add Medicine / Hospital Instrument
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Product details add karke publish karein. Neeche cards se
              availability add/remove bhi kar sakte hain.
            </p>
            <form
              onSubmit={handleAddSellerListing}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input
                type="text"
                placeholder="Medicine / Instrument name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <select
                value={newType}
                onChange={(e) =>
                  setNewType(e.target.value as "MEDICINE" | "INSTRUMENT")
                }
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-950"
              >
                <option value="MEDICINE">MEDICINE</option>
                <option value="INSTRUMENT">INSTRUMENT</option>
              </select>
              <input
                type="text"
                placeholder="Batch / Code (e.g. B-2026)"
                value={newBatch}
                onChange={(e) => setNewBatch(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <input
                type="text"
                placeholder="Expiry (YYYY-MM-DD)"
                value={newExpiry}
                onChange={(e) => setNewExpiry(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <input
                type="text"
                placeholder="City (e.g. Greater Noida)"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <input
                type="number"
                min={1}
                placeholder="Quantity"
                value={newQty}
                onChange={(e) => setNewQty(Number(e.target.value))}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <input
                type="number"
                min={1}
                placeholder="Rate (₹)"
                value={newRate}
                onChange={(e) => setNewRate(Number(e.target.value))}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <input
                type="text"
                placeholder="Salt / Formula / Uses"
                value={newUses}
                onChange={(e) => setNewUses(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />

              <div className="sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  className="rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-medium text-white transition hover:bg-zinc-800"
                >
                  + Publish Listing
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="mt-8">
          <div className="lb-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-1 flex-wrap gap-2">
              <input
                type="text"
                placeholder="Search by medicine name, salt/formula, or batch..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSuggestedItemIds([]);
                }}
                className="min-w-[220px] flex-1 rounded-xl border border-zinc-200 px-3.5 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <input
                type="text"
                placeholder="City filter..."
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-40 rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-950"
              />
              <button
                type="button"
                onClick={() => setRescueOnly((prev) => !prev)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  rescueOnly
                    ? "bg-amber-500 text-white"
                    : "border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                }`}
              >
                {rescueOnly
                  ? "Expiry Rescue Only ✓"
                  : "Near-Expiry Rescue (≤60d)"}
              </button>
              {suggestedItemIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSuggestedItemIds([]);
                    setSearchQuery("");
                  }}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Clear Suggestions
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1 rounded-full border border-zinc-200 bg-zinc-50 p-1">
              {(
                [
                  ["all", "All"],
                  ["medicine", "Medicines"],
                  ["instrument", "Instruments"],
                  ["blood", "Blood 30–40km"],
                ] as [CatalogTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    activeTab === key
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => {
              const inCart = cart.find(
                (c) => String(c.item.id) === String(item.id)
              );
              const isSuggested = suggestedItemIds.includes(String(item.id));
              const availableQty = Number(item.qty ?? 0);

              return (
                <div
                  key={String(item.id)}
                  className={`lb-card flex flex-col justify-between p-5 ${
                    isSuggested ? "ring-2 ring-emerald-500" : ""
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700">
                        {(item.item_type || "MEDICINE").toUpperCase()}
                      </span>
                      <span className="font-mono text-xs text-zinc-500">
                        {item.city || "India"}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {isSuggested && (
                        <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                          VOICE SUGGESTED
                        </span>
                      )}
                      {availableQty <= 0 && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
                          OUT OF STOCK (0)
                        </span>
                      )}
                      {typeof item.days_to_expiry === "number" &&
                        item.days_to_expiry <= 60 && (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                            NEAR-EXPIRY SALVAGE ({item.days_to_expiry}d)
                          </span>
                        )}
                      {item.cold_chain && (
                        <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-800">
                          COLD-CHAIN 2°C–8°C
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2.5 text-base font-semibold tracking-tight text-zinc-950">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                      {item.uses ||
                        item.details ||
                        "Verified B2B medical stock"}
                    </p>

                    <div className="mt-3 space-y-1 font-mono text-[11px] text-zinc-500">
                      <div>Batch: {item.code_or_batch || "—"}</div>
                      <div>
                        Expiry: {item.expiry_date || "—"}
                        {typeof item.days_to_expiry === "number"
                          ? ` (${item.days_to_expiry}d left)`
                          : ""}
                      </div>
                      <div>Available Qty: {availableQty}</div>
                    </div>
                  </div>

                  {role === "seller" && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2">
                      <button
                        type="button"
                        onClick={() => void handleAdjustAvailability(item, 10)}
                        className="rounded-lg border border-zinc-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAdjustAvailability(item, 1)}
                        className="rounded-lg border border-zinc-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAdjustAvailability(item, -1)}
                        className="rounded-lg border border-zinc-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleAdjustAvailability(item, -availableQty)
                        }
                        className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        0 Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveProduct(item)}
                        className="ml-auto rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3.5">
                    <div>
                      <div className="font-mono text-[10px] text-zinc-400">
                        UNIT RATE
                      </div>
                      <div className="text-sm font-semibold text-zinc-950">
                        ₹{item.rate ?? 0}
                      </div>
                    </div>

                    {availableQty <= 0 ? (
                      <span className="rounded-xl border border-zinc-200 bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-500">
                        Unavailable
                      </span>
                    ) : inCart ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQty(item.id, inCart.qty - 1)
                          }
                          className="h-8 w-8 rounded-lg border border-zinc-200 bg-white text-xs font-bold hover:bg-zinc-100"
                        >
                          −
                        </button>
                        <span className="min-w-[2rem] text-center font-mono text-xs font-semibold">
                          {inCart.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQty(item.id, inCart.qty + 1)
                          }
                          className="h-8 w-8 rounded-lg bg-zinc-950 text-xs font-bold text-white hover:bg-zinc-800"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(item)}
                        className="rounded-xl bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
                      >
                        + Add to Cart
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section id="customer-cart-section" className="lb-card mt-8 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                Your Order Cart ({cart.length} item{cart.length === 1 ? "" : "s"}
                )
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Pehle apni zaroorat ki items cart mein add karein, phir
                Proceed to Payment dabakar Delivery Address page par jayein.
              </p>
            </div>

            {cart.length > 0 && (
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono text-[10px] text-zinc-400">
                    CART TOTAL
                  </div>
                  <div className="font-mono text-base font-semibold text-zinc-950">
                    ₹{cartSummary.totalAmount}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOpenDeliveryAddressPage}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  Proceed to Payment →
                </button>
              </div>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">
              Cart abhi khaali hai — upar cards mein <b>+ Add to Cart</b> dabakar
              items chunein.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {cart.map(({ item, qty }) => (
                <div
                  key={String(item.id)}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-zinc-950">
                      {item.name}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      {(item.item_type || "MEDICINE").toUpperCase()} · ₹
                      {item.rate ?? 0} / unit · {item.city || "Greater Noida"}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, qty - 1)}
                        className="h-7 w-7 rounded-lg border border-zinc-200 bg-white text-xs font-bold"
                      >
                        −
                      </button>
                      <span className="min-w-[2rem] text-center font-mono text-xs font-semibold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, qty + 1)}
                        className="h-7 w-7 rounded-lg bg-zinc-950 text-xs font-bold text-white"
                      >
                        +
                      </button>
                    </div>

                    <div className="min-w-[4.5rem] text-right font-mono text-xs font-semibold text-zinc-950">
                      ₹{Number(item.rate || 0) * qty}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {orders.length > 0 && (
          <section className="lb-card mt-8 p-6">
            <h2 className="text-lg font-semibold tracking-tight">
              Orders &amp; Advance / Balance Ledger ({orders.length})
            </h2>
            <div className="mt-4 space-y-2.5">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-zinc-950">
                      {ord.id} · {ord.item_name}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      Status: {ord.payment_status} · Total: ₹{ord.total_amount}{" "}
                      · Paid: ₹{ord.paid_amount} · Due: ₹{ord.balance_due} ·
                      OTP: {ord.otp}
                    </div>
                  </div>

                  {Number(ord.balance_due) > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleSettleBalance(ord.id)}
                      className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Settle Due (₹{ord.balance_due})
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {checkoutPage === "address" && cart.length > 0 && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div
            className="mx-auto my-6 max-w-2xl rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl sm:p-8"
            style={{
              animation: "lbRiseIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) both",
            }}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <div>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                  STEP 2 OF 3 · DELIVERY ADDRESS PAGE
                </span>
                <h2 className="mt-2 text-xl font-semibold tracking-tight">
                  Delivery Address Details
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setCheckoutPage("none")}
                className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
              >
                Back to Cart ✕
              </button>
            </div>

            <form
              onSubmit={handleProceedFromAddressToPayment}
              className="mt-5 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Hospital / Pharmacy / Recipient Name
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress.recipientName}
                    onChange={(e) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        recipientName: e.target.value,
                      }))
                    }
                    placeholder="Himanshu Kushwaha"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress.phone}
                    onChange={(e) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }))
                    }
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                  Complete Delivery Address (Building / Street / Ward)
                </label>
                <input
                  type="text"
                  value={deliveryAddress.addressLine}
                  onChange={(e) =>
                    setDeliveryAddress((prev) => ({
                      ...prev,
                      addressLine: e.target.value,
                    }))
                  }
                  placeholder="Knowledge Park II / Bhardwaj Gurukulam Road..."
                  className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-950"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Landmark / Pickup-Drop Point
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress.landmark}
                    onChange={(e) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        landmark: e.target.value,
                      }))
                    }
                    placeholder="Near Main Gate"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    City
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress.city}
                    onChange={(e) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        city: e.target.value,
                      }))
                    }
                    placeholder="Greater Noida"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Pincode
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress.pincode}
                    onChange={(e) =>
                      setDeliveryAddress((prev) => ({
                        ...prev,
                        pincode: e.target.value,
                      }))
                    }
                    placeholder="201310"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3.5 py-2 font-mono text-sm outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-zinc-500">
                    CART SUMMARY ({cartSummary.totalUnits} UNITS)
                  </span>
                  <span className="font-mono text-sm font-semibold text-zinc-950">
                    Total: ₹{cartSummary.totalAmount}
                  </span>
                </div>
              </div>

              {addressError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                  {addressError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutPage("none")}
                  className="rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  ← Edit Cart
                </button>

                <button
                  type="submit"
                  className="rounded-xl bg-zinc-950 px-6 py-3 text-xs font-semibold text-white transition hover:bg-zinc-800"
                >
                  Proceed to Payment Page →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {checkoutPage === "payment" && cart.length > 0 && (() => {
        const totalAmount = cartSummary.totalAmount;
        const payNowAmount =
          paymentPlan === "ADVANCE_40_DELIVERY_60"
            ? Math.round(totalAmount * 0.4 * 100) / 100
            : totalAmount;
        const remainingAmount =
          Math.round((totalAmount - payNowAmount) * 100) / 100;

        const activeUpiId = useCustomPaymentOverride
          ? customUpiId.trim() || DEFAULT_UPI_ID
          : DEFAULT_UPI_ID;

        const activePayee = useCustomPaymentOverride
          ? customPayeeName.trim() || DEFAULT_PAYEE_NAME
          : DEFAULT_PAYEE_NAME;

        const upiIntentUrl = buildUpiPaymentLink({
          app: selectedUpiApp,
          upiId: activeUpiId,
          payeeName: activePayee,
          amount: payNowAmount,
          note: `StockSwap Cart (${cart.length} items)`,
        });

        const standardUpiUri = buildUpiPaymentLink({
          app: "generic",
          upiId: activeUpiId,
          payeeName: activePayee,
          amount: payNowAmount,
          note: `StockSwap Cart (${cart.length} items)`,
        });

        const fallbackGeneratedQr = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
          standardUpiUri
        )}`;

        const displayQrSrc = useCustomPaymentOverride
          ? customQrSrc.trim() || fallbackGeneratedQr
          : DEFAULT_QR_PATH;

        return (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/50 p-4 backdrop-blur-xs">
            <div
              className="mx-auto my-6 max-w-3xl rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl sm:p-8"
              style={{
                animation: "lbRiseIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) both",
              }}
            >
              <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
                <div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                    STEP 3 OF 3 · PAYMENT PAGE
                  </span>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight">
                    Payment &amp; UPI Settlement ({cart.length} Items ·{" "}
                    {cartSummary.totalUnits} Units)
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutPage("address")}
                    className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    ← Address Page
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutPage("none")}
                    className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
                  >
                    Close ✕
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase text-zinc-500">
                    Delivering To
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckoutPage("address")}
                    className="font-semibold text-zinc-950 underline"
                  >
                    Change Address
                  </button>
                </div>
                <div className="mt-1 font-semibold text-zinc-950">
                  {deliveryAddress.recipientName} · {deliveryAddress.phone}
                </div>
                <div className="text-zinc-600">{formattedAddressPreview}</div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block font-mono text-[11px] text-zinc-500">
                    PAYMENT PLAN
                  </label>
                  <select
                    value={paymentPlan}
                    onChange={(e) =>
                      setPaymentPlan(e.target.value as PaymentPlan)
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="ADVANCE_40_DELIVERY_60">
                      40% Advance (UPI/QR) + 60% Delivery
                    </option>
                    <option value="FULL_100">100% Upfront (UPI/QR)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[11px] text-zinc-500">
                    PICKUP / DROP OTP
                  </label>
                  <input
                    type="text"
                    value={handoffOtp}
                    onChange={(e) => setHandoffOtp(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] text-zinc-500">
                    UTR / TXN REF (OPTIONAL)
                  </label>
                  <input
                    type="text"
                    value={utrRef}
                    onChange={(e) => setUtrRef(e.target.value)}
                    placeholder="e.g. 633712345678"
                    className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-zinc-200 bg-white p-3">
                  <div className="font-mono text-[10px] text-zinc-400">
                    ORDER TOTAL
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold">
                    ₹{totalAmount}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <div className="font-mono text-[10px] text-emerald-700">
                    PAY NOW (
                    {paymentPlan === "ADVANCE_40_DELIVERY_60"
                      ? "40% ADVANCE"
                      : "100% FULL"}
                    )
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-950">
                    ₹{payNowAmount}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-3">
                  <div className="font-mono text-[10px] text-zinc-400">
                    ON DELIVERY BALANCE
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold">
                    ₹{remainingAmount}
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase text-zinc-600">
                    Select Payment App (Google Pay / Paytm / PhonePe)
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setUseCustomPaymentOverride((prev) => !prev)
                      }
                      className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                        useCustomPaymentOverride
                          ? "bg-emerald-600 text-white"
                          : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                    >
                      {useCustomPaymentOverride
                        ? "Custom Payment Active ✓"
                        : "+ Add / Edit Custom Payment"}
                    </button>

                    {useCustomPaymentOverride && (
                      <button
                        type="button"
                        onClick={() => {
                          setUseCustomPaymentOverride(false);
                          setCustomUpiId(DEFAULT_UPI_ID);
                          setCustomPayeeName(DEFAULT_PAYEE_NAME);
                          setCustomQrSrc(DEFAULT_QR_PATH);
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 hover:text-zinc-950"
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>

                {useCustomPaymentOverride && (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 sm:grid-cols-3">
                    <div>
                      <label className="block font-mono text-[10px] text-zinc-500">
                        CUSTOM UPI ID
                      </label>
                      <input
                        type="text"
                        value={customUpiId}
                        onChange={(e) => setCustomUpiId(e.target.value)}
                        placeholder={DEFAULT_UPI_ID}
                        className="mt-1 w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-zinc-500">
                        CUSTOM PAYEE NAME
                      </label>
                      <input
                        type="text"
                        value={customPayeeName}
                        onChange={(e) => setCustomPayeeName(e.target.value)}
                        placeholder={DEFAULT_PAYEE_NAME}
                        className="mt-1 w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-zinc-500">
                        CUSTOM QR (UPLOAD OR URL)
                      </label>
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customQrSrc}
                          onChange={(e) => setCustomQrSrc(e.target.value)}
                          placeholder={DEFAULT_QR_PATH}
                          className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 font-mono text-[11px]"
                        />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleOrderQrFile}
                          className="w-24 text-[10px]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {(
                    [
                      ["paytm", "Paytm"],
                      ["gpay", "Google Pay"],
                      ["phonepe", "PhonePe"],
                      ["generic", "BHIM / Other UPI"],
                    ] as [UpiAppChoice, string][]
                  ).map(([appKey, appLabel]) => (
                    <button
                      key={appKey}
                      type="button"
                      onClick={() => setSelectedUpiApp(appKey)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                        selectedUpiApp === appKey
                          ? "bg-zinc-950 text-white"
                          : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                    >
                      {appLabel}
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200/80 pt-4">
                  <div className="space-y-1.5 text-xs">
                    <div>
                      Payable Now:{" "}
                      <span className="font-mono text-sm font-semibold text-zinc-950">
                        ₹{payNowAmount}
                      </span>{" "}
                      <span className="text-zinc-500">
                        (Total ₹{totalAmount})
                      </span>
                    </div>
                    <div>
                      Payee:{" "}
                      <span className="font-medium text-zinc-900">
                        {activePayee}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span>UPI ID:</span>
                      <code className="rounded bg-white px-2 py-0.5 font-mono text-zinc-900">
                        {activeUpiId}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(activeUpiId);
                          setCopiedUpi(true);
                          setTimeout(() => setCopiedUpi(false), 2000);
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium hover:bg-zinc-100"
                      >
                        {copiedUpi ? "Copied ✓" : "Copy UPI"}
                      </button>
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Phone ke Paytm / Google Pay / PhonePe se QR scan karo ya
                      neeche payment button dabao.
                    </p>
                  </div>

                  <img
                    src={displayQrSrc}
                    alt={`${activePayee} UPI QR (${activeUpiId})`}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== fallbackGeneratedQr) {
                        img.src = fallbackGeneratedQr;
                      }
                    }}
                    className="h-32 w-32 rounded-xl border border-zinc-200 bg-white object-contain p-1.5"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={upiIntentUrl}
                  onClick={() =>
                    void handlePlaceCartOrder(activeUpiId, payNowAmount)
                  }
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-medium text-white transition hover:bg-emerald-700"
                >
                  Pay ₹{payNowAmount} via{" "}
                  {selectedUpiApp === "gpay"
                    ? "Google Pay"
                    : selectedUpiApp === "paytm"
                    ? "Paytm"
                    : selectedUpiApp === "phonepe"
                    ? "PhonePe"
                    : "UPI App"}{" "}
                  ↗
                </a>

                <button
                  type="button"
                  onClick={() =>
                    void handlePlaceCartOrder(activeUpiId, payNowAmount)
                  }
                  className="rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-900 hover:bg-zinc-100"
                >
                  Confirm &amp; Save Order
                </button>
              </div>

              {orderStatus && (
                <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                  {orderStatus}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {showBloodPage && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-4 backdrop-blur-xs">
          <div className="mx-auto max-w-4xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3">
              <h2 className="text-base font-semibold">
                Blood Availability &amp; Donation (30–40 km Radius)
              </h2>
              <button
                type="button"
                onClick={() => setShowBloodPage(false)}
                className="rounded-lg border border-zinc-200 px-3 py-1 text-xs font-medium"
              >
                Close ✕
              </button>
            </div>
            <BloodQuickPage />
          </div>
        </div>
      )}

      {activeAuthPage !== null && (
        <LoginPage
          isOpen={true}
          initialMode={activeAuthPage === "create" ? "register" : "login"}
          onSwitchToCreateAccount={() => setActiveAuthPage("create")}
          onSuccess={handleAuthSuccess}
        />
      )}

      <StockSwapAgent defaultRole={role === "seller" ? "seller" : "buyer"} />
    </div>
  );
}

export default function App() {
  return (
    <PageErrorBoundary>
      <StockSwapLandbookApp />
    </PageErrorBoundary>
  );
}