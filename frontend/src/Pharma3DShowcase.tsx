import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BatchItem } from './types';
import { apiFetch } from './api';

const envApiBase = (import.meta as unknown as { env?: Record<string, string | undefined> })
  .env?.VITE_API_BASE_URL;

const API_BASE =
  envApiBase?.replace(/\/+$/, '') || 'http://127.0.0.1:8000/api/v1';

interface PeerStreamItem {
  id: string;
  counterparty_name: string;
  city: string;
  distance_km: number;
  fast_sku_name: string;
  fast_sku_rate: number;
}

interface Pharma3DShowcaseProps {
  batches: BatchItem[];
  onSelectBatchSku?: (skuName: string, unitRate: number) => void;
}

export default function Pharma3DShowcase({
  batches,
  onSelectBatchSku,
}: Pharma3DShowcaseProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevMapRef = useRef<Record<string, number>>({});

  const [liveBatches, setLiveBatches] = useState<BatchItem[]>(batches);
  const [livePeers, setLivePeers] = useState<PeerStreamItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [streamPaused, setStreamPaused] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [liveFeed, setLiveFeed] = useState<string[]>([
    'Live B2B batch & peer telemetry stream active',
  ]);

  useEffect(() => {
    if (batches.length > 0 && liveBatches.length === 0) {
      setLiveBatches(batches);
    }
  }, [batches, liveBatches.length]);

  useEffect(() => {
    if (streamPaused) return;
    let cancelled = false;
    const controller = new AbortController();

    async function pollBatches() {
      try {
        const [batchRes, peerRes] = await Promise.all([
          fetch(`${API_BASE}/batches/at-risk`, { signal: controller.signal }),
          fetch(`${API_BASE}/peers`, { signal: controller.signal }),
        ]);

        if (batchRes.ok) {
          const data = await batchRes.json();
          if (!cancelled && Array.isArray(data)) {
            const nextMap: Record<string, number> = {};
            const alerts: string[] = [];

            for (const b of data as BatchItem[]) {
              nextMap[b.id] = b.available_qty;
              const prevQty = prevMapRef.current[b.id];
              if (prevQty !== undefined && prevQty !== b.available_qty) {
                const delta = b.available_qty - prevQty;
                alerts.push(
                  `${b.sku_name} (${b.batch_number}): ${delta > 0 ? `+${delta}` : delta} units → ${b.available_qty} left`
                );
              }
              if (b.days_to_expiry <= 30) {
                alerts.push(
                  `FEFO Alert: ${b.sku_name} (${b.batch_number}) expires in ${b.days_to_expiry}d`
                );
              }
            }

            prevMapRef.current = nextMap;
            setLiveBatches(data);
            setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));

            if (alerts.length > 0) {
              setLiveFeed((prev) => [...alerts, ...prev].slice(0, 4));
            }
          }
        }

        if (peerRes.ok) {
          const peerData = await peerRes.json();
          if (!cancelled && Array.isArray(peerData)) {
            setLivePeers((peerData as PeerStreamItem[]).slice(0, 3));
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }

    pollBatches();
    const timer = setInterval(pollBatches, 5000);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
    };
  }, [streamPaused]);

  const activeItems = liveBatches.length > 0 ? liveBatches : batches;
  const currentBatch = useMemo(() => {
    if (activeItems.length === 0) return null;
    const safeIdx = selectedIndex % activeItems.length;
    return activeItems[safeIdx];
  }, [activeItems, selectedIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let angle = 0;

    function render() {
      if (!ctx || !canvas) return;
      angle += 0.014;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.clearRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(w, h) * 0.44);
      glow.addColorStop(0, 'rgba(45, 212, 191, 0.24)');
      glow.addColorStop(0.6, 'rgba(56, 189, 248, 0.10)');
      glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Orbiting 3D capsule / blister nodes around central hub
      const nodeCount = Math.max(4, Math.min(8, activeItems.length || 6));
      const orbitR = Math.min(w, h) * 0.28;

      for (let i = 0; i < nodeCount; i++) {
        const theta = angle + (i / nodeCount) * Math.PI * 2;
        const x3 = Math.cos(theta) * orbitR;
        const z3 = Math.sin(theta) * orbitR * 0.65;
        const y3 = Math.sin(theta * 2) * 16;

        const perspective = 320 / Math.max(120, 320 + z3);
        const px = cx + x3 * perspective;
        const py = cy + y3 * perspective;
        const radius = Math.max(5, 9 * perspective);
        const isFocused = i === selectedIndex % nodeCount;

        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fillStyle = isFocused ? '#34d399' : i % 2 === 0 ? '#38bdf8' : '#2dd4bf';
        ctx.fill();
      }

      // Central 3D rotating medical cross / core
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle * 0.5);
      const scaleX = Math.max(0.35, Math.abs(Math.cos(angle * 0.5)));
      ctx.scale(scaleX, 1);

      ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
      ctx.beginPath();
      ctx.roundRect(-6, -24, 12, 48, 4);
      ctx.roundRect(-24, -6, 48, 12, 4);
      ctx.fill();
      ctx.restore();

      rafId = requestAnimationFrame(render);
    }

    render();
    return () => cancelAnimationFrame(rafId);
  }, [activeItems.length, selectedIndex]);

  function handleUseSku() {
    if (!currentBatch) return;
    if (onSelectBatchSku) {
      onSelectBatchSku(currentBatch.sku_name, currentBatch.unit_rate);
      return;
    }
    const el = document.getElementById('scheme-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.dispatchEvent(
      new CustomEvent('stockswap:select-sku', {
        detail: { skuName: currentBatch.sku_name, unitRate: currentBatch.unit_rate },
      })
    );
  }

  return (
    <section
      style={{
        background: 'rgba(17, 24, 39, 0.44)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(148, 163, 184, 0.22)',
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
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 19 }}>
            3D Batch Telemetry & Live Counterparty Stream
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#cbd5e1' }}>
            {lastSyncedAt ? `Last synced: ${lastSyncedAt}` : 'Connecting to batch telemetry...'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setStreamPaused((prev) => !prev)}
            style={{
              padding: '7px 12px',
              borderRadius: 8,
              border: '1px solid rgba(148, 163, 184, 0.35)',
              background: 'rgba(15, 23, 42, 0.58)',
              color: '#f8fafc',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {streamPaused ? 'Resume Stream' : 'Pause Stream'}
          </button>
          {activeItems.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIndex((prev) => (prev + 1) % activeItems.length)}
              style={{
                padding: '7px 12px',
                borderRadius: 8,
                border: '1px solid rgba(56, 189, 248, 0.55)',
                background: 'rgba(56, 189, 248, 0.16)',
                color: '#7dd3fc',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Next Batch Node
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: 16,
          alignItems: 'center',
        }}
      >
        <div
          style={{
            background: 'rgba(15, 23, 42, 0.48)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            borderRadius: 14,
            padding: 12,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <canvas
            ref={canvasRef}
            width={340}
            height={210}
            style={{ maxWidth: '100%', height: 'auto' }}
          />
        </div>

        <div
          style={{
            background: 'rgba(15, 23, 42, 0.48)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            borderRadius: 14,
            padding: 16,
          }}
        >
          {currentBatch ? (
            <>
              <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700 }}>
                FOCUSED BATCH • {currentBatch.days_to_expiry} DAYS LEFT
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                {currentBatch.sku_name}
              </div>
              <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 6 }}>
                Batch: <strong>{currentBatch.batch_number}</strong> • Qty:{' '}
                <strong>{currentBatch.available_qty}</strong> @ ₹{currentBatch.unit_rate}
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  onClick={handleUseSku}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: 'none',
                    background: '#10b981',
                    color: '#052e16',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  Send SKU to Scheme Calculator
                </button>
              </div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: '#cbd5e1' }}>
              No batches available yet. Add a batch above to inspect 3D telemetry.
            </div>
          )}

          <div style={{ marginTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.16)', paddingTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
              Live Feed
            </div>
            {liveFeed.map((msg, idx) => (
              <div key={`${idx}-${msg}`} style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>
                • {msg}
              </div>
            ))}
          </div>

          {livePeers.length > 0 && (
            <div style={{ marginTop: 10, fontSize: 12, color: '#7dd3fc' }}>
              Active Peers: {livePeers.map((p) => `${p.counterparty_name} (${p.city})`).join(' • ')}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}