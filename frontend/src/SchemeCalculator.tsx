import React, { useEffect, useState } from 'react';
import { BatchItem } from './types';

const API_BASE = 'http://127.0.0.1:8000/api/v1';

interface SchemeQuoteResponse {
  sku_name: string;
  paid_qty: number;
  bonus_qty: number;
  total_dispatched_qty: number;
  effective_discount_pct: number;
  effective_unit_rate: number;
  taxable_amount: number;
  gst_amount: number;
  total_invoice_amount: number;
  mrp_ceiling_status: string;
  retailer_margin_pct: number;
}

const SCHEME_PRESETS = [
  { label: '10+1 Standard', paid: 100, bonus: 10 },
  { label: '20+2 Bulk', paid: 200, bonus: 20 },
  { label: '50+5 Clearance', paid: 500, bonus: 50 },
];

export default function SchemeCalculator({ batches }: { batches: BatchItem[] }) {
  const [selectedSku, setSelectedSku] = useState<string>(
    batches[0]?.sku_name || 'Augmentin 625 Duo (10s)'
  );
  const [paidQty, setPaidQty] = useState<number>(100);
  const [bonusQty, setBonusQty] = useState<number>(10);
  const [ptrRate, setPtrRate] = useState<number>(batches[0]?.unit_rate || 180);
  const [mrpRate, setMrpRate] = useState<number>(225);
  const [gstPct, setGstPct] = useState<number>(12);
  const [quote, setQuote] = useState<SchemeQuoteResponse | null>(null);
  const [err, setErr] = useState<string>('');
  const [activePreset, setActivePreset] = useState<string>('10+1 Standard');

  useEffect(() => {
    function onSelectSku(ev: Event) {
      const custom = ev as CustomEvent<{ skuName: string; unitRate: number }>;
      if (custom.detail?.skuName) {
        setSelectedSku(custom.detail.skuName);
        if (custom.detail.unitRate) {
          setPtrRate(custom.detail.unitRate);
          setMrpRate(Math.round(custom.detail.unitRate * 1.25));
        }
      }
    }
    window.addEventListener('stockswap:select-sku', onSelectSku);
    return () => window.removeEventListener('stockswap:select-sku', onSelectSku);
  }, []);

  function handleBatchPick(sku: string) {
    setSelectedSku(sku);
    const found = batches.find((b) => b.sku_name === sku);
    if (found) {
      setPtrRate(found.unit_rate);
      setMrpRate(Math.round(found.unit_rate * 1.25));
    }
  }

  function applyPreset(label: string, paid: number, bonus: number) {
    setActivePreset(label);
    setPaidQty(paid);
    setBonusQty(bonus);
    setErr('');
  }

  async function handleCalculate(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const res = await fetch(`${API_BASE}/schemes/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku_name: selectedSku,
        paid_qty: Number(paidQty),
        bonus_qty: Number(bonusQty),
        ptr_rate: Number(ptrRate),
        mrp_rate: Number(mrpRate),
        gst_pct: Number(gstPct),
      }),
    });
    if (res.ok) {
      setQuote(await res.json());
    } else {
      setErr('Calculation failed. Check PTR/MRP values.');
    }
  }

  const inputStyle: React.CSSProperties = {
    display: 'block',
    width: '100%',
    padding: '8px 10px',
    marginTop: 6,
    borderRadius: 8,
    background: '#0f172a',
    color: '#f8fafc',
    border: '1px solid #334155',
    fontSize: 13,
    boxSizing: 'border-box',
  };

  const isViolation = quote?.mrp_ceiling_status.startsWith('VIOLATION');

  return (
    <section
      id="scheme-section"
      style={{
        background: '#111827',
        border: '1px solid #1e293b',
        borderRadius: 16,
        padding: 22,
        marginBottom: 24,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 19 }}>
            Pharma Bonus Scheme (10+1) & PTR/MRP Margin Guard
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#94a3b8' }}>
            Barter ya clearance deals mein free bonus strips calculate karo aur MRP ceiling verify karo.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {SCHEME_PRESETS.map((p) => {
            const selected = activePreset === p.label;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p.label, p.paid, p.bonus)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: `1px solid ${selected ? '#38bdf8' : '#334155'}`,
                  background: selected ? 'rgba(56, 189, 248, 0.16)' : '#0f172a',
                  color: selected ? '#38bdf8' : '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {p.label} ({p.paid}+{p.bonus})
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={handleCalculate}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <label style={{ fontSize: 12, color: '#cbd5e1' }}>
          Batch SKU
          <select
            value={selectedSku}
            onChange={(e) => handleBatchPick(e.target.value)}
            style={inputStyle}
          >
            {batches.map((b) => (
              <option key={b.id} value={b.sku_name}>
                {b.sku_name}
              </option>
            ))}
            {batches.length === 0 && (
              <option value="Augmentin 625 Duo (10s)">Augmentin 625 Duo (10s)</option>
            )}
          </select>
        </label>
        <label style={{ fontSize: 12, color: '#cbd5e1' }}>
          Paid Strips
          <input
            type="number"
            min={1}
            value={paidQty}
            onChange={(e) => {
              setActivePreset('');
              setPaidQty(Number(e.target.value));
            }}
            style={inputStyle}
          />
        </label>
        <label style={{ fontSize: 12, color: '#cbd5e1' }}>
          Free Bonus Strips
          <input
            type="number"
            min={0}
            value={bonusQty}
            onChange={(e) => {
              setActivePreset('');
              setBonusQty(Number(e.target.value));
            }}
            style={inputStyle}
          />
        </label>
        <label style={{ fontSize: 12, color: '#cbd5e1' }}>
          PTR Rate (₹)
          <input
            type="number"
            min={1}
            step="0.5"
            value={ptrRate}
            onChange={(e) => setPtrRate(Number(e.target.value))}
            style={inputStyle}
          />
        </label>
        <label style={{ fontSize: 12, color: '#cbd5e1' }}>
          MRP Ceiling (₹)
          <input
            type="number"
            min={1}
            step="0.5"
            value={mrpRate}
            onChange={(e) => setMrpRate(Number(e.target.value))}
            style={inputStyle}
          />
        </label>
        <label style={{ fontSize: 12, color: '#cbd5e1' }}>
          GST %
          <select
            value={gstPct}
            onChange={(e) => setGstPct(Number(e.target.value))}
            style={inputStyle}
          >
            <option value={5}>5% GST</option>
            <option value={12}>12% GST</option>
            <option value={18}>18% GST</option>
          </select>
        </label>
        <button
          type="submit"
          style={{
            padding: '9px 14px',
            borderRadius: 8,
            border: 'none',
            background: '#38bdf8',
            color: '#082f49',
            fontWeight: 700,
            fontSize: 13,
            cursor: 'pointer',
            height: 36,
          }}
        >
          Check Scheme
        </button>
      </form>

      {err && <div style={{ color: '#f87171', fontSize: 13, marginTop: 10 }}>{err}</div>}

      {quote && (
        <div
          style={{
            marginTop: 16,
            padding: 14,
            borderRadius: 12,
            background: '#0f172a',
            border: `1px solid ${isViolation ? '#f87171' : '#10b981'}`,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: 10,
            fontSize: 13,
          }}
        >
          <div>
            <div style={{ color: '#94a3b8', fontSize: 11 }}>Effective Unit Rate</div>
            <strong>
              ₹{quote.effective_unit_rate} ({quote.effective_discount_pct}% off)
            </strong>
          </div>
          <div>
            <div style={{ color: '#94a3b8', fontSize: 11 }}>Total Dispatched</div>
            <strong>
              {quote.total_dispatched_qty} strips ({quote.paid_qty}+{quote.bonus_qty})
            </strong>
          </div>
          <div>
            <div style={{ color: '#94a3b8', fontSize: 11 }}>Invoice Total (incl. GST)</div>
            <strong>₹{quote.total_invoice_amount.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <div style={{ color: '#94a3b8', fontSize: 11 }}>DPCO / MRP Guard</div>
            <strong style={{ color: isViolation ? '#f87171' : '#34d399' }}>
              {quote.mrp_ceiling_status} ({quote.retailer_margin_pct}% margin)
            </strong>
          </div>
        </div>
      )}
    </section>
  );
}