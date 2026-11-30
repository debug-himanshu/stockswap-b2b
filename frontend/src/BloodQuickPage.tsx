import React, { useMemo, useState } from "react";

interface BloodStockSuggestion {
  id: string;
  bloodGroup: string;
  bankOrDonorName: string;
  pickupPoint: string;
  lat: number;
  lng: number;
  distanceKm: number;
  unitsAvailable: number;
  pricePerUnit: number;
  coldChainStatus: string;
  upiId: string;
  accountNo: string;
  ifsc: string;
}

const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

const INITIAL_BLOOD_SUGGESTIONS_40KM: BloodStockSuggestion[] = [
  {
    id: "BLD-401",
    bloodGroup: "O+",
    bankOrDonorName: "Greater Noida RedCross Blood Bank",
    pickupPoint: "Alpha-1 Commercial Belt, Greater Noida",
    lat: 28.4744,
    lng: 77.515,
    distanceKm: 6.4,
    unitsAvailable: 14,
    pricePerUnit: 1450,
    coldChainStatus: "2°C–6°C Verified",
    upiId: "redcross.gnoida@upi",
    accountNo: "50200077182910",
    ifsc: "HDFC0001204",
  },
  {
    id: "BLD-402",
    bloodGroup: "B+",
    bankOrDonorName: "Knowledge Park LifeCare Blood Center",
    pickupPoint: "Knowledge Park III Medical Hub, Greater Noida",
    lat: 28.4636,
    lng: 77.4926,
    distanceKm: 4.2,
    unitsAvailable: 9,
    pricePerUnit: 1500,
    coldChainStatus: "2°C–6°C Verified",
    upiId: "lifecare.kp3@okicici",
    accountNo: "91802009941211",
    ifsc: "UTIB0000412",
  },
  {
    id: "BLD-403",
    bloodGroup: "A+",
    bankOrDonorName: "Noida Sector 62 Metro Blood Reserve",
    pickupPoint: "Sector 62 Institutional Area, Noida",
    lat: 28.6279,
    lng: 77.3649,
    distanceKm: 21.8,
    unitsAvailable: 11,
    pricePerUnit: 1600,
    coldChainStatus: "2°C–6°C Verified",
    upiId: "metroblood.sec62@ybl",
    accountNo: "309188271645",
    ifsc: "SBIN0004291",
  },
  {
    id: "BLD-404",
    bloodGroup: "AB+",
    bankOrDonorName: "Yatharth & NCR Emergency Blood Desk",
    pickupPoint: "Omega-1 Healthcare Corridor, Greater Noida",
    lat: 28.4581,
    lng: 77.5218,
    distanceKm: 9.5,
    unitsAvailable: 5,
    pricePerUnit: 1650,
    coldChainStatus: "2°C–6°C Verified",
    upiId: "yatharth.blood@upi",
    accountNo: "50200066120988",
    ifsc: "HDFC0002819",
  },
  {
    id: "BLD-405",
    bloodGroup: "O-",
    bankOrDonorName: "Delhi-Noida Express Trauma Blood Hub",
    pickupPoint: "Sector 18 / Sector 27 Medical Zone, Noida",
    lat: 28.5693,
    lng: 77.321,
    distanceKm: 28.6,
    unitsAvailable: 4,
    pricePerUnit: 1850,
    coldChainStatus: "Emergency Universal Stock",
    upiId: "traumablood.ncr@okaxis",
    accountNo: "92102003481920",
    ifsc: "UTIB0001092",
  },
  {
    id: "BLD-406",
    bloodGroup: "B-",
    bankOrDonorName: "Ghaziabad NH-24 Blood Bank Network",
    pickupPoint: "Vijay Nagar / NH-24 Bypass, Ghaziabad",
    lat: 28.6692,
    lng: 77.4538,
    distanceKm: 36.2,
    unitsAvailable: 6,
    pricePerUnit: 1750,
    coldChainStatus: "2°C–6°C Verified",
    upiId: "nh24blood.gzb@upi",
    accountNo: "409811209384",
    ifsc: "ICIC0001142",
  },
];

export const BloodQuickPage: React.FC = () => {
  const [bloodStockList, setBloodStockList] = useState<BloodStockSuggestion[]>(
    INITIAL_BLOOD_SUGGESTIONS_40KM
  );
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");
  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(40);
  const [actionMode, setActionMode] = useState<"BUY" | "SELL" | "DONATE">("BUY");

  // Buyer / Donor form state
  const [pickupPoint, setPickupPoint] = useState<string>(
    "Knowledge Park III Medical Hub, Greater Noida"
  );
  const [dropPoint, setDropPoint] = useState<string>(
    "Yatharth Super Speciality Hospital, Greater Noida"
  );
  const [unitsRequested, setUnitsRequested] = useState<number>(2);
  const [donorOrPatientName, setDonorOrPatientName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");

  // Seller Blood Sell form state
  const [sellBloodGroup, setSellBloodGroup] = useState<string>("O+");
  const [sellQuantityUnits, setSellQuantityUnits] = useState<number>(8);
  const [sellPricePerUnit, setSellPricePerUnit] = useState<number>(1500);
  const [sellPickupPoint, setSellPickupPoint] = useState<string>(
    "Knowledge Park III Medical Hub, Greater Noida"
  );
  const [sellDistanceKm, setSellDistanceKm] = useState<number>(5.0);
  const [sellColdChain, setSellColdChain] = useState<string>("2°C–6°C Verified");

  // Custom Seller / Blood Bank Payment Receiver Details
  const [useCustomSellerPayment, setUseCustomSellerPayment] = useState<boolean>(true);
  const [customReceiverName, setCustomReceiverName] = useState<string>(() =>
    localStorage.getItem("blood_seller_name") || "Knowledge Park LifeCare Blood Center"
  );
  const [customUpiId, setCustomUpiId] = useState<string>(() =>
    localStorage.getItem("blood_seller_upi") || "lifecare.kp3@okicici"
  );
  const [customAccountNo, setCustomAccountNo] = useState<string>(() =>
    localStorage.getItem("blood_seller_acc") || "91802009941211"
  );
  const [customIfsc, setCustomIfsc] = useState<string>(() =>
    localStorage.getItem("blood_seller_ifsc") || "UTIB0000412"
  );

  // Custom QR update state
  const [customQrSource, setCustomQrSource] = useState<string>(() =>
    localStorage.getItem("blood_seller_qr") || ""
  );
  const [qrUrlInput, setQrUrlInput] = useState<string>(() => {
    const saved = localStorage.getItem("blood_seller_qr") || "";
    return saved.startsWith("data:") ? "" : saved;
  });
  const [qrVersion, setQrVersion] = useState<number>(1);
  const [showSellerPaymentEditor, setShowSellerPaymentEditor] = useState<boolean>(false);

  // Payment checkout state
  const [paymentMode, setPaymentMode] = useState<"ADVANCE_40" | "FULL_100">("ADVANCE_40");
  const [paymentMethod, setPaymentMethod] = useState<"UPI_QR" | "BANK_TRANSFER" | "PAY_ON_DELIVERY">(
    "UPI_QR"
  );
  const [utrReference, setUtrReference] = useState<string>("");
  const [paymentPaid, setPaymentPaid] = useState<boolean>(false);
  const [bannerMessage, setBannerMessage] = useState<string>("");

  const availableSuggestions = useMemo(() => {
    const capRadius = Math.min(40, Math.max(1, maxRadiusKm));
    return bloodStockList.filter((item) => {
      const withinRadius = item.distanceKm <= capRadius;
      const groupMatches = selectedGroup === "ALL" || item.bloodGroup === selectedGroup;
      return withinRadius && groupMatches;
    });
  }, [bloodStockList, selectedGroup, maxRadiusKm]);

  const activeBank = useMemo(() => {
    return (
      availableSuggestions.find((s) => s.pickupPoint === pickupPoint) ||
      bloodStockList.find((s) => s.pickupPoint === pickupPoint) ||
      availableSuggestions[0] ||
      bloodStockList[0]
    );
  }, [availableSuggestions, bloodStockList, pickupPoint]);

  const effectiveReceiverName = useCustomSellerPayment
    ? customReceiverName.trim() || activeBank.bankOrDonorName
    : activeBank.bankOrDonorName;

  const effectiveUpiId = useCustomSellerPayment
    ? customUpiId.trim() || activeBank.upiId
    : activeBank.upiId;

  const effectiveAccountNo = useCustomSellerPayment
    ? customAccountNo.trim() || activeBank.accountNo
    : activeBank.accountNo;

  const effectiveIfsc = useCustomSellerPayment
    ? customIfsc.trim() || activeBank.ifsc
    : activeBank.ifsc;

  const activeUnitPrice = activeBank ? activeBank.pricePerUnit : 1500;

  const totalBuyAmount = useMemo(() => {
    return Math.max(1, unitsRequested) * activeUnitPrice;
  }, [unitsRequested, activeUnitPrice]);

  const payableNowAmount = useMemo(() => {
    if (paymentMethod === "PAY_ON_DELIVERY") return 0;
    return paymentMode === "ADVANCE_40" ? Math.round(totalBuyAmount * 0.4) : totalBuyAmount;
  }, [totalBuyAmount, paymentMode, paymentMethod]);

  const upiUri = useMemo(() => {
    return `upi://pay?pa=${encodeURIComponent(effectiveUpiId)}&pn=${encodeURIComponent(
      effectiveReceiverName
    )}&am=${payableNowAmount}&cu=INR`;
  }, [effectiveUpiId, effectiveReceiverName, payableNowAmount]);

  const isUsingCustomQr = Boolean(useCustomSellerPayment && customQrSource.trim());

  const qrCodeUrl = useMemo(() => {
    if (isUsingCustomQr) {
      const trimmed = customQrSource.trim();
      if (trimmed.startsWith("data:")) return trimmed;
      const sep = trimmed.includes("?") ? "&" : "?";
      return `${trimmed}${sep}v=${qrVersion}`;
    }
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
      upiUri
    )}&v=${qrVersion}`;
  }, [isUsingCustomQr, customQrSource, upiUri, qrVersion]);

  // Map coordinates & OpenStreetMap / Google Maps directions URLs for customer going to pickup blood
  const mapCoords = useMemo(() => {
    const lat = activeBank?.lat ?? 28.4636;
    const lng = activeBank?.lng ?? 77.4926;
    const delta = 0.025;
    const bbox = `${(lng - delta).toFixed(4)},${(lat - delta).toFixed(4)},${(lng + delta).toFixed(
      4
    )},${(lat + delta).toFixed(4)}`;
    const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
      bbox
    )}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`;
    const gmapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      dropPoint || "Current Hospital Location"
    )}&destination=${encodeURIComponent(
      `${lat},${lng} (${pickupPoint || activeBank?.pickupPoint || "Blood Pickup Hub"})`
    )}&travelmode=driving`;
    const estMinutes = Math.max(8, Math.round((activeBank?.distanceKm ?? 5) * 2.4));
    return { lat, lng, osmEmbedUrl, gmapsDirectionsUrl, estMinutes };
  }, [activeBank, pickupPoint, dropPoint]);

  function handleAddBloodForSale(e: React.FormEvent) {
    e.preventDefault();
    const qty = Number(sellQuantityUnits);
    const price = Number(sellPricePerUnit);
    const dist = Math.min(40, Math.max(0.5, Number(sellDistanceKm)));

    if (!qty || qty <= 0 || !price || price <= 0 || !sellPickupPoint.trim()) {
      setBannerMessage("Please enter valid blood quantity, unit price, and pickup point.");
      return;
    }

    const baseLat = activeBank?.lat ?? 28.4636;
    const baseLng = activeBank?.lng ?? 77.4926;

    const newEntry: BloodStockSuggestion = {
      id: `BLD-${Math.floor(500 + Math.random() * 499)}`,
      bloodGroup: sellBloodGroup,
      bankOrDonorName: (customReceiverName || "Verified Blood Seller").trim(),
      pickupPoint: sellPickupPoint.trim(),
      lat: Number((baseLat + (Math.random() - 0.5) * 0.03).toFixed(4)),
      lng: Number((baseLng + (Math.random() - 0.5) * 0.03).toFixed(4)),
      distanceKm: dist,
      unitsAvailable: qty,
      pricePerUnit: price,
      coldChainStatus: sellColdChain,
      upiId: (customUpiId || "seller.blood@upi").trim(),
      accountNo: (customAccountNo || "50200011223344").trim(),
      ifsc: (customIfsc || "HDFC0001204").trim(),
    };

    setBloodStockList((prev) => [newEntry, ...prev]);
    setSelectedGroup(sellBloodGroup);
    setPickupPoint(sellPickupPoint.trim());
    setBannerMessage(
      `Added ${qty} Unit(s) of ${sellBloodGroup} blood for sale at ₹${price.toLocaleString(
        "en-IN"
      )}/unit (${dist} km • Pickup: ${sellPickupPoint.trim()}).`
    );
  }

  function handleQrFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) return;
      setCustomQrSource(result);
      setQrUrlInput("");
      setUseCustomSellerPayment(true);
      setQrVersion((v) => v + 1);
      try {
        localStorage.setItem("blood_seller_qr", result);
      } catch {
        // Ignore storage quota errors
      }
      setBannerMessage(`Custom QR image uploaded ("${file.name}") and updated live.`);
    };
    reader.readAsDataURL(file);
  }

  function handleUpdateCustomQr() {
    const cleanUrl = qrUrlInput.trim();
    if (cleanUrl) {
      setCustomQrSource(cleanUrl);
      localStorage.setItem("blood_seller_qr", cleanUrl);
      setUseCustomSellerPayment(true);
      setQrVersion((v) => v + 1);
      setBannerMessage("Custom QR URL updated live for buyer payment.");
    } else if (customQrSource.startsWith("data:")) {
      setUseCustomSellerPayment(true);
      setQrVersion((v) => v + 1);
      setBannerMessage("Uploaded custom QR refreshed.");
    } else {
      setCustomQrSource("");
      localStorage.removeItem("blood_seller_qr");
      setQrVersion((v) => v + 1);
      setBannerMessage("Switched to dynamic UPI QR generated from your UPI ID.");
    }
  }

  function handleResetToAutoQr() {
    setCustomQrSource("");
    setQrUrlInput("");
    localStorage.removeItem("blood_seller_qr");
    setQrVersion((v) => v + 1);
    setBannerMessage("Custom QR cleared — using auto-generated UPI QR.");
  }

  function handleSaveSellerPaymentDetails() {
    localStorage.setItem("blood_seller_name", customReceiverName.trim());
    localStorage.setItem("blood_seller_upi", customUpiId.trim());
    localStorage.setItem("blood_seller_acc", customAccountNo.trim());
    localStorage.setItem("blood_seller_ifsc", customIfsc.trim());
    if (customQrSource.trim()) {
      try {
        localStorage.setItem("blood_seller_qr", customQrSource.trim());
      } catch {
        // Ignore storage quota errors
      }
    }
    setUseCustomSellerPayment(true);
    setQrVersion((v) => v + 1);
    setBannerMessage(
      `Custom Seller Payment Details Saved: ${customReceiverName || "Seller"} (UPI: ${
        customUpiId || "—"
      })`
    );
  }

  function handleSelectSuggestion(item: BloodStockSuggestion) {
    setSelectedGroup(item.bloodGroup);
    setPickupPoint(item.pickupPoint);
    if (!useCustomSellerPayment) {
      setCustomReceiverName(item.bankOrDonorName);
      setCustomUpiId(item.upiId);
      setCustomAccountNo(item.accountNo);
      setCustomIfsc(item.ifsc);
    }
    setPaymentPaid(false);
    setBannerMessage(
      `Map updated to ${item.bankOrDonorName} (${item.distanceKm} km away) • Pickup: ${item.pickupPoint}`
    );
  }

  function handleMarkPaymentDone() {
    if (paymentMethod !== "PAY_ON_DELIVERY" && !utrReference.trim()) {
      setBannerMessage("Please enter your 12-digit UPI UTR / Bank Reference ID before verifying payment.");
      return;
    }
    setPaymentPaid(true);
    setBannerMessage(
      paymentMethod === "PAY_ON_DELIVERY"
        ? `Pay on Cold-Chain Delivery selected (₹${totalBuyAmount.toLocaleString("en-IN")}).`
        : `Payment of ₹${payableNowAmount.toLocaleString("en-IN")} to ${effectiveReceiverName} (${effectiveUpiId}) verified (UTR: ${utrReference.trim()}).`
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pickupPoint.trim() || !dropPoint.trim()) {
      setBannerMessage("Please enter both Pickup Point and Drop Point.");
      return;
    }

    if (actionMode === "BUY") {
      if (paymentMethod !== "PAY_ON_DELIVERY" && !paymentPaid && !utrReference.trim()) {
        setBannerMessage(
          "Complete payment to the seller's UPI/Bank/QR details and enter UTR Reference ID to dispatch."
        );
        return;
      }

      const qtyToBuy = Math.min(activeBank?.unitsAvailable || unitsRequested, Math.max(1, unitsRequested));
      if (activeBank) {
        setBloodStockList((prev) =>
          prev
            .map((b) =>
              b.id === activeBank.id ? { ...b, unitsAvailable: Math.max(0, b.unitsAvailable - qtyToBuy) } : b
            )
            .filter((b) => b.unitsAvailable > 0)
        );
      }

      const paidLabel =
        paymentMethod === "PAY_ON_DELIVERY"
          ? `COD ₹${totalBuyAmount.toLocaleString("en-IN")}`
          : `${paymentMode === "ADVANCE_40" ? "40% Advance" : "100% Paid"} ₹${payableNowAmount.toLocaleString(
              "en-IN"
            )} → ${effectiveReceiverName} (${effectiveUpiId})`;

      setBannerMessage(
        `Blood Buy Order Dispatched (${selectedGroup === "ALL" ? activeBank.bloodGroup : selectedGroup}) • ${qtyToBuy} Unit(s) • ${paidLabel} • Pickup: ${pickupPoint.trim()} → Drop: ${dropPoint.trim()}`
      );
    } else {
      setBannerMessage(
        `Blood Donation Slot Scheduled (${selectedGroup === "ALL" ? activeBank.bloodGroup : selectedGroup}) • ${unitsRequested} Unit(s) • Pickup: ${pickupPoint.trim()} → Drop: ${dropPoint.trim()}${
          donorOrPatientName.trim() ? ` • Donor: ${donorOrPatientName.trim()}` : ""
        }`
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 text-slate-900 sm:px-6 lg:px-8 space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-200/90 bg-white/95 p-5 shadow-md med-3d-card">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
            Emergency Blood Dispatch • Within 40 km Radius + Live Pickup Map
          </p>
          <h2 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
            Blood Buy, Sell &amp; Donation — Live Pickup Location Map
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Customers can view the exact blood bank/pickup pin on the map, check distance &amp; ETA, and open turn-by-turn directions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSellerPaymentEditor((v) => !v)}
            className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            {showSellerPaymentEditor ? "Hide Payment & QR Setup" : "Payment & QR Setup"}
          </button>

          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setActionMode("BUY")}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                actionMode === "BUY"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Buy Blood
            </button>
            <button
              type="button"
              onClick={() => setActionMode("SELL")}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                actionMode === "SELL"
                  ? "bg-amber-400 text-slate-950 shadow-sm"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Sell Blood (Add Stock)
            </button>
            <button
              type="button"
              onClick={() => setActionMode("DONATE")}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                actionMode === "DONATE"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Donate Blood
            </button>
          </div>
        </div>
      </div>

      {bannerMessage && (
        <div className="flex items-center justify-between rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900 shadow-sm">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage("")}
            className="ml-4 text-xs font-bold text-teal-700 hover:text-teal-950"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Live Blood Pickup Location Map for Customers Going to Collect Blood */}
      <section className="rounded-2xl border border-teal-200/90 bg-white/95 p-5 shadow-md med-3d-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Customer Pickup Location Map
            </p>
            <h3 className="text-base font-extrabold text-slate-900">
              {activeBank?.bankOrDonorName} — {pickupPoint}
            </h3>
            <p className="text-xs text-slate-600">
              Distance: <strong className="text-rose-700">{activeBank?.distanceKm ?? 5} km</strong> •
              Est. Drive Time: <strong className="text-teal-800">~{mapCoords.estMinutes} mins</strong> •
              GPS: {mapCoords.lat}, {mapCoords.lng}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={mapCoords.gmapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 shadow-sm"
            >
              Open Route in Google Maps ↗
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 min-h-[260px]">
            <iframe
              title="Blood Pickup Location Map"
              src={mapCoords.osmEmbedUrl}
              className="h-64 w-full border-0 sm:h-72"
              loading="lazy"
            />
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-teal-100 bg-teal-50/50 p-4 space-y-3">
            <div className="space-y-2 text-xs">
              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <span className="block text-[11px] font-bold text-teal-700">
                  Blood Pickup Hub (Go Here)
                </span>
                <strong className="text-slate-900">{pickupPoint}</strong>
              </div>

              <div className="rounded-xl bg-white p-3 border border-slate-200">
                <span className="block text-[11px] font-bold text-amber-800">
                  Hospital / Customer Drop Point
                </span>
                <strong className="text-slate-900">{dropPoint || "Not set yet"}</strong>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Quick Switch Pickup Hub on Map
              </label>
              <select
                value={pickupPoint}
                onChange={(e) => setPickupPoint(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {bloodStockList.map((b) => (
                  <option key={b.id} value={b.pickupPoint}>
                    {b.bankOrDonorName} ({b.distanceKm} km) — {b.bloodGroup}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Seller Add Blood For Sale Panel */}
      {actionMode === "SELL" && (
        <section className="rounded-2xl border border-amber-300 bg-white/95 p-5 shadow-md med-3d-card space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-amber-900">
              Sell Blood — Add Blood Group &amp; Available Quantity (Within 40 km)
            </h3>
            <p className="text-xs text-slate-600">
              Add blood units to sell. Buyers within 40 km will see your listing, map pin, and payment details.
            </p>
          </div>

          <form onSubmit={handleAddBloodForSale} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6 items-end">
            <div>
              <label className="block text-xs font-bold text-amber-900">Blood Group</label>
              <select
                value={sellBloodGroup}
                onChange={(e) => setSellBloodGroup(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {BLOOD_GROUPS.map((grp) => (
                  <option key={grp} value={grp}>
                    {grp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-amber-900">Quantity (Units)</label>
              <input
                type="number"
                min={1}
                max={200}
                required
                value={sellQuantityUnits}
                onChange={(e) => setSellQuantityUnits(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Price / Unit (₹)</label>
              <input
                type="number"
                min={1}
                required
                value={sellPricePerUnit}
                onChange={(e) => setSellPricePerUnit(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-teal-800">Pickup Point</label>
              <input
                type="text"
                required
                value={sellPickupPoint}
                onChange={(e) => setSellPickupPoint(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Distance (Max 40 km)
              </label>
              <input
                type="number"
                min={0.5}
                max={40}
                step={0.5}
                value={sellDistanceKm}
                onChange={(e) => setSellDistanceKm(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <button
                type="submit"
                className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition"
              >
                + Add Blood For Sale
              </button>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-bold text-slate-700">
                Cold-Chain / Storage Note
              </label>
              <input
                type="text"
                value={sellColdChain}
                onChange={(e) => setSellColdChain(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
              <span>
                Receiving UPI: <strong className="text-teal-800">{effectiveUpiId}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowSellerPaymentEditor(true)}
                className="font-bold text-amber-800 underline"
              >
                Edit Receiver / QR
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Custom Seller / Blood Bank Payment & Custom QR Update Panel */}
      {showSellerPaymentEditor && (
        <section className="rounded-2xl border border-teal-300 bg-white/95 p-5 shadow-md med-3d-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Seller Custom Payment Details &amp; Custom QR Update
              </h3>
              <p className="text-xs text-slate-600">
                Upload a QR image file or paste a custom QR URL and click Update QR.
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-teal-800">
              <input
                type="checkbox"
                checked={useCustomSellerPayment}
                onChange={(e) => setUseCustomSellerPayment(e.target.checked)}
                className="accent-teal-600"
              />
              Use My Custom Payment Details
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">Seller / Blood Bank Name</label>
              <input
                type="text"
                value={customReceiverName}
                onChange={(e) => setCustomReceiverName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-teal-800">Custom UPI ID</label>
              <input
                type="text"
                value={customUpiId}
                onChange={(e) => setCustomUpiId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Bank Account Number</label>
              <input
                type="text"
                value={customAccountNo}
                onChange={(e) => setCustomAccountNo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">IFSC Code</label>
              <input
                type="text"
                value={customIfsc}
                onChange={(e) => setCustomIfsc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-bold text-amber-800">Custom QR Image URL</label>
                <input
                  type="text"
                  value={qrUrlInput}
                  onChange={(e) => setQrUrlInput(e.target.value)}
                  placeholder="https://example.com/my-payment-qr.png"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-teal-800">
                  Or Upload Custom QR Image File
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleQrFileUpload}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 file:mr-2 file:rounded-lg file:border-0 file:bg-teal-600 file:px-2.5 file:py-1 file:text-[11px] file:font-bold file:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-2 md:col-span-3">
                <button
                  type="button"
                  onClick={handleUpdateCustomQr}
                  className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  Update QR
                </button>
                <button
                  type="button"
                  onClick={handleResetToAutoQr}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Auto UPI QR
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              QR Status:{" "}
              <strong className="text-amber-800">
                {isUsingCustomQr ? "Custom QR Active" : "Auto UPI QR Active"}
              </strong>{" "}
              • Receiver: <strong className="text-slate-900">{effectiveReceiverName}</strong>
            </span>
            <button
              type="button"
              onClick={handleSaveSellerPaymentDetails}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
            >
              Save Payment &amp; QR Details
            </button>
          </div>
        </section>
      )}

      {/* Filter Bar: Blood Group + Within 40 km Radius */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-200/90 bg-white/95 p-4 shadow-sm med-3d-card">
        <div className="flex flex-wrap items-center gap-1.5">
          {["ALL", ...BLOOD_GROUPS].map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setSelectedGroup(grp)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedGroup === grp
                  ? "bg-rose-600 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-rose-50"
              }`}
            >
              {grp === "ALL" ? "All Groups" : grp}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-bold text-slate-700">
            Radius (Max 40 km): <strong className="text-rose-700">{Math.min(40, maxRadiusKm)} km</strong>
          </label>
          <input
            type="range"
            min={5}
            max={40}
            step={1}
            value={Math.min(40, maxRadiusKm)}
            onChange={(e) => setMaxRadiusKm(Number(e.target.value))}
            className="w-36 accent-rose-600"
          />
        </div>
      </div>

      {/* Main Grid: Within 40 km Suggestions + Pickup/Drop + Payment Checkout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900">
              Blood Available Within {Math.min(40, maxRadiusKm)} km ({availableSuggestions.length})
            </h3>
            <span className="text-xs text-slate-500">Click card to focus location on map</span>
          </div>

          {availableSuggestions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white/90 p-6 text-sm text-slate-600">
              No blood units found within {Math.min(40, maxRadiusKm)} km.{" "}
              <button
                type="button"
                onClick={() => {
                  setSelectedGroup("ALL");
                  setMaxRadiusKm(40);
                }}
                className="font-bold text-rose-700 underline"
              >
                Show All Groups (40 km)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {availableSuggestions.map((item) => {
                const isSelectedPickup = pickupPoint === item.pickupPoint;
                return (
                  <div
                    key={item.id}
                    onClick={() => handleSelectSuggestion(item)}
                    className={`cursor-pointer rounded-2xl border p-4 transition med-3d-card ${
                      isSelectedPickup
                        ? "border-rose-500 bg-rose-50/90 shadow-md"
                        : "border-teal-200/80 bg-white/95 hover:border-teal-400"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg bg-rose-100 border border-rose-200 px-2.5 py-1 text-xs font-extrabold text-rose-800">
                        {item.bloodGroup} • {item.unitsAvailable} Units Available
                      </span>
                      <span className="rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1 text-xs font-bold text-teal-800">
                        {item.distanceKm} km away
                      </span>
                    </div>

                    <h4 className="mt-2.5 text-sm font-extrabold text-slate-900">{item.bankOrDonorName}</h4>
                    <p className="mt-1 text-xs text-slate-700">
                      <strong className="text-teal-700">Pickup:</strong> {item.pickupPoint}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">{item.coldChainStatus}</p>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5">
                      <span className="text-sm font-extrabold text-slate-900">
                        ₹{item.pricePerUnit.toLocaleString("en-IN")} / unit
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActionMode("BUY");
                          handleSelectSuggestion(item);
                        }}
                        className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        Buy &amp; Pay
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pickup/Drop + Payment Checkout Form */}
        <div className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-teal-200/90 bg-white/95 p-5 shadow-md med-3d-card"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              {actionMode === "BUY"
                ? "Buy Blood — Pickup/Drop & Payment Checkout"
                : actionMode === "DONATE"
                ? "Donate Blood — Pickup & Drop Schedule"
                : "Buyer Route Preview & Instant Payment Check"}
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-teal-800">
                  Pickup Point (Blood Bank / Donor)
                </label>
                <input
                  type="text"
                  required
                  value={pickupPoint}
                  onChange={(e) => setPickupPoint(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-800">
                  Drop Point (Hospital / Ward)
                </label>
                <input
                  type="text"
                  required
                  value={dropPoint}
                  onChange={(e) => setDropPoint(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">Blood Group</label>
                <select
                  value={selectedGroup === "ALL" ? activeBank.bloodGroup : selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {BLOOD_GROUPS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Units</label>
                <input
                  type="number"
                  min={1}
                  max={activeBank?.unitsAvailable || 20}
                  value={unitsRequested}
                  onChange={(e) => setUnitsRequested(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {actionMode === "DONATE" ? "Donor Name" : "Patient / Contact"}
                </label>
                <input
                  type="text"
                  value={donorOrPatientName}
                  onChange={(e) => setDonorOrPatientName(e.target.value)}
                  placeholder="Full name"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Phone</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            {actionMode !== "DONATE" && (
              <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                      {useCustomSellerPayment
                        ? "Custom Seller Payment Receiver"
                        : "Blood Bank Payment Receiver"}
                    </p>
                    <p className="text-sm font-extrabold text-slate-900">{effectiveReceiverName}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Total Amount</p>
                    <p className="text-base font-extrabold text-teal-800">
                      ₹{totalBuyAmount.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 sm:grid-cols-3">
                  <div>
                    <span className="block text-[11px] text-slate-500">Receiver UPI ID</span>
                    <strong className="text-teal-800">{effectiveUpiId}</strong>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">Account Number</span>
                    <strong>{effectiveAccountNo}</strong>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500">IFSC Code</span>
                    <strong>{effectiveIfsc}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Payment Plan</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => {
                        setPaymentMode(e.target.value as "ADVANCE_40" | "FULL_100");
                        setPaymentPaid(false);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="ADVANCE_40">
                        40% Advance Now (₹{Math.round(totalBuyAmount * 0.4).toLocaleString("en-IN")})
                      </option>
                      <option value="FULL_100">
                        100% Full Payment Now (₹{totalBuyAmount.toLocaleString("en-IN")})
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700">Payment Mode</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => {
                        setPaymentMethod(
                          e.target.value as "UPI_QR" | "BANK_TRANSFER" | "PAY_ON_DELIVERY"
                        );
                        setPaymentPaid(false);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="UPI_QR">UPI QR / UPI App</option>
                      <option value="BANK_TRANSFER">IMPS / NEFT Bank Transfer</option>
                      <option value="PAY_ON_DELIVERY">Pay on Hospital Drop</option>
                    </select>
                  </div>
                </div>

                {paymentMethod !== "PAY_ON_DELIVERY" && (
                  <div className="grid grid-cols-1 items-center gap-4 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12">
                    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-900 sm:col-span-4">
                      <img
                        src={qrCodeUrl}
                        alt="Seller Payment QR"
                        className="h-28 w-28 object-contain"
                      />
                      <span className="mt-1 text-[11px] font-extrabold text-rose-700">
                        {isUsingCustomQr ? "Custom QR • " : "UPI QR • "}₹
                        {payableNowAmount.toLocaleString("en-IN")}
                      </span>
                    </div>

                    <div className="space-y-2.5 sm:col-span-8">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={upiUri}
                          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                        >
                          Pay ₹{payableNowAmount.toLocaleString("en-IN")} via UPI App
                        </a>
                        <button
                          type="button"
                          onClick={() => setShowSellerPaymentEditor(true)}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                        >
                          Update Custom QR
                        </button>
                        {paymentPaid && (
                          <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                            ✓ Payment Verified
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700">
                          Enter 12-Digit UPI UTR / Bank Transaction ID
                        </label>
                        <div className="mt-1 flex gap-2">
                          <input
                            type="text"
                            value={utrReference}
                            onChange={(e) => {
                              setUtrReference(e.target.value);
                              setPaymentPaid(false);
                            }}
                            placeholder="e.g., 633519842201"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={handleMarkPaymentDone}
                            className="shrink-0 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                          >
                            Verify Paid
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className={`w-full rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                actionMode === "BUY"
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : actionMode === "SELL"
                  ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                  : "bg-teal-600 text-white hover:bg-teal-700"
              }`}
            >
              {actionMode === "BUY"
                ? paymentMethod === "PAY_ON_DELIVERY"
                  ? `Confirm Blood Order (COD ₹${totalBuyAmount.toLocaleString("en-IN")})`
                  : `Confirm Blood Order & Dispatch (Payable ₹${payableNowAmount.toLocaleString("en-IN")})`
                : actionMode === "SELL"
                ? "Verify Payment & Dispatch Selected Blood Stock"
                : "Confirm Blood Donation Pickup"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default BloodQuickPage;
