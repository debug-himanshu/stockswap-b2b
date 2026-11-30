import React, { useCallback, useEffect, useRef, useState } from 'react';
import LoginPage from './LoginPage';
import { API_BASE, apiFetch, clearAuthSession, getStoredUserId } from './api';

const ALL_INDIA_HUBS = [
  'Greater Noida',
  'Noida',
  'Ghaziabad',
  'Delhi NCR',
  'Lucknow',
  'Prayagraj',
  'Agra',
  'Varanasi',
  'Kanpur',
  'Mumbai',
  'Pune',
  'Ahmedabad',
  'Vadodara',
  'Surat',
  'Indore',
  'Nagpur',
  'Hyderabad',
  'Bengaluru',
  'Chennai',
  'Kochi',
  'Visakhapatnam',
  'Chandigarh',
  'Jaipur',
  'Kolkata',
  'Bhubaneswar',
  'Guwahati',
];

const MEDICAL_CATEGORIES = [
  'Hospital Instrument',
  'ICU & Diagnostic Equipment',
  'Surgical & Consumables',
  'Medical Requirement / PPE',
];

const PAYMENT_METHODS = [
  'UPI',
  'NEFT / RTGS',
  'Card',
  'Credit Terms (15 Days)',
];

type PaymentOptionMode = 'FULL_100' | 'ADVANCE_40_DELIVERY_60';

interface SellerCatalogItem {
  id: string;
  item_type: 'MEDICINE' | 'INSTRUMENT';
  name: string;
  code_or_batch: string;
  mfg_company: string;
  mfg_date: string;
  expiry_date: string;
  days_to_expiry: number;
  city: string;
  country: string;
  qty: number;
  rate: number;
  details: string;
  uses: string;
  shelf_life: string;
  photos: string[];
  seller_name: string;
  seller_upi_id: string;
  seller_qr_image: string;
  seller_account_no: string;
  seller_ifsc: string;
}

interface BuyerCheckoutState {
  item: SellerCatalogItem;
  buyQty: number;
  paymentMode: PaymentOptionMode;
  paymentMethod: string;
  referenceId: string;
}

interface CustomerOrderRecord {
  order_id: string;
  buyer_id: string;
  catalog_id: string;
  item_type: 'MEDICINE' | 'INSTRUMENT';
  item_name: string;
  code_or_batch: string;
  qty: number;
  unit_rate: number;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  payment_plan: PaymentOptionMode;
  payment_method: string;
  reference_id: string;
  seller_name: string;
  seller_upi_id: string;
  city: string;
  delivery_status: string;
  payment_status: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid image file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

function computeDaysToExpiry(expiryDateStr: string, fallbackDays = 60): number {
  if (!expiryDateStr) return fallbackDays;
  const target = new Date(`${expiryDateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return fallbackDays;
  const diffDays = Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

export default function App() {
  const [currentUserId, setCurrentUserId] = useState<string>(() => getStoredUserId() || '');
  const [activePage, setActivePage] = useState<'BUYER' | 'SELLER'>(() => {
    try {
      const savedRole = localStorage.getItem('x-stockswap-role');
      return savedRole === 'SELLER' ? 'SELLER' : 'BUYER';
    } catch {
      return 'BUYER';
    }
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    Boolean(getStoredUserId())
  );

  const [catalogItems, setCatalogItems] = useState<SellerCatalogItem[]>([]);
  const [customerOrders, setCustomerOrders] = useState<CustomerOrderRecord[]>([]);
  const [companyName, setCompanyName] = useState('Sharma Distributors Pvt Ltd');

  // ==================== SELLER CUSTOM PAYMENT DETAILS ====================
  const sellerQrInputRef = useRef<HTMLInputElement | null>(null);
  const [sellerCustomName, setSellerCustomName] = useState('Himanshu Medical Hub');
  const [sellerCustomUpiId, setSellerCustomUpiId] = useState('himanshu@okaxis');
  const [sellerCustomAccountNo, setSellerCustomAccountNo] = useState('50200084920145');
  const [sellerCustomIfsc, setSellerCustomIfsc] = useState('HDFC0001824');
  const [sellerCustomQrImage, setSellerCustomQrImage] = useState('');

  // ==================== SELLER: SEPARATE MEDICINE FORM ====================
  const medPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [medName, setMedName] = useState('');
  const [medBatchNo, setMedBatchNo] = useState('');
  const [medMfgCompany, setMedMfgCompany] = useState('');
  const [medMfgDate, setMedMfgDate] = useState('');
  const [medExpiryDate, setMedExpiryDate] = useState('');
  const [medExpiryNotes, setMedExpiryNotes] = useState('');
  const [medMfgDetails, setMedMfgDetails] = useState('');
  const [medCity, setMedSellerCity] = useState('Greater Noida');
  const [medCountry, setMedCountry] = useState('India');
  const [medStockQty, setMedStockQty] = useState('');
  const [medUnitRate, setMedUnitRate] = useState('');
  const [medExtraDetails, setMedExtraDetails] = useState('');
  const [medUses, setMedUses] = useState('');
  const [medShelfLife, setMedShelfLife] = useState('');
  const [medPhotos, setMedPhotos] = useState<string[]>([]);
  const [medLastPhotoName, setMedLastPhotoName] = useState('');
  const [medAiLoading, setMedAiLoading] = useState(false);

  // ==================== SELLER: SEPARATE HOSPITAL INSTRUMENT FORM ====================
  const instPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [instName, setInstName] = useState('');
  const [instSerialOrBatch, setInstSerialOrBatch] = useState('');
  const [instCategory, setInstCategory] = useState('Hospital Instrument');
  const [instMfgCompany, setInstMfgCompany] = useState('');
  const [instMfgDate, setInstMfgDate] = useState('');
  const [instExpiryDate, setInstExpiryDate] = useState('');
  const [instExpiryNotes, setInstExpiryNotes] = useState('');
  const [instMfgDetails, setInstMfgDetails] = useState('');
  const [instCity, setInstSellerCity] = useState('Greater Noida');
  const [instCountry, setInstCountry] = useState('India');
  const [instStockQty, setInstStockQty] = useState('');
  const [instUnitRate, setInstUnitRate] = useState('');
  const [instExtraDetails, setInstExtraDetails] = useState('');
  const [instUses, setInstUses] = useState('');
  const [instShelfLife, setInstShelfLife] = useState('');
  const [instPhotos, setInstPhotos] = useState<string[]>([]);
  const [instLastPhotoName, setInstLastPhotoName] = useState('');
  const [instAiLoading, setInstAiLoading] = useState(false);

  // ==================== BUYER CHECKOUT FOR SELLER-UPLOADED PRODUCT ====================
  const [checkout, setCheckout] = useState<BuyerCheckoutState | null>(null);

  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 8).toFixed(2)),
      ry: Number((nx * 10).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const loadCatalogData = useCallback(async () => {
    setErrorMessage('');
    try {
      const [healthRes, catalogRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE}/health`).catch(() => null),
        fetch(`${API_BASE}/seller/catalog`),
        fetch(`${API_BASE}/orders`).catch(() => null),
      ]);

      if (healthRes && healthRes.ok) {
        const healthData = await healthRes.json();
        if (healthData.company_name) setCompanyName(healthData.company_name);
      }

      if (catalogRes.ok) {
        const list: SellerCatalogItem[] = await catalogRes.json();
        setCatalogItems(Array.isArray(list) ? list : []);
      }

      if (ordersRes && ordersRes.ok) {
        const ordList: CustomerOrderRecord[] = await ordersRes.json();
        setCustomerOrders(Array.isArray(ordList) ? ordList : []);
      }
    } catch {
      setErrorMessage(
        'Backend API se connect nahi ho pa raha. Check karein ki FastAPI port 8000 par chal raha hai.'
      );
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadCatalogData();
    }
  }, [isAuthenticated, loadCatalogData]);

  const handleLoginSuccess = (loggedInUserId: string, role: 'BUYER' | 'SELLER') => {
    setCurrentUserId(loggedInUserId);
    setActivePage(role);
    setIsAuthenticated(true);
    setStatusMessage(`Logged in as ${role} — opened ${role} Page (${loggedInUserId})`);
  };

  const handleSwitchPage = (targetPage: 'BUYER' | 'SELLER') => {
    setActivePage(targetPage);
    setCheckout(null);
    try {
      localStorage.setItem('x-stockswap-role', targetPage);
    } catch {
      // Ignore storage restrictions
    }
    setStatusMessage(`Switched to ${targetPage} Page`);
  };

  const handleLogout = () => {
    clearAuthSession();
    try {
      localStorage.removeItem('x-stockswap-role');
    } catch {
      // Ignore storage restrictions
    }
    setCurrentUserId('');
    setIsAuthenticated(false);
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleSellerQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setSellerCustomQrImage(dataUrl);
      setStatusMessage('Custom Seller QR uploaded.');
    } catch {
      setErrorMessage('Unable to upload QR image.');
    }
  };

  const runAiAssist = async (
    mode: 'MEDICINE' | 'INSTRUMENT',
    nameOverride?: string,
    photoOverride?: string
  ) => {
    const nameText = (nameOverride ?? (mode === 'MEDICINE' ? medName : instName)).trim();
    const photoText = (
      photoOverride ?? (mode === 'MEDICINE' ? medLastPhotoName : instLastPhotoName)
    ).trim();
    const extraCat =
      mode === 'MEDICINE'
        ? `${medMfgCompany} ${medMfgDetails} ${medExtraDetails}`
        : `${instCategory} ${instMfgCompany} ${instMfgDetails} ${instExtraDetails}`;

    if (!nameText && !photoText) {
      setErrorMessage(
        `Enter ${
          mode === 'MEDICINE' ? 'medicine' : 'hospital instrument'
        } name or upload a photo for AI uses & shelf life.`
      );
      return;
    }

    if (mode === 'MEDICINE') setMedAiLoading(true);
    else setInstAiLoading(true);
    setErrorMessage('');

    try {
      const res = await fetch(`${API_BASE}/ai/product-insights`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku_name: nameText,
          photo_name: photoText,
          category: `${mode} ${extraCat}`.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (mode === 'MEDICINE') {
          if (data.uses) setMedUses(data.uses);
          if (data.shelf_life) setMedShelfLife(data.shelf_life);
        } else {
          if (data.uses) setInstUses(data.uses);
          if (data.shelf_life) setInstShelfLife(data.shelf_life);
        }
        setStatusMessage('AI generated uses & shelf life.');
        return;
      }
      throw new Error('Fallback AI');
    } catch {
      const combined = `${nameText} ${photoText} ${extraCat}`.toLowerCase();
      if (mode === 'MEDICINE') {
        setMedUses(
          combined.includes('paracetamol') || combined.includes('dolo') || combined.includes('fever')
            ? 'Antipyretic and analgesic relief for fever, body ache, headache, and mild-to-moderate pain.'
            : `Targeted pharmaceutical therapy for ${
                nameText || photoText
              }; verify label and clinical indication before dispensing.`
        );
        setMedShelfLife(
          '24–36 months from manufacturing date (store below 25°C in a cool, dry place).'
        );
      } else {
        setInstUses(
          combined.includes('oximeter') || combined.includes('ecg') || combined.includes('bp')
            ? 'Clinical diagnostic & patient vitals monitoring in hospital wards, ICU, and clinics.'
            : `Hospital & clinical procedure instrument for ${
                nameText || photoText
              }; inspect sterilization & calibration before use.`
        );
        setInstShelfLife(
          '36–60 months service / sterile shelf life under proper storage.'
        );
      }
      setStatusMessage('AI generated uses & shelf life.');
    } finally {
      if (mode === 'MEDICINE') setMedAiLoading(false);
      else setInstAiLoading(false);
    }
  };

  const handleMedPhotosSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setMedLastPhotoName(files[0].name);
    const urls = await Promise.all(files.map((f) => readFileAsDataUrl(f).catch(() => '')));
    const valid = urls.filter(Boolean);
    if (valid.length > 0) setMedPhotos((prev) => [...prev, ...valid]);
    if (!medUses || !medShelfLife) {
      runAiAssist('MEDICINE', medName, files[0].name);
    }
  };

  const handleInstPhotosSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setInstLastPhotoName(files[0].name);
    const urls = await Promise.all(files.map((f) => readFileAsDataUrl(f).catch(() => '')));
    const valid = urls.filter(Boolean);
    if (valid.length > 0) setInstPhotos((prev) => [...prev, ...valid]);
    if (!instUses || !instShelfLife) {
      runAiAssist('INSTRUMENT', instName, files[0].name);
    }
  };

  const handlePublishMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const cleanName = medName.trim();
    const qty = Number(medStockQty);
    const rate = Number(medUnitRate);
    if (!cleanName || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate <= 0) {
      setErrorMessage('Please enter medicine name, valid stock quantity, and rate.');
      return;
    }

    const days = computeDaysToExpiry(medExpiryDate, 60);
    const compiledDetails = [
      medExtraDetails.trim(),
      medMfgDetails.trim() ? `Mfg Details: ${medMfgDetails.trim()}` : '',
      medExpiryNotes.trim() ? `Expiry Details: ${medExpiryNotes.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    setLoading(true);
    try {
      const res = await apiFetch('/seller/catalog', {
        method: 'POST',
        body: JSON.stringify({
          item_type: 'MEDICINE',
          name: cleanName,
          code_or_batch: medBatchNo.trim() || 'MED-BATCH-01',
          mfg_company: medMfgCompany.trim() || 'Not specified',
          mfg_date: medMfgDate || 'Not specified',
          expiry_date: medExpiryDate || `${days} days remaining`,
          days_to_expiry: days,
          city: medCity.trim() || 'Greater Noida',
          country: medCountry.trim() || 'India',
          qty,
          rate,
          details: compiledDetails,
          uses:
            medUses.trim() ||
            `Pharmaceutical therapy for ${cleanName}; verify label before dispensing.`,
          shelf_life:
            medShelfLife.trim() ||
            '24 months from manufacturing date (store in cool, dry place).',
          photos: medPhotos,
          seller_name: sellerCustomName.trim() || companyName,
          seller_upi_id: sellerCustomUpiId.trim(),
          seller_qr_image: sellerCustomQrImage,
          seller_account_no: sellerCustomAccountNo.trim(),
          seller_ifsc: sellerCustomIfsc.trim().toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to publish medicine.');

      setMedName('');
      setMedBatchNo('');
      setMedMfgCompany('');
      setMedMfgDate('');
      setMedExpiryDate('');
      setMedExpiryNotes('');
      setMedMfgDetails('');
      setMedStockQty('');
      setMedUnitRate('');
      setMedExtraDetails('');
      setMedUses('');
      setMedShelfLife('');
      setMedPhotos([]);
      setMedLastPhotoName('');

      setStatusMessage(`Medicine "${cleanName}" published to Buyer Page.`);
      await loadCatalogData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to publish medicine.');
    } finally {
      setLoading(false);
    }
  };

  const handlePublishInstrument = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const cleanName = instName.trim();
    const qty = Number(instStockQty);
    const rate = Number(instUnitRate);
    if (!cleanName || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate <= 0) {
      setErrorMessage('Please enter hospital instrument name, valid stock quantity, and rate.');
      return;
    }

    const days = computeDaysToExpiry(instExpiryDate, 180);
    const compiledDetails = [
      `Category: ${instCategory}`,
      instExtraDetails.trim(),
      instMfgDetails.trim() ? `Mfg Details: ${instMfgDetails.trim()}` : '',
      instExpiryNotes.trim() ? `Expiry/Warranty: ${instExpiryNotes.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    setLoading(true);
    try {
      const res = await apiFetch('/seller/catalog', {
        method: 'POST',
        body: JSON.stringify({
          item_type: 'INSTRUMENT',
          name: cleanName,
          code_or_batch: instSerialOrBatch.trim() || 'INST-01',
          mfg_company: instMfgCompany.trim() || 'Not specified',
          mfg_date: instMfgDate || 'Not specified',
          expiry_date: instExpiryDate || `${days} days remaining`,
          days_to_expiry: days,
          city: instCity.trim() || 'Greater Noida',
          country: instCountry.trim() || 'India',
          qty,
          rate,
          details: compiledDetails,
          uses:
            instUses.trim() ||
            `Hospital clinical instrument use for ${cleanName}; verify calibration & sterility before use.`,
          shelf_life:
            instShelfLife.trim() ||
            '36–60 months service / sterile shelf life under proper storage.',
          photos: instPhotos,
          seller_name: sellerCustomName.trim() || companyName,
          seller_upi_id: sellerCustomUpiId.trim(),
          seller_qr_image: sellerCustomQrImage,
          seller_account_no: sellerCustomAccountNo.trim(),
          seller_ifsc: sellerCustomIfsc.trim().toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to publish hospital instrument.');

      setInstName('');
      setInstSerialOrBatch('');
      setInstMfgCompany('');
      setInstMfgDate('');
      setInstExpiryDate('');
      setInstExpiryNotes('');
      setInstMfgDetails('');
      setInstStockQty('');
      setInstUnitRate('');
      setInstExtraDetails('');
      setInstUses('');
      setInstShelfLife('');
      setInstPhotos([]);
      setInstLastPhotoName('');

      setStatusMessage(`Hospital Instrument "${cleanName}" published to Buyer Page.`);
      await loadCatalogData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to publish instrument.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCatalogItem = async (itemId: string) => {
    setErrorMessage('');
    setStatusMessage('');
    setLoading(true);
    try {
      const res = await apiFetch(`/seller/catalog/${itemId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      if (checkout?.item.id === itemId) setCheckout(null);
      setStatusMessage('Product removed from catalog.');
      await loadCatalogData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete item.');
    } finally {
      setLoading(false);
    }
  };

  const openBuyerProductCheckout = (item: SellerCatalogItem) => {
    setCheckout({
      item,
      buyQty: 1,
      paymentMode: 'FULL_100',
      paymentMethod: 'UPI',
      referenceId: '',
    });
  };

  const handleConfirmBuyerPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout) return;
    setErrorMessage('');
    setStatusMessage('');

    const qty = Math.max(1, Math.min(checkout.item.qty, Number(checkout.buyQty) || 1));
    const totalAmount = Number((qty * checkout.item.rate).toFixed(2));
    const payableNow =
      checkout.paymentMode === 'ADVANCE_40_DELIVERY_60'
        ? Number((totalAmount * 0.4).toFixed(2))
        : totalAmount;
    const remainingAtDelivery = Number((totalAmount - payableNow).toFixed(2));

    setLoading(true);
    try {
      const res = await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          target_type: 'CATALOG',
          target_id: checkout.item.id,
          amount: payableNow,
          total_amount: totalAmount,
          payment_plan: checkout.paymentMode,
          payment_method: checkout.paymentMethod,
          reference_id: checkout.referenceId.trim(),
          payer_id: currentUserId || 'Buyer',
          receiver_name: checkout.item.seller_name || sellerCustomName,
          receiver_account_no: checkout.item.seller_account_no || sellerCustomAccountNo,
          receiver_ifsc: checkout.item.seller_ifsc || sellerCustomIfsc,
          receiver_upi_id: checkout.item.seller_upi_id || sellerCustomUpiId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Payment failed');

      const finalRef = data.reference_id || checkout.referenceId.trim() || '';

      await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          buyer_id: currentUserId || 'Buyer',
          catalog_id: checkout.item.id,
          item_type: checkout.item.item_type,
          item_name: checkout.item.name,
          code_or_batch: checkout.item.code_or_batch,
          qty,
          unit_rate: checkout.item.rate,
          total_amount: totalAmount,
          paid_amount: payableNow,
          remaining_amount: remainingAtDelivery,
          payment_plan: checkout.paymentMode,
          payment_method: checkout.paymentMethod,
          reference_id: finalRef,
          seller_name: checkout.item.seller_name || sellerCustomName,
          seller_upi_id: checkout.item.seller_upi_id || sellerCustomUpiId,
          city: checkout.item.city || 'Greater Noida',
        }),
      });

      setStatusMessage(
        checkout.paymentMode === 'ADVANCE_40_DELIVERY_60'
          ? `40% Advance Paid: ₹${payableNow} of ₹${totalAmount} (Remaining ₹${remainingAtDelivery} at time of delivery) • Ref: ${finalRef}.`
          : `Full Payment Paid: ₹${payableNow} for ${checkout.item.name} • Ref: ${finalRef}.`
      );
      setCheckout(null);
      await loadCatalogData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process payment.');
    } finally {
      setLoading(false);
    }
  };

  const handleSettleRemaining60 = async (orderId: string) => {
    setErrorMessage('');
    setStatusMessage('');
    setLoading(true);
    try {
      const res = await apiFetch(`/orders/${orderId}/settle-remaining`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to settle remaining payment.');
      setStatusMessage(`Order ${orderId} remaining 60% settled — Status: PAID.`);
      await loadCatalogData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to settle remaining balance.');
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  const checkoutTotal = checkout
    ? Number(
        (
          Math.max(1, Math.min(checkout.item.qty, Number(checkout.buyQty) || 1)) *
          checkout.item.rate
        ).toFixed(2)
      )
    : 0;
  const checkoutPayableNow = checkout
    ? checkout.paymentMode === 'ADVANCE_40_DELIVERY_60'
      ? Number((checkoutTotal * 0.4).toFixed(2))
      : checkoutTotal
    : 0;
  const checkoutRemainingAtDelivery = checkout
    ? Number((checkoutTotal - checkoutPayableNow).toFixed(2))
    : 0;

  const checkoutUpiId =
    checkout?.item.seller_upi_id?.trim() || sellerCustomUpiId.trim() || 'himanshu@okaxis';
  const checkoutReceiverName =
    checkout?.item.seller_name?.trim() || sellerCustomName.trim() || 'Seller';
  const checkoutQrSrc =
    checkout?.item.seller_qr_image?.trim() ||
    sellerCustomQrImage.trim() ||
    `https://api.qrserver.com/v1/create-qr-code/?size=168x168&data=${encodeURIComponent(
      `upi://pay?pa=${encodeURIComponent(checkoutUpiId)}&pn=${encodeURIComponent(
        checkoutReceiverName
      )}&am=${encodeURIComponent(String(checkoutPayableNow))}&cu=INR`
    )}`;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative min-h-screen overflow-x-hidden bg-slate-950 text-white"
    >
      <style>{`
        @keyframes app3DCapsuleFloat {
          0%, 100% { transform: translate3d(0px, 0px, 14px) rotateZ(-18deg); }
          50% { transform: translate3d(14px, -18px, 34px) rotateZ(-10deg); }
        }
        @keyframes app3DOrbitSpin {
          0% { transform: rotateX(62deg) rotateZ(0deg); }
          100% { transform: rotateX(62deg) rotateZ(360deg); }
        }
        @keyframes app3DPulseWave {
          0% { transform: scale(0.7); opacity: 0.7; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        @keyframes app3DGridDrift {
          0% { transform: perspective(1000px) rotateX(64deg) translateY(0px); }
          100% { transform: perspective(1000px) rotateX(64deg) translateY(44px); }
        }
        .app-3d-capsule {
          animation: app3DCapsuleFloat 6.8s ease-in-out infinite;
        }
        .app-3d-orbit {
          animation: app3DOrbitSpin 19s linear infinite;
        }
        .app-3d-pulse {
          animation: app3DPulseWave 3.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .app-3d-floor-grid {
          animation: app3DGridDrift 6s linear infinite;
        }
      `}</style>

      {/* Full-Page 3D Animated Background Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 15% 18%, rgba(20, 184, 166, 0.24), transparent 46%), radial-gradient(circle at 85% 22%, rgba(14, 165, 233, 0.22), transparent 46%), linear-gradient(155deg, #042f2e 0%, #0f172a 55%, #082f49 100%)',
        }}
      >
        <div
          className="app-3d-floor-grid absolute -inset-x-28 bottom-[-32%] h-[68%]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(45, 212, 191, 0.2) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.2) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            transformOrigin: 'center top',
          }}
        />

        <div
          className="fixed left-[3%] top-[24%] hidden h-56 w-56 items-center justify-center xl:flex"
          style={{
            transform: `translate3d(${tilt.ry * 1.1}px, ${tilt.rx * 1.1}px, 0px)`,
            transition: 'transform 160ms ease-out',
          }}
        >
          <span className="app-3d-pulse absolute h-32 w-32 rounded-full border-2 border-teal-300/35" />
          <div className="app-3d-orbit absolute h-44 w-44 rounded-full border border-teal-300/30" />
          <div
            className="app-3d-capsule relative flex h-14 w-32 items-center overflow-hidden rounded-full border border-white/30 shadow-lg backdrop-blur-sm"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.8) 0%, rgba(204,251,241,0.65) 48%, rgba(13,148,136,0.85) 52%, rgba(15,118,110,0.95) 100%)',
            }}
          >
            <div className="flex h-full w-1/2 items-center justify-center border-r border-slate-900/15" />
            <div className="flex h-full w-1/2 items-center justify-center">
              <span className="text-[8px] font-bold tracking-widest text-white">3D • RX</span>
            </div>
          </div>
        </div>

        <div
          className="fixed bottom-[16%] right-[3%] hidden h-56 w-56 items-center justify-center xl:flex"
          style={{
            transform: `translate3d(${-tilt.ry * 1.1}px, ${-tilt.rx * 1.1}px, 0px)`,
            transition: 'transform 160ms ease-out',
          }}
        >
          <span className="app-3d-pulse absolute h-32 w-32 rounded-full border-2 border-cyan-300/35" />
          <div
            className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/25 bg-white/10 shadow-xl backdrop-blur-md"
            style={{ transform: 'rotateY(-18deg) rotateX(14deg)' }}
          >
            <div className="relative h-9 w-9">
              <span className="absolute left-1/2 top-0 h-full w-2.5 -translate-x-1/2 rounded-full bg-teal-300" />
              <span className="absolute left-0 top-1/2 h-2.5 w-full -translate-y-1/2 rounded-full bg-teal-300" />
            </div>
          </div>
        </div>
      </div>

      {/* Transparent Glassmorphic Main Container */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/25 bg-slate-900/45 p-4 shadow-lg backdrop-blur-xl">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
              StockSwap B2B • {activePage === 'SELLER' ? 'Seller Page' : 'Buyer / Customer Page'}
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-white sm:text-2xl">
              {activePage === 'SELLER'
                ? `Seller Portal — ${sellerCustomName || companyName}`
                : `Buyer / Customer Portal — Seller Catalog`}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-white/25 bg-white/10 p-0.5 backdrop-blur-md">
              <button
                type="button"
                onClick={() => handleSwitchPage('BUYER')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activePage === 'BUYER'
                    ? 'bg-teal-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                Buyer Page
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPage('SELLER')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  activePage === 'SELLER'
                    ? 'bg-teal-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                Seller Page
              </button>
            </div>

            <span className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-slate-200 backdrop-blur-md">
              User ID: <strong className="font-semibold text-teal-300">{currentUserId}</strong>
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              Logout
            </button>
          </div>
        </header>

        {statusMessage && (
          <div className="mb-4 rounded-xl border border-teal-300/35 bg-teal-500/20 px-4 py-3 text-sm text-teal-100 backdrop-blur-md">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="mb-4 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-3 text-sm text-rose-100 backdrop-blur-md">
            {errorMessage}
          </div>
        )}

        {/* ==================== SELLER PAGE ==================== */}
        {activePage === 'SELLER' ? (
          <div className="space-y-6">
            <section className="rounded-2xl border border-white/25 bg-slate-900/45 p-5 shadow-lg backdrop-blur-xl">
              <div className="mb-3">
                <h2 className="text-lg font-bold text-white">
                  Seller Custom Payment Details (UPI ID, QR Upload & Bank)
                </h2>
                <p className="text-xs text-slate-300">
                  Set your custom UPI ID, upload your custom QR code, and save bank details shown to buyers during payment.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Seller / Receiver Name
                    </label>
                    <input
                      type="text"
                      value={sellerCustomName}
                      onChange={(e) => setSellerCustomName(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Custom UPI ID
                    </label>
                    <input
                      type="text"
                      value={sellerCustomUpiId}
                      onChange={(e) => setSellerCustomUpiId(e.target.value)}
                      placeholder="yourname@upi"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Bank Account No.
                    </label>
                    <input
                      type="text"
                      value={sellerCustomAccountNo}
                      onChange={(e) => setSellerCustomAccountNo(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      value={sellerCustomIfsc}
                      onChange={(e) => setSellerCustomIfsc(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-teal-300/25 bg-white/10 p-3.5 backdrop-blur-md lg:col-span-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Upload Custom QR Code Image
                    </label>
                    <input
                      ref={sellerQrInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleSellerQrUpload}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs text-slate-200 file:mr-2 file:rounded-lg file:border-0 file:bg-teal-400 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-950"
                    />
                  </div>

                  {sellerCustomQrImage && (
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <img
                        src={sellerCustomQrImage}
                        alt="Custom Seller QR"
                        className="h-20 w-20 rounded-lg border border-white/25 bg-white/80 object-contain p-1"
                      />
                      <button
                        type="button"
                        onClick={() => setSellerCustomQrImage('')}
                        className="rounded-lg border border-rose-300/40 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-100"
                      >
                        Remove QR
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={handlePublishMedicine}
                className="space-y-4 rounded-2xl border border-white/25 bg-slate-900/45 p-5 shadow-lg backdrop-blur-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">1. Medicine Listing</h2>
                    <p className="text-xs text-slate-300">
                      Name, photo + Add Photo below photo, mfg & expiry details, company, city & country.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={medAiLoading}
                    onClick={() => runAiAssist('MEDICINE')}
                    className="rounded-xl border border-teal-300/40 bg-teal-400/15 px-3 py-1.5 text-xs font-bold text-teal-200 hover:bg-teal-400/25 disabled:opacity-50"
                  >
                    {medAiLoading ? 'AI Detecting...' : 'AI Uses & Shelf Life'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Medicine Name
                    </label>
                    <input
                      type="text"
                      required
                      value={medName}
                      onChange={(e) => setMedName(e.target.value)}
                      onBlur={() => {
                        if (medName.trim() && (!medUses || !medShelfLife)) {
                          runAiAssist('MEDICINE', medName, medLastPhotoName);
                        }
                      }}
                      placeholder="e.g. Paracetamol 650mg Strip"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Batch Number
                    </label>
                    <input
                      type="text"
                      required
                      value={medBatchNo}
                      onChange={(e) => setMedBatchNo(e.target.value)}
                      placeholder="e.g. MED-2026-01"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Medicine Photo
                  </label>
                  <input
                    ref={medPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleMedPhotosSelect}
                    className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs text-slate-200 file:mr-2 file:rounded-lg file:border-0 file:bg-teal-400 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-950"
                  />
                  {medPhotos.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {medPhotos.map((src, idx) => (
                        <img
                          key={`med-p-${idx}`}
                          src={src}
                          alt={`Medicine ${idx + 1}`}
                          className="h-20 w-20 rounded-lg border border-white/25 bg-white/80 object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => medPhotoInputRef.current?.click()}
                      className="rounded-lg border border-teal-300/40 bg-teal-400/20 px-3 py-1.5 text-xs font-bold text-teal-100 hover:bg-teal-400/30"
                    >
                      + Add Photo
                    </button>
                    {medPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMedPhotos([]);
                          setMedLastPhotoName('');
                        }}
                        className="rounded-lg border border-rose-300/40 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-100"
                      >
                        Clear Photos
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Manufacturing Company
                    </label>
                    <input
                      type="text"
                      value={medMfgCompany}
                      onChange={(e) => setMedMfgCompany(e.target.value)}
                      placeholder="e.g. Cipla"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      City
                    </label>
                    <input
                      type="text"
                      list="all-india-hub-options"
                      value={medCity}
                      onChange={(e) => setMedSellerCity(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                    <datalist id="all-india-hub-options">
                      {ALL_INDIA_HUBS.map((hub) => (
                        <option key={hub} value={hub} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Country
                    </label>
                    <input
                      type="text"
                      value={medCountry}
                      onChange={(e) => setMedCountry(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Manufacturing Date
                    </label>
                    <input
                      type="date"
                      value={medMfgDate}
                      onChange={(e) => setMedMfgDate(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-slate-900/60 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Expiry Date
                    </label>
                    <input
                      type="date"
                      value={medExpiryDate}
                      onChange={(e) => setMedExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-slate-900/60 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Manufacturing Details
                    </label>
                    <input
                      type="text"
                      value={medMfgDetails}
                      onChange={(e) => setMedMfgDetails(e.target.value)}
                      placeholder="WHO-GMP plant / formula"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Expiry Details
                    </label>
                    <input
                      type="text"
                      value={medExpiryNotes}
                      onChange={(e) => setMedExpiryNotes(e.target.value)}
                      placeholder="Expiry & storage terms"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Stock Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={medStockQty}
                      onChange={(e) => setMedStockQty(e.target.value)}
                      placeholder="e.g. 200"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Rate (₹)
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      required
                      value={medUnitRate}
                      onChange={(e) => setMedUnitRate(e.target.value)}
                      placeholder="e.g. 34"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Other Details
                    </label>
                    <input
                      type="text"
                      value={medExtraDetails}
                      onChange={(e) => setMedExtraDetails(e.target.value)}
                      placeholder="Strip / MRP / GST"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-teal-300/25 bg-teal-400/10 p-3 backdrop-blur-md sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-teal-200">
                      Uses (AI / Custom)
                    </label>
                    <textarea
                      rows={2}
                      value={medUses}
                      onChange={(e) => setMedUses(e.target.value)}
                      placeholder="AI suggests uses from name or photo..."
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-teal-200">
                      Shelf Life (AI / Custom)
                    </label>
                    <textarea
                      rows={2}
                      value={medShelfLife}
                      onChange={(e) => setMedShelfLife(e.target.value)}
                      placeholder="AI suggests shelf life..."
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-teal-300"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-teal-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
                >
                  {loading ? 'Publishing...' : 'Publish Medicine to Buyer Page'}
                </button>
              </form>

              <form
                onSubmit={handlePublishInstrument}
                className="space-y-4 rounded-2xl border border-white/25 bg-slate-900/45 p-5 shadow-lg backdrop-blur-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      2. Hospital Instrument Listing
                    </h2>
                    <p className="text-xs text-slate-300">
                      Name, photo + Add Photo below photo, mfg & expiry details, company, city & country.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={instAiLoading}
                    onClick={() => runAiAssist('INSTRUMENT')}
                    className="rounded-xl border border-teal-300/40 bg-teal-400/15 px-3 py-1.5 text-xs font-bold text-teal-200 hover:bg-teal-400/25 disabled:opacity-50"
                  >
                    {instAiLoading ? 'AI Detecting...' : 'AI Uses & Shelf Life'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Instrument Name
                    </label>
                    <input
                      type="text"
                      required
                      value={instName}
                      onChange={(e) => setInstName(e.target.value)}
                      onBlur={() => {
                        if (instName.trim() && (!instUses || !instShelfLife)) {
                          runAiAssist('INSTRUMENT', instName, instLastPhotoName);
                        }
                      }}
                      placeholder="e.g. ECG / Pulse Oximeter"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Batch / Model No.
                    </label>
                    <input
                      type="text"
                      required
                      value={instSerialOrBatch}
                      onChange={(e) => setInstSerialOrBatch(e.target.value)}
                      placeholder="e.g. INST-902"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Category
                    </label>
                    <select
                      value={instCategory}
                      onChange={(e) => setInstCategory(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-slate-900/75 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    >
                      {MEDICAL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Hospital Instrument Photo
                  </label>
                  <input
                    ref={instPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleInstPhotosSelect}
                    className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs text-slate-200 file:mr-2 file:rounded-lg file:border-0 file:bg-teal-400 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-950"
                  />
                  {instPhotos.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {instPhotos.map((src, idx) => (
                        <img
                          key={`inst-p-${idx}`}
                          src={src}
                          alt={`Instrument ${idx + 1}`}
                          className="h-20 w-20 rounded-lg border border-white/25 bg-white/80 object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => instPhotoInputRef.current?.click()}
                      className="rounded-lg border border-teal-300/40 bg-teal-400/20 px-3 py-1.5 text-xs font-bold text-teal-100 hover:bg-teal-400/30"
                    >
                      + Add Photo
                    </button>
                    {instPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setInstPhotos([]);
                          setInstLastPhotoName('');
                        }}
                        className="rounded-lg border border-rose-300/40 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-100"
                      >
                        Clear Photos
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Manufacturing Company
                    </label>
                    <input
                      type="text"
                      value={instMfgCompany}
                      onChange={(e) => setInstMfgCompany(e.target.value)}
                      placeholder="e.g. GE / MedTech"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      City
                    </label>
                    <input
                      type="text"
                      list="all-india-hub-options"
                      value={instCity}
                      onChange={(e) => setInstSellerCity(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Country
                    </label>
                    <input
                      type="text"
                      value={instCountry}
                      onChange={(e) => setInstCountry(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Manufacturing Date
                    </label>
                    <input
                      type="date"
                      value={instMfgDate}
                      onChange={(e) => setInstMfgDate(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-slate-900/60 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Expiry / Warranty Date
                    </label>
                    <input
                      type="date"
                      value={instExpiryDate}
                      onChange={(e) => setInstExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-white/25 bg-slate-900/60 px-3 py-2 text-sm text-white outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Manufacturing Details
                    </label>
                    <input
                      type="text"
                      value={instMfgDetails}
                      onChange={(e) => setInstMfgDetails(e.target.value)}
                      placeholder="ISO / specs / mfg notes"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Expiry / Calibration Details
                    </label>
                    <input
                      type="text"
                      value={instExpiryNotes}
                      onChange={(e) => setInstExpiryNotes(e.target.value)}
                      placeholder="Sterility / warranty details"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Stock Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={instStockQty}
                      onChange={(e) => setInstStockQty(e.target.value)}
                      placeholder="e.g. 12"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Rate (₹)
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      required
                      value={instUnitRate}
                      onChange={(e) => setInstUnitRate(e.target.value)}
                      placeholder="e.g. 1450"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Other Details
                    </label>
                    <input
                      type="text"
                      value={instExtraDetails}
                      onChange={(e) => setInstExtraDetails(e.target.value)}
                      placeholder="Accessories / warranty"
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none backdrop-blur-md focus:border-teal-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-teal-300/25 bg-teal-400/10 p-3 backdrop-blur-md sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-teal-200">
                      Uses (AI / Custom)
                    </label>
                    <textarea
                      rows={2}
                      value={instUses}
                      onChange={(e) => setInstUses(e.target.value)}
                      placeholder="AI suggests uses from name or photo..."
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-teal-300"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-teal-200">
                      Shelf Life (AI / Custom)
                    </label>
                    <textarea
                      rows={2}
                      value={instShelfLife}
                      onChange={(e) => setInstShelfLife(e.target.value)}
                      placeholder="AI suggests shelf life..."
                      className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-teal-300"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-teal-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
                >
                  {loading ? 'Publishing...' : 'Publish Instrument to Buyer Page'}
                </button>
              </form>
            </div>

            <section className="rounded-2xl border border-white/25 bg-slate-900/45 p-5 shadow-lg backdrop-blur-xl">
              <h2 className="mb-3 text-lg font-bold text-white">
                Published Products Live on Buyer Page ({catalogItems.length})
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {catalogItems.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-md bg-teal-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          {item.item_type}
                        </span>
                        <p className="mt-1 text-sm font-bold text-white">{item.name}</p>
                        <p className="text-xs text-slate-300">
                          Batch/Code: {item.code_or_batch} • Qty: {item.qty} • Rate: ₹{item.rate}
                        </p>
                        <p className="text-xs text-slate-300">
                          Company: <strong className="text-white">{item.mfg_company}</strong> •{' '}
                          {item.city}, {item.country}
                        </p>
                        <p className="text-xs text-slate-300">
                          Mfg: {item.mfg_date} • Expiry: {item.expiry_date}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCatalogItem(item.id)}
                        disabled={loading}
                        className="rounded-lg border border-rose-300/40 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-rose-100"
                      >
                        Delete
                      </button>
                    </div>
                    {item.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {item.photos.map((p, idx) => (
                          <img
                            key={`${item.id}-${idx}`}
                            src={p}
                            alt={item.name}
                            className="h-16 w-16 rounded-lg border border-white/25 bg-white/80 object-cover"
                          />
                        ))}
                      </div>
                    )}
                    {item.details && (
                      <p className="text-xs text-slate-200">
                        <strong>Details:</strong> {item.details}
                      </p>
                    )}
                    {item.uses && (
                      <p className="text-xs text-slate-200">
                        <strong>Uses:</strong> {item.uses}
                      </p>
                    )}
                    {item.shelf_life && (
                      <p className="text-xs text-slate-200">
                        <strong>Shelf Life:</strong> {item.shelf_life}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          /* ==================== BUYER PAGE ==================== */
          <div className="space-y-6">
            {checkout && (
              <section className="rounded-2xl border-2 border-teal-300/60 bg-slate-900/65 p-5 shadow-xl backdrop-blur-xl">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                      Buyer Payment Checkout — {checkout.item.item_type}
                    </p>
                    <h2 className="text-lg font-bold text-white">{checkout.item.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckout(null)}
                    className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-200"
                  >
                    Close
                  </button>
                </div>

                <form onSubmit={handleConfirmBuyerPayment} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-200">
                        Quantity (Max {checkout.item.qty})
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={checkout.item.qty}
                        required
                        value={checkout.buyQty}
                        onChange={(e) =>
                          setCheckout((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  buyQty: Math.max(
                                    1,
                                    Math.min(prev.item.qty, Number(e.target.value) || 1)
                                  ),
                                }
                              : null
                          )
                        }
                        className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none focus:border-teal-300"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-200">
                        Payment Option
                      </label>
                      <select
                        value={checkout.paymentMode}
                        onChange={(e) =>
                          setCheckout((prev) =>
                            prev
                              ? { ...prev, paymentMode: e.target.value as PaymentOptionMode }
                              : null
                          )
                        }
                        className="w-full rounded-xl border border-white/25 bg-slate-900/75 px-3 py-2 text-sm text-white outline-none focus:border-teal-300"
                      >
                        <option value="FULL_100">Full Payment (100%)</option>
                        <option value="ADVANCE_40_DELIVERY_60">
                          40% Advance + Remaining at Delivery (60%)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-200">
                        Payment Method
                      </label>
                      <select
                        value={checkout.paymentMethod}
                        onChange={(e) =>
                          setCheckout((prev) =>
                            prev ? { ...prev, paymentMethod: e.target.value } : null
                          )
                        }
                        className="w-full rounded-xl border border-white/25 bg-slate-900/75 px-3 py-2 text-sm text-white outline-none focus:border-teal-300"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-200">
                        UTR / Ref (Optional)
                      </label>
                      <input
                        type="text"
                        value={checkout.referenceId}
                        onChange={(e) =>
                          setCheckout((prev) =>
                            prev ? { ...prev, referenceId: e.target.value } : null
                          )
                        }
                        placeholder="e.g. UTR882716"
                        className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder-slate-400 outline-none focus:border-teal-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-md md:grid-cols-12">
                    <div className="space-y-2 md:col-span-8">
                      <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                        Payment Breakdown & Seller Payment Details
                      </p>
                      <p className="text-sm text-white">
                        Total Order Value: <strong>₹{checkoutTotal}</strong> • Pay Now:{' '}
                        <strong className="text-teal-300">₹{checkoutPayableNow}</strong>
                        {checkout.paymentMode === 'ADVANCE_40_DELIVERY_60' && (
                          <span>
                            {' '}
                            • Remaining at Delivery: <strong>₹{checkoutRemainingAtDelivery}</strong>
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-200">
                        <strong>Seller / Receiver:</strong> {checkoutReceiverName} •{' '}
                        <strong>UPI ID:</strong> {checkoutUpiId}
                      </p>
                      {(checkout.item.seller_account_no || sellerCustomAccountNo) && (
                        <p className="text-xs text-slate-300">
                          <strong>Account:</strong>{' '}
                          {checkout.item.seller_account_no || sellerCustomAccountNo} •{' '}
                          <strong>IFSC:</strong> {checkout.item.seller_ifsc || sellerCustomIfsc}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-center justify-center rounded-xl border border-white/25 bg-white/90 p-3 text-center text-slate-900 md:col-span-4">
                      <img
                        src={checkoutQrSrc}
                        alt="Seller Payment QR"
                        className="h-36 w-36 rounded-lg border border-slate-200 object-contain p-1"
                      />
                      <p className="mt-1 text-[11px] font-semibold text-teal-800">
                        Pay ₹{checkoutPayableNow} via QR / UPI
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={loading}
                      className="rounded-xl bg-teal-400 px-6 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
                    >
                      {loading
                        ? 'Processing...'
                        : checkout.paymentMode === 'ADVANCE_40_DELIVERY_60'
                        ? `Pay 40% Advance (₹${checkoutPayableNow})`
                        : `Pay Full Amount (₹${checkoutPayableNow})`}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <section className="rounded-2xl border border-white/25 bg-slate-900/45 p-5 shadow-lg backdrop-blur-xl">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Seller Uploaded Products & Full Details
                  </h2>
                  <p className="text-xs text-slate-300">
                    Showing only products uploaded by sellers — select any product to pay (Full or 40% Advance + 60% at Delivery).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadCatalogData}
                  className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20"
                >
                  Refresh
                </button>
              </div>

              {catalogItems.length === 0 ? (
                <div className="rounded-xl border border-white/20 bg-white/10 p-6 text-center text-sm text-slate-300 backdrop-blur-md">
                  Abhi kisi seller ne koi product upload nahi kiya hai. Seller Page par jaakar Medicine ya Hospital Instrument publish karein.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {catalogItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between space-y-3 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-block rounded-md bg-teal-400 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-950">
                              {item.item_type}
                            </span>
                            <h3 className="mt-1 text-base font-bold text-white">{item.name}</h3>
                          </div>
                          <div className="text-right">
                            <p className="text-base font-extrabold text-teal-300">₹{item.rate}</p>
                            <p className="text-[11px] text-slate-300">Stock: {item.qty}</p>
                          </div>
                        </div>

                        {item.photos.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {item.photos.map((photoUrl, idx) => (
                              <img
                                key={`${item.id}-photo-${idx}`}
                                src={photoUrl}
                                alt={`${item.name} ${idx + 1}`}
                                className="h-24 w-24 rounded-xl border border-white/25 bg-white/80 object-cover"
                              />
                            ))}
                          </div>
                        )}

                        <div className="space-y-1 text-xs text-slate-200">
                          <p>
                            <strong>Batch / Code:</strong> {item.code_or_batch}
                          </p>
                          <p>
                            <strong>Manufacturing Company:</strong> {item.mfg_company}
                          </p>
                          <p>
                            <strong>Location:</strong> {item.city}, {item.country}
                          </p>
                          <p>
                            <strong>Manufacturing Date:</strong> {item.mfg_date} •{' '}
                            <strong>Expiry:</strong> {item.expiry_date}
                          </p>
                          {item.details && (
                            <p>
                              <strong>Details:</strong> {item.details}
                            </p>
                          )}
                          {item.uses && (
                            <p>
                              <strong>Uses:</strong> {item.uses}
                            </p>
                          )}
                          {item.shelf_life && (
                            <p>
                              <strong>Shelf Life:</strong> {item.shelf_life}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => openBuyerProductCheckout(item)}
                          className="w-full rounded-xl bg-teal-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-teal-300"
                        >
                          Buy & Choose Payment (Full / 40% Advance + 60% at Delivery)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/25 bg-slate-900/45 p-5 shadow-lg backdrop-blur-xl">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Track Your Orders & Payment Status ({customerOrders.length})
                  </h2>
                  <p className="text-xs text-slate-300">
                    Track delivery status, paid advance/full amount, and remaining 60% balance at delivery.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadCatalogData}
                  className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20"
                >
                  Refresh Orders
                </button>
              </div>

              {customerOrders.length === 0 ? (
                <p className="rounded-xl border border-white/20 bg-white/10 p-4 text-xs text-slate-300 backdrop-blur-md">
                  No orders placed yet. Select any seller product above to pay and track your order here.
                </p>
              ) : (
                <div className="space-y-3">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.order_id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-md"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-teal-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                            {ord.order_id}
                          </span>
                          <span className="text-sm font-bold text-white">{ord.item_name}</span>
                          <span className="rounded-md border border-teal-300/35 bg-teal-500/20 px-2 py-0.5 text-[11px] font-semibold text-teal-200">
                            {ord.delivery_status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-200">
                          Qty: <strong>{ord.qty}</strong> • Total: <strong>₹{ord.total_amount}</strong>{' '}
                          • Paid Now: <strong className="text-teal-300">₹{ord.paid_amount}</strong> •
                          Remaining at Delivery: <strong>₹{ord.remaining_amount}</strong>
                        </p>
                        <p className="text-xs text-slate-300">
                          Plan:{' '}
                          {ord.payment_plan === 'ADVANCE_40_DELIVERY_60'
                            ? '40% Advance + 60% at Delivery'
                            : 'Full Payment (100%)'}{' '}
                          • Method: {ord.payment_method} • Payment Status:{' '}
                          <strong>{ord.payment_status}</strong> • Ref: {ord.reference_id} • Hub:{' '}
                          {ord.city}
                        </p>
                      </div>

                      {ord.remaining_amount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSettleRemaining60(ord.order_id)}
                          disabled={loading}
                          className="rounded-xl bg-teal-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
                        >
                          Pay Remaining ₹{ord.remaining_amount} at Delivery
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
// UI polish helper for readable alert messages
export function formatUiError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim()) return err.trim();
  return "Something went wrong. Please try again.";
}
