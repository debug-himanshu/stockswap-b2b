import React, { useEffect,  useState } from 'react';
import { API_BASE } from './api';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (userId: string) => void;
}

const DEFAULT_FALLBACK_KEY = 'AQ.Ab8RN6L_haaxIhmfegWuEND5eUed1GGPZazL9cBXTSCbV9eZbA';

export function LoginModal({ isOpen, onClose, onSuccess }: LoginModalProps) {
  const [userId, setUserId] = useState('sharma.pharma');
  const [apiKey, setApiKey] = useState(DEFAULT_FALLBACK_KEY);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUserId = userId.trim();
    const cleanKey = apiKey.trim() || DEFAULT_FALLBACK_KEY;

    if (!cleanUserId) {
      setError('Please enter a valid User ID.');
      return;
    }

    setLoading(true);
    try {
      try {
        localStorage.setItem('x-stockswap-user-id', cleanUserId);
        localStorage.setItem('x-stockswap-api-key', cleanKey);
      } catch {
        // Ignore storage restrictions
      }

      const healthRes = await fetch(`${API_BASE}/health`).catch(() => null);
      if (healthRes && !healthRes.ok) {
        throw new Error(`Backend check failed (${healthRes.status})`);
      }

      onSuccess(cleanUserId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/25 bg-slate-900/90 p-6 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Connect Session</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/20 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-xs text-rose-100">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-200">User ID</label>
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none focus:border-teal-300"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-200">Session Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white outline-none focus:border-teal-300"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-teal-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-300 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
// UI polish ready: Escape handling helper
export function useEscapeClose(isOpen: boolean, onClose?: () => void) {
  useEffect(() => {
    if (!isOpen || !onClose) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);
}
