import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'An unexpected error occurred while displaying Fleet Register.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          friendly =
            'Daily free-tier Firestore database quota exceeded. It resets at midnight Pacific time.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'Access to your live cloud database was denied. Please sign out and sign back in with your verified Gmail account.';
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      if (error.message?.toLowerCase().includes('quota exceeded')) {
        friendly =
          'Daily free-tier Firestore database quota exceeded. It resets at midnight Pacific time.';
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EBF0F4] p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-[#FFC000] border-b-2 border-[#C79200] flex items-center gap-2.5 text-slate-950">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-sm font-bold">
                FLEET REGISTER — Recovery Needed
              </h1>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                {this.state.message}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reload App</span>
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
