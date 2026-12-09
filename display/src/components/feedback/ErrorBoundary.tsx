// Catches render/lifecycle errors so a bug shows a recoverable screen instead
// of leaving the whole application blank white.
import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-viewport flex-col items-center justify-center gap-4 bg-black px-6 py-12 text-center text-white">
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p className="max-w-[420px] text-sm leading-normal text-white/60">
            The page hit an unexpected error. Reloading usually fixes it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg border-0 bg-white px-5 py-3 text-base font-semibold text-black transition-opacity hover:opacity-90"
          >
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
