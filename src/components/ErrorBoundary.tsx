import React, { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro capturado na interface:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[#090E1A] text-white">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111827] p-6 text-center shadow-2xl">
            <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
              Algo saiu do previsto
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Não foi possível carregar parte dos dados agora. Tente recarregar a página.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
