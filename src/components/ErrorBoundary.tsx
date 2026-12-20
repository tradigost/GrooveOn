import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getStoredLocale, translate } from '../i18n';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const locale = getStoredLocale();
    let friendly = translate(locale, 'errors.boundaryUnexpected');
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType) {
        friendly = translate(locale, 'errors.boundaryDatabaseOp', {
          operationType: String(parsed.operationType),
        });
      }
    } catch {
      if (error.message) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('GrooveOn ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const locale = getStoredLocale();
      return (
        <div className="min-h-dvh bg-[#121212] text-white flex items-center justify-center p-6 pt-safe pb-safe">
          <div className="max-w-md w-full bg-[#181818] border border-white/10 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-[#FFA42B]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold font-display">
                {translate(locale, 'errors.boundaryTitle')}
              </h1>
            </div>
            <p className="text-sm text-[#B3B3B3] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-bold bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] text-black rounded-full transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              {translate(locale, 'errors.reloadPage')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
