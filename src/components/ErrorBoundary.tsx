import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Si è verificato un errore imprevisto.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('NutriSenso ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let displayMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed.error) {
          displayMsg = `Operazione dati (${parsed.operationType || 'sync'}): ${parsed.error}`;
        }
      } catch {
        // Plain text error
      }

      return (
        <div className="min-h-screen bg-[#F8F9F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E4E9E3] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#B91C1C]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-semibold text-[#14241B]">Interruzione temporanea</h2>
            </div>
            <p className="text-sm text-[#4A5B50] leading-relaxed">{displayMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] text-white text-sm font-medium px-4 py-2.5 hover:bg-[#18573D] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Ricarica NutriSenso
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
