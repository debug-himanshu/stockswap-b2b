import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import * as api from "./api";
import type { SessionUser } from "./api";
import BloodQuickPage from "./BloodQuickPage";
import { LoginPage } from "./LoginPage";
import StockSwapAgent from "./stockswapAgent";

type UserMode = "buyer" | "seller";
type CatalogTab = "all" | "medicine" | "instrument" | "blood";
type PaymentPlan = "FULL_100" | "ADVANCE_40_DELIVERY_60";
type MotionMode = "orbit" | "pulse" | "scan";
type UpiAppChoice = "gpay" | "paytm" | "phonepe" | "generic";
type CheckoutStepPage = "none" | "address" | "payment";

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
  // Always open Login Page first when website starts
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [activeAuthPage, setActiveAuthPage] = useState<
    "login" | "create" | null
  >("login");

  const [role, setRole] = useState<UserMode>("buyer");
  const [activeTab, setActiveTab] = useState<CatalogTab>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cityFilter, setCityFilter] = useState<string>("");
  const [motionScale, setMotionScale] = useState<number>(1.2);
  const [motionMode, setMotionMode] = useState<MotionMode>("orbit");
  const [items, setItems] = useState<CatalogItem[]>(FALLBACK_CATALOG);
  const [loadingItems, setLoadingItems] = useState<boolean>(false);
  const [bannerMsg, setBannerMsg] = useState<string>("");

  const [showBloodPage, setShowBloodPage] = useState<boolean>(false);

  // Customer Cart -> Separate Delivery Address Page -> Separate Payment Page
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
  const [customUpiId, setCustomUpiId] = useState<string>(DEFAULT_UPI_ID);
  const [customPayeeName, setCustomPayeeName] =
    useState<string>(DEFAULT_PAYEE_NAME);
  const [customQrSrc, setCustomQrSrc] = useState<string>(DEFAULT_QR_PATH);
  const [useCustomPaymentOverride, setUseCustomPaymentOverride] =
    useState<boolean>(false);
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [handoffOtp, setHandoffOtp] = useState<string>("4829");
  const [orderStatus, setOrderStatus] = useState<string>("");

  // Seller Listing Form (No payment inputs here — clean catalog upload only)
  const [newName, setNewName] = useState<string>("");
  const [newType, setNewType] = useState<"MEDICINE" | "INSTRUMENT">("MEDICINE");
  const [newBatch, setNewBatch] = useState<string>("");
  const [newExpiry, setNewExpiry] = useState<string>("");
  const [newCity, setNewCity] = useState<string>("Greater Noida");
  const [newQty, setNewQty] = useState<number>(50);
  const [newRate, setNewRate] = useState<number>(120);
  const [newUses, setNewUses] = useState<string>("");

  const fetchListings = async () => {
    setLoadingItems(true);
    try {
      const res = await api.getListings({
        q: searchQuery.trim(),
        city: cityFilter.trim(),
      });
      const payload = (res as { data?: unknown; items?: unknown }) ?? res;
      const rows = Array.isArray(payload)
        ? payload
        : Array.isArray((payload as { items?: unknown }).items)
        ? (payload as { items: CatalogItem[] }).items
        : Array.isArray((payload as { data?: { items?: unknown } }).data?.items)
        ? ((payload as { data: { items: CatalogItem[] } }).data
            .items as CatalogItem[])
        : Array.isArray((payload as { data?: unknown }).data)
        ? ((payload as { data: CatalogItem[] }).data as CatalogItem[])
        : null;

      if (rows && rows.length > 0) {
        setItems(rows);
        setBannerMsg("");
      }
    } catch {
      // Keep local catalog fallback smoothly
    }
    setLoadingItems(false);
  };

  useEffect(() => {
    void fetchListings();
  }, []);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const c = cityFilter.trim().toLowerCase();
    return items.filter((item) => {
      const typeUpper = (item.item_type || "MEDICINE").toUpperCase();
      if (activeTab === "medicine" && typeUpper !== "MEDICINE") return false;
      if (activeTab === "instrument" && typeUpper !== "INSTRUMENT") return false;
      if (activeTab === "blood" && typeUpper !== "BLOOD") return false;

      if (c && !(item.city || "").toLowerCase().includes(c)) return false;

      if (q) {
        const hay = `${item.name || ""} ${item.uses || ""} ${
          item.details || ""
        } ${item.code_or_batch || ""} ${item.mfg_company || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeTab, searchQuery, cityFilter]);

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

  const handleAddSellerListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setBannerMsg("Medicine ya instrument ka naam daalo.");
      return;
    }

    const draft: CatalogItem = {
      id: `LST-${Date.now().toString().slice(-4)}`,
      item_type: newType,
      name: newName.trim(),
      code_or_batch: newBatch.trim() || "BATCH-01",
      expiry_date: newExpiry.trim() || "2027-06-30",
      days_to_expiry: 45,
      city: newCity.trim() || "Greater Noida",
      qty: Math.max(1, Number(newQty) || 1),
      rate: Math.max(1, Number(newRate) || 1),
      uses: newUses.trim() || "Clinical B2B inventory",
      cold_chain: /insulin|vaccine|vial|inject|blood/i.test(
        `${newName} ${newUses}`
      ),
      seller_name: currentUser?.name || DEFAULT_PAYEE_NAME,
    };

    try {
      await api.createListing(draft as unknown as Record<string, unknown>);
    } catch {
      // Optimistic fallback
    }

    setItems((prev) => [draft, ...prev]);
    setNewName("");
    setNewBatch("");
    setNewExpiry("");
    setNewUses("");
    setBannerMsg(`Listing published: ${draft.name} (${draft.qty} units)`);
  };

  const addToCart = (item: CatalogItem) => {
    setOrderStatus("");
    setCart((prev) => {
      const existing = prev.find((c) => String(c.item.id) === String(item.id));
      if (existing) {
        return prev.map((c) =>
          String(c.item.id) === String(item.id)
            ? { ...c, qty: c.qty + 1 }
            : c
        );
      }
      return [...prev, { item, qty: 1 }];
    });
    setBannerMsg(`Added to cart: ${item.name}`);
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
    const remaining = Math.round((total - activePayNow) * 100) / 100;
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

    try {
      await api.createOrder({
        item_id: cart.map((c) => c.item.id).join(","),
        item_name: combinedNames,
        qty: cartSummary.totalUnits,
        total_amount: total,
        paid_amount: activePayNow,
        remaining_amount: remaining,
        payment_plan: paymentPlan,
        upi_id: activeUpi,
        upi_app: selectedUpiApp,
        otp: handoffOtp,
        delivery_address: fullAddressText,
        recipient_name: deliveryAddress.recipientName.trim(),
        phone: deliveryAddress.phone.trim(),
      });
    } catch {
      // Local feedback fallback
    }

    setOrderStatus(
      `Order confirmed via ${selectedUpiApp.toUpperCase()} → ${activeUpi} for ${
        cart.length
      } item(s). Pay Now: ₹${activePayNow} | Balance: ₹${remaining} | Deliver to: ${
        deliveryAddress.recipientName
      } (${fullAddressText}) | OTP: ${handoffOtp}`
    );
  };

  const handleAuthSuccess = (userData?: SessionUser) => {
    if (userData) {
      setCurrentUser(userData);
      if (userData.role === "seller" || userData.role === "buyer") {
        setRole(userData.role);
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
  };

  const handleLogout = () => {
    localStorage.removeItem("stockswap_user");
    localStorage.removeItem("stockswap_token");
    sessionStorage.removeItem("stockswap_user");
    setCurrentUser(null);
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
                onClick={() => setRole("buyer")}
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
                onClick={() => setRole("seller")}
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
                B2B MEDICAL EXCHANGE · 30–40KM BLOOD · CART → ADDRESS → PAYMENT
              </span>
              <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-zinc-950 sm:text-4xl sm:leading-[1.12]">
                Medical deadstock exchange, emergency blood network &amp; AI
                copilot.
              </h1>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-600">
                Search medicines by name, formula, or salt, add items to cart,
                fill delivery address on the dedicated address page, and proceed
                to the payment page at the end.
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
                  CART ITEMS
                </div>
                <div className="mt-0.5 text-base font-semibold">
                  {cart.length} ({cartSummary.totalUnits} qty)
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="font-mono text-[10px] text-zinc-400">
                  BLOOD RADIUS
                </div>
                <div className="mt-0.5 text-base font-semibold">30–40 km</div>
              </div>
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="font-mono text-[10px] text-zinc-400">
                  AI COPILOT
                </div>
                <div className="mt-0.5 text-base font-semibold uppercase">
                  {role}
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

        {bannerMsg && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
            {bannerMsg}
          </div>
        )}

        {/* Seller Mode: Add Listing WITHOUT Default Payment Fields */}
        {role === "seller" && (
          <section className="lb-card mt-6 p-6">
            <h2 className="text-lg font-semibold tracking-tight">
              Seller Listing — Add Medicine / Hospital Instrument
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Product details add karke publish karein. Delivery address aur
              payment checkout last mein buyer cart se hoga.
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

        {/* Catalog Section: Customer Adds Needed Items to Cart */}
        <section className="mt-8">
          <div className="lb-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-1 flex-wrap gap-2">
              <input
                type="text"
                placeholder="Search by medicine name, formula/salt, or batch..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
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
                onClick={() => void fetchListings()}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100"
              >
                {loadingItems ? "Syncing..." : "Sync DB"}
              </button>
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

              return (
                <div
                  key={String(item.id)}
                  className="lb-card flex flex-col justify-between p-5"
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
                      <div>Available Qty: {item.qty ?? "—"}</div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3.5">
                    <div>
                      <div className="font-mono text-[10px] text-zinc-400">
                        UNIT RATE
                      </div>
                      <div className="text-sm font-semibold text-zinc-950">
                        ₹{item.rate ?? 0}
                      </div>
                    </div>

                    {inCart ? (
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

        {/* Step 1: Cart Summary + "Proceed to Payment →" Opens Delivery Address Page */}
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
      </main>

      {/* Step 2: Dedicated Delivery Address Page */}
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

      {/* Step 3: Dedicated Payment Page */}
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

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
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