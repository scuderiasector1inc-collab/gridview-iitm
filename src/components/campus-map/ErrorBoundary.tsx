import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  modelUrl: string;
  metadataUrl: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Graceful error boundary for WebGL context errors, missing GLB files, or malformed metadata.
 */
export class CampusErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unable to render the 3D campus scene.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[CampusMap] 3D scene error:', error, info);
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-900 px-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-950/85 p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-sm font-bold uppercase tracking-wider text-slate-100">
            3D Campus Assets Unavailable
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            {this.state.errorMessage}
          </p>
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-left font-mono text-[11px] text-slate-300">
            <div>Expected model: {this.props.modelUrl}</div>
            <div className="mt-1">Expected metadata: {this.props.metadataUrl}</div>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reload Map</span>
          </button>
        </div>
      </div>
    );
  }
}
