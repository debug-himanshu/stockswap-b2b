import React, { useEffect, useMemo, useState } from "react";
import { BloodQuickPage } from "./BloodQuickPage";
import LoginPage from "./LoginPage";
import { Medical3DBackground } from "./Medical3DBackground";
import StockSwapAgent from "./stockswapAgent";
const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000";

type ActivePage = "BUYER" | "SELLER";
type SearchByMode = "ALL" | "NAME" | "FORMULA";

interface ListingItem {
  id: string;
  name: string;
  formula?: string;
  category: "Medicine" | "Hospital Instrument" | "Medical Consumable" | "Industrial";
  quantity: number;
  unit: string;
  price_per_unit: number;
  expiry_date?: string;
  batch_no?: string;
  seller_name: string;
  seller_upi?: string;
  seller_account_no?: string;
  seller_ifsc?: string;
  pickup_point: string;
  drop_point?: string;
  city: string;
  distance_km: number;
  ai_notes?: string;
}

const DEFAULT_LISTINGS: ListingItem[] = [
  {
    id: "STK-101",
    name: "Ceftriaxone 1g Injection Vial (Sterile)",
    formula: "Ceftriaxone Sodium IP (1000mg)",
    category: "Medicine",
    quantity: 240,
    unit: "Vials",
    price_per_unit: 68,
    expiry_date: "2027-08-15",
    batch_no: "CEF-8841",
    seller_name: "MedCore Pharma & Cold-Chain Pvt Ltd",
    seller_upi: "medcore@upi",
    seller_account_no: "50200044192831",
    seller_ifsc: "HDFC0001204",
    pickup_point: "Alpha-1 Cold Storage Hub, Greater Noida",
    drop_point: "Yatharth Super Speciality Hospital, Greater Noida",
    city: "Greater Noida",
    distance_km: 5.8,
    ai_notes: "2°C–8°C cold-chain verified batch; sterile hospital grade.",
  },
  {
    id: "STK-104",
    name: "Augmentin 625 Duo Tablets",
    formula: "Amoxicillin Trihydrate IP (500mg) + Clavulanic Acid IP (125mg)",
    category: "Medicine",
    quantity: 420,
    unit: "Strips",
    price_per_unit: 185,
    expiry_date: "2027-11-30",
    batch_no: "AUG-5512",
    seller_name: "MedCore Pharma & Cold-Chain Pvt Ltd",
    seller_upi: "medcore@upi",
    seller_account_no: "50200044192831",
    seller_ifsc: "HDFC0001204",
    pickup_point: "Alpha-1 Cold Storage Hub, Greater Noida",
    drop_point: "Kailash Hospital Pharmacy, Noida",
    city: "Greater Noida",
    distance_km: 6.2,
    ai_notes: "Broad-spectrum antibiotic strip; ready for hospital ward supply.",
  },
  {
    id: "STK-105",
    name: "Lantus Solostar Pen Cartridge",
    formula: "Insulin Glargine IP (100 IU/ml)",
    category: "Medicine",
    quantity: 95,
    unit: "Pens",
    price_per_unit: 540,
    expiry_date: "2027-06-20",
    batch_no: "INS-9021",
    seller_name: "Apex Surgical & Clinical Systems",
    seller_upi: "apexsurgical@okicici",
    seller_account_no: "91802005541290",
    seller_ifsc: "UTIB0000412",
    pickup_point: "Sector 62 Medical Logistics Depot, Noida",
    drop_point: "Jaypee Hospital Endocrinology Unit, Noida",
    city: "Noida Sector 62",
    distance_km: 19.4,
    ai_notes: "Strict 2°C–8°C refrigerated dispatch required.",
  },
  {
    id: "STK-102",
    name: "Multipara Patient Monitor (5-Para ICU Grade)",
    formula: "ECG + SpO2 + NIBP + Resp + Temp Sensor Module",
    category: "Hospital Instrument",
    quantity: 6,
    unit: "Units",
    price_per_unit: 24500,
    seller_name: "Apex Surgical & Clinical Systems",
    seller_upi: "apexsurgical@okicici",
    seller_account_no: "91802005541290",
    seller_ifsc: "UTIB0000412",
    pickup_point: "Sector 62 Medical Logistics Depot, Noida",
    drop_point: "Jaypee Hospital ICU Bay, Noida Sector 128",
    city: "Noida Sector 62",
    distance_km: 19.4,
    ai_notes: "ECG, SpO2, NIBP, Temp sensors calibrated; 1-year clinical warranty.",
  },
  {
    id: "STK-103",
    name: "N95 Surgical Respirator Masks (5-Layer)",
    formula: "Meltblown Polypropylene Filtration Media (BFE >= 99%)",
    category: "Medical Consumable",
    quantity: 1500,
    unit: "Pieces",
    price_per_unit: 22,
    expiry_date: "2028-02-01",
    batch_no: "N95-3309",
    seller_name: "CarePlus Hospital Supply",
    seller_upi: "careplus@ybl",
    pickup_point: "Okhla Phase III Pharma Warehouse, New Delhi",
    drop_point: "Max Smart Super Speciality Hospital, Saket",
    city: "Delhi NCR",
    distance_km: 31.2,
    ai_notes: "Individually sealed sterile OT/ward packs; ready for immediate dispatch.",
  },
];

export function formatUiError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string") return err;
  return "Something went wrong. Please try again.";
}

export default function App() {
  const [authToken, setAuthToken] = useState<string>(() => localStorage.getItem("stockswap_token") || "");
  const [currentUserId, setCurrentUserId] = useState<string>(
    () => localStorage.getItem("stockswap_user") || "USR-2410"
  );
  const [bloodPageOpen, setBloodPageOpen] = useState<boolean>(false);
  const [activePage, setActivePage] = useState<ActivePage>("BUYER");

  const [listings, setListings] = useState<ListingItem[]>(DEFAULT_LISTINGS);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchByMode, setSearchByMode] = useState<SearchByMode>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [maxBuyerDistanceKm, setMaxBuyerDistanceKm] = useState<number>(40);

  // Seller custom profile, location & distance
  const [sellerCustomName, setSellerCustomName] = useState<string>(
    () => localStorage.getItem("stockswap_seller_custom_name") || "MedCore Pharma & Cold-Chain Pvt Ltd"
  );
  const [sellerLocation, setSellerLocation] = useState<string>(
    () => localStorage.getItem("stockswap_seller_location") || "Knowledge Park III, Greater Noida"
  );
  const [sellerDistanceKm, setSellerDistanceKm] = useState<number>(() => {
    const saved = Number(localStorage.getItem("stockswap_seller_distance_km"));
    return Number.isFinite(saved) && saved > 0 ? saved : 4.5;
  });

  const [sellerCustomUpi, setSellerCustomUpi] = useState<string>("medcore@upi");
  const [sellerCustomAccountNo, setSellerCustomAccountNo] = useState<string>("50200044192831");
  const [sellerCustomIfsc, setSellerCustomIfsc] = useState<string>("HDFC0001204");
  const [sellerDefaultPickup, setSellerDefaultPickup] = useState<string>(
    () => localStorage.getItem("stockswap_seller_location") || "Knowledge Park III Medical Hub, Greater Noida"
  );

  // Listing form state
  const [itemName, setItemName] = useState<string>("");
  const [itemFormula, setItemFormula] = useState<string>("");
  const [itemCategory, setItemCategory] = useState<ListingItem["category"]>("Medicine");
  const [itemQty, setItemQty] = useState<number>(50);
  const [itemUnit, setItemUnit] = useState<string>("Vials");
  const [itemPrice, setItemPrice] = useState<number>(120);
  const [itemExpiry, setItemExpiry] = useState<string>("2027-12-31");
  const [itemBatch, setItemBatch] = useState<string>("");
  const [itemPickupPoint, setItemPickupPoint] = useState<string>(
    () => localStorage.getItem("stockswap_seller_location") || "Knowledge Park III Medical Hub, Greater Noida"
  );
  const [itemDropPoint, setItemDropPoint] = useState<string>("");
  const [itemCity, setItemCity] = useState<string>(
    () => localStorage.getItem("stockswap_seller_location") || "Greater Noida"
  );
  const [itemDistanceKm, setItemDistanceKm] = useState<number>(() => {
    const saved = Number(localStorage.getItem("stockswap_seller_distance_km"));
    return Number.isFinite(saved) && saved > 0 ? saved : 4.5;
  });
  const [itemAiNotes, setItemAiNotes] = useState<string>("");
  const [aiGenerating, setAiGenerating] = useState<boolean>(false);

  // Checkout state (Buyer)
  const [checkoutItem, setCheckoutItem] = useState<ListingItem | null>(null);
  const [orderQty, setOrderQty] = useState<number>(10);
  const [checkoutPickupPoint, setCheckoutPickupPoint] = useState<string>("");
  const [checkoutDropPoint, setCheckoutDropPoint] = useState<string>("");
  const [paymentMode, setPaymentMode] = useState<"ADVANCE_40" | "FULL_100">("ADVANCE_40");
  const [deliverySchedule, setDeliverySchedule] = useState<string>("Express Same-Day (Within 4 Hours)");
  const [utrRef, setUtrRef] = useState<string>("");

  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    async function loadBackendListings() {
      try {
        const res = await fetch(`${API_BASE}/api/listings`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setListings(data);
        }
      } catch {
        // Keep local fallback listings if backend is offline
      }
    }
    loadBackendListings();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredListings = useMemo(() => {
    return listings
      .filter((item) => {
        const matchesCategory = categoryFilter === "ALL" || item.category === categoryFilter;
        const distVal = typeof item.distance_km === "number" ? item.distance_km : 5;
        const matchesDistance = distVal <= maxBuyerDistanceKm;
        const q = searchQuery.trim().toLowerCase();

        let matchesQuery = true;
        if (q) {
          const nameMatch = item.name.toLowerCase().includes(q);
          const formulaMatch = (item.formula || "").toLowerCase().includes(q);
          const metaMatch =
            item.seller_name.toLowerCase().includes(q) ||
            item.pickup_point.toLowerCase().includes(q) ||
            (item.drop_point || "").toLowerCase().includes(q) ||
            item.city.toLowerCase().includes(q) ||
            `${distVal} km`.includes(q);

          if (searchByMode === "NAME") {
            matchesQuery = nameMatch;
          } else if (searchByMode === "FORMULA") {
            matchesQuery = formulaMatch;
          } else {
            matchesQuery = nameMatch || formulaMatch || metaMatch;
          }
        }

        return matchesCategory && matchesDistance && matchesQuery;
      })
      .sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));
  }, [listings, categoryFilter, maxBuyerDistanceKm, searchQuery, searchByMode]);

  const checkoutTotal = useMemo(() => {
    if (!checkoutItem) return 0;
    return Math.max(1, orderQty) * checkoutItem.price_per_unit;
  }, [checkoutItem, orderQty]);

  const checkoutPayableNow = useMemo(() => {
    return paymentMode === "ADVANCE_40" ? Math.round(checkoutTotal * 0.4) : checkoutTotal;
  }, [checkoutTotal, paymentMode]);

  const checkoutQrSrc = useMemo(() => {
    if (!checkoutItem) return "";
    const upi = checkoutItem.seller_upi || sellerCustomUpi || "mediswap@upi";
    const upiUri = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(
      checkoutItem.seller_name
    )}&am=${checkoutPayableNow}&cu=INR`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiUri)}`;
  }, [checkoutItem, checkoutPayableNow, sellerCustomUpi]);

  function handleSaveSellerProfile() {
    const cleanName = sellerCustomName.trim() || "Verified Medical Supplier";
    const cleanLoc = sellerLocation.trim() || "Greater Noida";
    const cleanDist = Math.max(0.5, Number(sellerDistanceKm) || 1);
    setSellerCustomName(cleanName);
    setSellerLocation(cleanLoc);
    setSellerDistanceKm(cleanDist);
    setItemCity(cleanLoc);
    setItemPickupPoint(cleanLoc);
    setSellerDefaultPickup(cleanLoc);
    setItemDistanceKm(cleanDist);

    localStorage.setItem("stockswap_seller_custom_name", cleanName);
    localStorage.setItem("stockswap_seller_location", cleanLoc);
    localStorage.setItem("stockswap_seller_distance_km", String(cleanDist));
    setStatusMessage(
      `Seller profile saved: "${cleanName}" • Location: ${cleanLoc} • Distance: ${cleanDist} km`
    );
  }

  function handleLogout() {
    localStorage.removeItem("stockswap_token");
    localStorage.removeItem("stockswap_user");
    setAuthToken("");
    setStatusMessage("Logged out cleanly.");
  }

  async function handleAiAutoFill() {
    if (!itemName.trim()) {
      setErrorMessage("Enter medicine or medical equipment name first for AI specs.");
      return;
    }
    setErrorMessage("");
    setAiGenerating(true);
    try {
      const res = await fetch(`${API_BASE}/api/ai/describe-product`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: itemName, category: itemCategory }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.notes) setItemAiNotes(data.notes);
        if (data.unit) setItemUnit(data.unit);
        if (data.formula && !itemFormula.trim()) setItemFormula(data.formula);
        setStatusMessage("AI clinical & storage specifications generated.");
      } else {
        throw new Error("Fallback local AI template");
      }
    } catch {
      if (!itemFormula.trim()) {
        setItemFormula(`${itemName.trim()} Active Salt / Composition IP`);
      }
      setItemAiNotes(
        `Clinical-grade ${itemCategory.toLowerCase()} (${itemName.trim()}) with batch traceability and cold-chain/ward compliance for hospital procurement.`
      );
      setStatusMessage("AI medical summary & formula filled.");
    } finally {
      setAiGenerating(false);
    }
  }

  function handleAddSellerListing(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    const effectiveSeller = (sellerCustomName || "Verified Medical Supplier").trim();
    const effectiveLocation = (itemCity || sellerLocation || "Greater Noida").trim();
    const effectivePickup = (itemPickupPoint || sellerDefaultPickup || effectiveLocation).trim();
    const effectiveDistance = Math.max(0.5, Number(itemDistanceKm || sellerDistanceKm || 1));

    if (!itemName.trim() || itemQty <= 0 || itemPrice <= 0 || !effectivePickup) {
      setErrorMessage("Please fill product name, quantity, unit price, and pickup point.");
      return;
    }

    const newItem: ListingItem = {
      id: `STK-${Math.floor(100 + Math.random() * 900)}`,
      name: itemName.trim(),
      formula: itemFormula.trim() || undefined,
      category: itemCategory,
      quantity: Number(itemQty),
      unit: itemUnit.trim() || "Units",
      price_per_unit: Number(itemPrice),
      expiry_date: itemCategory === "Hospital Instrument" ? undefined : itemExpiry,
      batch_no: itemBatch.trim() || undefined,
      seller_name: effectiveSeller,
      seller_upi: sellerCustomUpi.trim() || undefined,
      seller_account_no: sellerCustomAccountNo.trim() || undefined,
      seller_ifsc: sellerCustomIfsc.trim() || undefined,
      pickup_point: effectivePickup,
      drop_point: itemDropPoint.trim() || undefined,
      city: effectiveLocation,
      distance_km: effectiveDistance,
      ai_notes: itemAiNotes.trim() || undefined,
    };

    setListings((prev) => [newItem, ...prev]);
    setItemName("");
    setItemFormula("");
    setItemBatch("");
    setItemDropPoint("");
    setItemAiNotes("");

    fetch(`${API_BASE}/api/listings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(newItem),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(() => {
        setStatusMessage(
          `Published & synced "${newItem.name}" (${newItem.formula || "Standard"}) • ${effectiveLocation} (${effectiveDistance} km).`
        );
      })
      .catch(() => {
        setStatusMessage(
          `Published "${newItem.name}" (${newItem.formula || "Standard"}) • ${effectiveLocation} (${effectiveDistance} km).`
        );
      });
  }

  function handleConfirmOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutItem) return;
    setErrorMessage("");

    const finalPickup = (checkoutPickupPoint || checkoutItem.pickup_point).trim();
    const finalDrop = checkoutDropPoint.trim();
    if (!finalPickup || !finalDrop) {
      setErrorMessage("Both Pickup Point and Hospital Drop Point are required.");
      return;
    }

    const qtyToBuy = Math.min(checkoutItem.quantity, Math.max(1, orderQty));
    setListings((prev) =>
      prev
        .map((it) =>
          it.id === checkoutItem.id ? { ...it, quantity: Math.max(0, it.quantity - qtyToBuy) } : it
        )
        .filter((it) => it.quantity > 0)
    );

    setStatusMessage(
      `Order confirmed for ${qtyToBuy} ${checkoutItem.unit} of "${checkoutItem.name}" (${checkoutItem.distance_km} km) | Pickup: ${finalPickup} → Drop: ${finalDrop} (${
        paymentMode === "ADVANCE_40" ? "40% Advance" : "100% Full"
      }: ₹${checkoutPayableNow.toLocaleString("en-IN")}) • ${deliverySchedule}${
        utrRef.trim() ? ` • UTR: ${utrRef.trim()}` : ""
      }`
    );
    setCheckoutItem(null);
    setUtrRef("");
  }

  if (!authToken) {
    return (
      <LoginPage
        onLoginSuccess={(token: string, userId?: string) => {
          localStorage.setItem("stockswap_token", token);
          if (userId) {
            localStorage.setItem("stockswap_user", userId);
            setCurrentUserId(userId);
            if (userId.toUpperCase().startsWith("SLR")) {
              setActivePage("SELLER");
            }
          }
          setAuthToken(token);
        }}
      />
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-br from-teal-50/90 via-slate-50 to-cyan-50/90 text-slate-900 med-3d-stage">
      <Medical3DBackground variant="LIGHT" />

      {/* Top Medical Navigation & Mode Bar */}
      <div className="sticky top-0 z-50 border-b border-teal-200/80 bg-white/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3 py-1 text-xs font-extrabold text-white shadow-sm med-3d-float">
              <span className="h-2 w-2 rounded-full bg-emerald-200" />
              + MediCare B2B
            </span>

            <button
              type="button"
              onClick={() => setBloodPageOpen(false)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                !bloodPageOpen
                  ? "bg-teal-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-teal-50"
              }`}
            >
              Medical &amp; Surgical Supply
            </button>

            <button
              type="button"
              onClick={() => setBloodPageOpen(true)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                bloodPageOpen
                  ? "bg-rose-600 text-white shadow-sm"
                  : "border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100"
              }`}
            >
              Blood Bank &amp; 40 km Dispatch
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="hidden sm:inline rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 font-semibold text-teal-800">
              {sellerCustomName} • {sellerLocation} ({sellerDistanceKm} km)
            </span>
          </div>
        </div>
      </div>

      {bloodPageOpen ? (
        <div className="relative z-10 min-h-[90vh]">
          <BloodQuickPage />
        </div>
      ) : (
        <div className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {/* Header */}
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-200/80 bg-white/95 p-5 shadow-md backdrop-blur-md med-3d-card">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                {`Healthcare Procurement • ${activePage === "SELLER" ? "Supplier & Pharmacy Portal" : "Hospital & Clinic Catalog"}`}
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                {activePage === "SELLER"
                  ? `${sellerCustomName} — ${sellerLocation} (${sellerDistanceKm} km)`
                  : "Clinical Medicine, ICU Devices & Consumables"}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border border-teal-200 bg-teal-50/70 p-0.5">
                <button
                  type="button"
                  onClick={() => setActivePage("BUYER")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    activePage === "BUYER"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-slate-700 hover:bg-white"
                  }`}
                >
                  Hospital Buyer
                </button>
                <button
                  type="button"
                  onClick={() => setActivePage("SELLER")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    activePage === "SELLER"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-slate-700 hover:bg-white"
                  }`}
                >
                  Medical Seller
                </button>
              </div>

              <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                ID: <strong className="font-bold text-teal-700">{currentUserId}</strong>
              </span>

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Logout
              </button>
            </div>
          </header>

          {/* Status / Error Banners */}
          {statusMessage && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900 shadow-sm">
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage("")}
                className="ml-4 text-xs font-bold text-teal-700 hover:text-teal-950"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 shadow-sm">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage("")}
                className="ml-4 text-xs font-bold text-rose-700 hover:text-rose-950"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* SELLER PAGE */}
          {activePage === "SELLER" ? (
            <div className="space-y-6">
              <section className="rounded-2xl border border-teal-200/80 bg-white/95 p-5 shadow-md med-3d-card">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Custom Seller Name, Location &amp; Distance Setup
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Set your custom seller/pharmacy name, exact location, and distance (km) so buyers see it during search.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveSellerProfile}
                    className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 shadow-sm"
                  >
                    Save Seller Profile &amp; Location
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-teal-800">
                      Custom Seller / Pharmacy Name
                    </label>
                    <input
                      type="text"
                      value={sellerCustomName}
                      onChange={(e) => setSellerCustomName(e.target.value)}
                      placeholder="e.g., Apex Medico & Surgical Hub"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-teal-800">
                      Your Location (Area / City / Hub)
                    </label>
                    <input
                      type="text"
                      value={sellerLocation}
                      onChange={(e) => {
                        setSellerLocation(e.target.value);
                        setItemCity(e.target.value);
                        setItemPickupPoint(e.target.value);
                      }}
                      placeholder="e.g., Alpha-2, Greater Noida"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-amber-800">
                      Distance From Buyer Hub (km)
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={200}
                      step={0.5}
                      value={sellerDistanceKm}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSellerDistanceKm(val);
                        setItemDistanceKm(val);
                      }}
                      placeholder="e.g., 6.5"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-200/80 pt-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">UPI ID (For QR)</label>
                    <input
                      type="text"
                      value={sellerCustomUpi}
                      onChange={(e) => setSellerCustomUpi(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Bank Account Number</label>
                    <input
                      type="text"
                      value={sellerCustomAccountNo}
                      onChange={(e) => setSellerCustomAccountNo(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">IFSC Code</label>
                    <input
                      type="text"
                      value={sellerCustomIfsc}
                      onChange={(e) => setSellerCustomIfsc(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-teal-200/80 bg-white/95 p-5 shadow-md med-3d-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Add Medicine / Surgical Instrument Stock
                  </h2>
                  <button
                    type="button"
                    onClick={handleAiAutoFill}
                    disabled={aiGenerating}
                    className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {aiGenerating ? "Generating Clinical Specs..." : "AI Auto-Fill Clinical Specs"}
                  </button>
                </div>

                <form onSubmit={handleAddSellerListing} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Medicine / Medical Device Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Augmentin 625 / Insulin Glargine"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-teal-800">
                      Medicine Formula / Composition (Salt)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Amoxicillin 500mg + Clavulanic Acid 125mg"
                      value={itemFormula}
                      onChange={(e) => setItemFormula(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Medical Category</label>
                    <select
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value as ListingItem["category"])}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Medicine">Medicine</option>
                      <option value="Hospital Instrument">Hospital Instrument</option>
                      <option value="Medical Consumable">Medical Consumable</option>
                      <option value="Industrial">Industrial</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-teal-800">Seller Location / City</label>
                    <input
                      type="text"
                      required
                      value={itemCity}
                      onChange={(e) => setItemCity(e.target.value)}
                      placeholder="e.g., Greater Noida"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-amber-800">Distance (km)</label>
                    <input
                      type="number"
                      min={0.5}
                      max={200}
                      step={0.5}
                      required
                      value={itemDistanceKm}
                      onChange={(e) => setItemDistanceKm(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-teal-800">Pickup Point (Pharmacy / Depot)</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Alpha-1 Cold Hub, Greater Noida"
                      value={itemPickupPoint}
                      onChange={(e) => setItemPickupPoint(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-amber-800">Suggested Drop Point (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g., Nearby Hospital Pharmacy"
                      value={itemDropPoint}
                      onChange={(e) => setItemDropPoint(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Available Quantity</label>
                    <input
                      type="number"
                      min={1}
                      value={itemQty}
                      onChange={(e) => setItemQty(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Unit (Vials / Strips / Units)</label>
                    <input
                      type="text"
                      value={itemUnit}
                      onChange={(e) => setItemUnit(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Price Per Unit (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={itemPrice}
                      onChange={(e) => setItemPrice(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Batch Number (Optional)</label>
                    <input
                      type="text"
                      placeholder="BCH-2026"
                      value={itemBatch}
                      onChange={(e) => setItemBatch(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Expiry Date</label>
                    <input
                      type="date"
                      value={itemExpiry}
                      onChange={(e) => setItemExpiry(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Cold-Chain / Clinical Notes
                    </label>
                    <textarea
                      rows={2}
                      value={itemAiNotes}
                      onChange={(e) => setItemAiNotes(e.target.value)}
                      placeholder="Temperature range, sterility, certification or pack details..."
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700 shadow-sm"
                    >
                      Publish Medical Stock to Catalog
                    </button>
                  </div>
                </form>
              </section>
            </div>
          ) : (
            /* BUYER PAGE */
            <div className="space-y-6">
              {checkoutItem && (
                <section className="rounded-2xl border-2 border-teal-500 bg-white p-5 shadow-xl med-3d-card">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                        Buy Medicine / Stock Checkout — {checkoutItem.distance_km} km away
                      </p>
                      <h2 className="text-lg font-extrabold text-slate-900">{checkoutItem.name}</h2>
                      {checkoutItem.formula && (
                        <p className="text-xs font-semibold text-teal-800">
                          Formula: {checkoutItem.formula}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCheckoutItem(null)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Close
                    </button>
                  </div>

                  <form onSubmit={handleConfirmOrder} className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    <div className="space-y-4 md:col-span-8">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-bold text-teal-800">
                            Pickup Point (Dispatch Origin)
                          </label>
                          <input
                            type="text"
                            required
                            value={checkoutPickupPoint}
                            onChange={(e) => setCheckoutPickupPoint(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-amber-800">
                            Drop Point (Hospital / Ward)
                          </label>
                          <input
                            type="text"
                            required
                            value={checkoutDropPoint}
                            onChange={(e) => setCheckoutDropPoint(e.target.value)}
                            placeholder="e.g., Kailash Hospital Pharmacy, Noida"
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700">
                            Order Qty (Max {checkoutItem.quantity})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={checkoutItem.quantity}
                            value={orderQty}
                            onChange={(e) => setOrderQty(Number(e.target.value))}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700">Payment Plan</label>
                          <select
                            value={paymentMode}
                            onChange={(e) => setPaymentMode(e.target.value as "ADVANCE_40" | "FULL_100")}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                          >
                            <option value="ADVANCE_40">40% Advance Now (60% on Delivery)</option>
                            <option value="FULL_100">100% Full Payment Now</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700">Dispatch Slot</label>
                          <select
                            value={deliverySchedule}
                            onChange={(e) => setDeliverySchedule(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                          >
                            <option value="Express Same-Day (Within 4 Hours)">Express Same-Day (Within 4 Hours)</option>
                            <option value="Tomorrow Morning (9 AM - 12 PM)">Tomorrow Morning (9 AM - 12 PM)</option>
                            <option value="Scheduled Cold-Chain Slot">Scheduled Cold-Chain Slot</option>
                          </select>
                        </div>
                      </div>

                      <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 text-xs text-slate-700 space-y-1">
                        <p>
                          <strong>Seller:</strong> {checkoutItem.seller_name} •{" "}
                          <strong className="text-teal-800">{checkoutItem.city}</strong> (
                          <strong className="text-amber-800">{checkoutItem.distance_km} km</strong>)
                        </p>
                        <p>
                          <strong>Route:</strong>{" "}
                          <span className="font-semibold text-teal-800">
                            {checkoutPickupPoint || checkoutItem.pickup_point}
                          </span>{" "}
                          →{" "}
                          <span className="font-semibold text-amber-800">
                            {checkoutDropPoint || checkoutItem.drop_point || "Enter Drop Point above"}
                          </span>
                        </p>
                        <p>
                          <strong>UPI ID:</strong> {checkoutItem.seller_upi || sellerCustomUpi}
                        </p>
                        <p className="pt-1 text-sm font-extrabold text-teal-800">
                          Total: ₹{checkoutTotal.toLocaleString("en-IN")} | Payable Now: ₹
                          {checkoutPayableNow.toLocaleString("en-IN")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex-1 min-w-[200px]">
                          <label className="block text-xs font-bold text-slate-700">
                            UPI UTR / Reference (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g., 633519842201"
                            value={utrRef}
                            onChange={(e) => setUtrRef(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700 shadow-sm"
                        >
                          Confirm &amp; Buy Medicine
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center rounded-xl border border-teal-200 bg-teal-50/40 p-3 text-center text-slate-900 md:col-span-4">
                      <img
                        src={checkoutQrSrc}
                        alt="Supplier Payment QR"
                        className="h-36 w-36 rounded-lg border border-slate-200 bg-white object-contain p-1"
                      />
                      <p className="mt-2 text-xs font-extrabold text-teal-800">
                        Pay ₹{checkoutPayableNow.toLocaleString("en-IN")} via UPI QR
                      </p>
                    </div>
                  </form>
                </section>
              )}

              {/* Search by Medicine Name OR Formula + Distance & Category Filter */}
              <div className="rounded-2xl border border-teal-200/80 bg-white/95 p-4 shadow-sm med-3d-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-1 min-w-[260px] items-center gap-2">
                    <input
                      type="text"
                      placeholder={
                        searchByMode === "FORMULA"
                          ? "Search by medicine formula (e.g., Amoxicillin + Clavulanic Acid, Insulin Glargine)..."
                          : searchByMode === "NAME"
                          ? "Search by medicine name (e.g., Augmentin, Ceftriaxone, Lantus)..."
                          : "Search by medicine name, formula/salt, seller, location, or km..."
                      }
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Search Field Selector: All / Medicine Name / Formula */}
                  <div className="flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50/70 p-1">
                    {(
                      [
                        { id: "ALL", label: "Name + Formula" },
                        { id: "NAME", label: "By Medicine Name" },
                        { id: "FORMULA", label: "By Formula / Salt" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSearchByMode(m.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                          searchByMode === m.id
                            ? "bg-teal-600 text-white shadow-sm"
                            : "text-slate-700 hover:bg-white"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Formula Search Chips */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 mr-1">Quick Formula:</span>
                    {[
                      "Ceftriaxone",
                      "Amoxicillin",
                      "Insulin Glargine",
                      "Polypropylene",
                    ].map((salt) => (
                      <button
                        key={salt}
                        type="button"
                        onClick={() => {
                          setSearchByMode("FORMULA");
                          setSearchQuery(salt);
                        }}
                        className="rounded-full border border-teal-200 bg-teal-50/60 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        {salt}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-700">
                        Within: <span className="text-teal-700">{maxBuyerDistanceKm} km</span>
                      </label>
                      <input
                        type="range"
                        min={2}
                        max={100}
                        step={1}
                        value={maxBuyerDistanceKm}
                        onChange={(e) => setMaxBuyerDistanceKm(Number(e.target.value))}
                        className="w-24 accent-teal-600"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {["ALL", "Medicine", "Hospital Instrument", "Medical Consumable"].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                            categoryFilter === cat
                              ? "bg-teal-600 text-white shadow-sm"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Product Grid Showing Medicine Name, Formula, Distance & Direct Buy */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredListings.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-teal-200/80 bg-white/95 p-5 shadow-md backdrop-blur-md med-3d-card"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-1 text-[11px] font-bold text-teal-800">
                          {item.category}
                        </span>
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
                          {item.distance_km} km away
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-extrabold text-slate-900">{item.name}</h3>
                      {item.formula && (
                        <p className="mt-1 rounded-lg border border-teal-200/80 bg-teal-50/70 px-2.5 py-1 text-xs font-bold text-teal-900">
                          Formula: {item.formula}
                        </p>
                      )}

                      <p className="mt-2 text-xs font-semibold text-slate-700">
                        Seller: <span className="text-teal-800">{item.seller_name}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Location: <strong className="text-slate-700">{item.city}</strong> •{" "}
                        <strong className="text-amber-800">{item.distance_km} km</strong>
                      </p>

                      <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-2.5 text-xs space-y-1">
                        <p className="text-slate-700">
                          <span className="font-bold text-teal-700">Pickup:</span> {item.pickup_point}
                        </p>
                        {item.drop_point && (
                          <p className="text-slate-700">
                            <span className="font-bold text-amber-700">Drop:</span> {item.drop_point}
                          </p>
                        )}
                      </div>

                      {item.ai_notes && (
                        <p className="mt-2 rounded-xl border border-teal-100 bg-teal-50/50 p-2.5 text-xs text-slate-600">
                          {item.ai_notes}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-700">
                        <span>
                          Stock: <strong className="text-slate-900">{item.quantity} {item.unit}</strong>
                        </span>
                        {item.expiry_date && (
                          <span>
                            Exp: <strong className="text-amber-700">{item.expiry_date}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                      <div>
                        <p className="text-xs text-slate-500">Unit Price</p>
                        <p className="text-lg font-extrabold text-teal-700">
                          ₹{item.price_per_unit.toLocaleString("en-IN")}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutItem(item);
                          setOrderQty(Math.min(10, item.quantity));
                          setCheckoutPickupPoint(item.pickup_point);
                          setCheckoutDropPoint(item.drop_point || "");
                        }}
                        className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 shadow-sm"
                      >
                        Buy Medicine
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}<StockSwapAgent />
        </div>
      )}
    </div>
  );
}
