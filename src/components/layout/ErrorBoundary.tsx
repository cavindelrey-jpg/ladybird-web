import { Component, type ReactNode } from "react";
import { AppIcon } from "../icons/NavIcons";
import { BRAND } from "../../config/brand";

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
    console.error("Unhandled UI error:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-border bg-surf text-red">
            <AppIcon name="alertCircle" size={22} />
          </span>
          <h1 className="text-[22px] font-semibold text-txt">
            Something went wrong
          </h1>
          <p className="max-w-sm text-[14px] text-txt-2">
            {BRAND.appName} Web hit an unexpected error. Reloading the page
            usually fixes this.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-10 rounded-[8px] px-5 text-[14px] font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--color-btn-primary)",
              color: "var(--color-btn-primary-ink)",
            }}
          >
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
