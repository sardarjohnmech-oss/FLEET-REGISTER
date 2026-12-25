import React from 'react';
import { AlertCircle, Cloud, ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const AuthGateScreen: React.FC = () => {
  const { signingIn, authError, signInWithGoogle } = useAuth();

  return (
    <div className="min-h-screen bg-[#EBF0F4] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-[0_8px_28px_rgba(15,23,42,0.08)] overflow-hidden">
        {/* Industrial Fleet Header Band */}
        <div className="bg-[#FFC000] border-b-2 border-[#C79200] px-6 py-5 text-slate-950">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-950 text-[#FFC000] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight leading-tight">
                FLEET REGISTER
              </h1>
              <p className="text-xs font-medium text-slate-900/80">
                Compliance, PM Service &amp; Daily Breakdown System
              </p>
            </div>
          </div>
        </div>

        {/* Sign-in Body */}
        <div className="p-6 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              Sign in with your Gmail account
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Your fleet register connects directly to your private live cloud
              database so updates stay saved and synced across your devices.
            </p>
          </div>

          <div className="space-y-2.5 bg-[#F4F7FA] border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700">
            <div className="flex items-center gap-2.5">
              <Cloud className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
              <span>Real-time cloud saving on every edit, import, and delete</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" aria-hidden="true" />
              <span>Private workspace protected by your verified Gmail login</span>
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] border border-red-200 text-xs text-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="w-full h-11 px-4 flex items-center justify-center gap-3 bg-white hover:bg-slate-50 active:bg-slate-100 border-2 border-slate-300 hover:border-slate-400 rounded-lg text-sm font-semibold text-slate-900 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {/* Official Google "G" mark */}
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <p className="text-[11px] text-center text-slate-500">
            First-time sign-in creates your private Fleet Register workspace automatically.
          </p>
        </div>
      </div>
    </div>
  );
};
