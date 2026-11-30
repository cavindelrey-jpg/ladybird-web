import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-4 text-center">
          <span className="text-5xl" aria-hidden="true">
            ⚠️
          </span>
          <h1 className="font-display text-[23px] font-extrabold text-txt">Something went wrong</h1>
          <p className="max-w-sm font-body text-[14px] text-txt-2">
            Academia hit an unexpected error. Reloading the page usually fixes this.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-xl bg-primary px-5 py-3 font-display text-[15px] font-bold text-white"
          >
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
