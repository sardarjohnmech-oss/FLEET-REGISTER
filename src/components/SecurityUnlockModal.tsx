import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';

interface SecurityUnlockModalProps {
  open: boolean;
  onClose: () => void;
  onVerify: (password: string) => boolean;
}

export const SecurityUnlockModal: React.FC<SecurityUnlockModalProps> = ({
  open,
  onClose,
  onVerify,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPassword('');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onVerify(password)) {
      setPassword('');
      setError('');
      onClose();
    } else {
      setError('Incorrect security password. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-unlock-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-sm overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-950" aria-hidden="true" />
            <h2 id="security-unlock-title" className="text-sm font-bold">
              Security Key Access
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security password dialog"
            className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Enter the security password to unlock Import, Edit, and Delete controls across Fleet Register.
          </p>

          <div>
            <label
              htmlFor="fleet-security-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Password
            </label>
            <input
              id="fleet-security-password"
              type="password"
              autoFocus
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter security password"
              className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            />
            {error && (
              <p className="mt-1.5 text-xs font-medium text-[#DC2626]" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors cursor-pointer"
            >
              Unlock Controls
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
