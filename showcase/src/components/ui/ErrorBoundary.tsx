"use client";
import React from "react";

interface Props {
  children: React.ReactNode;
  resetKey?: string;
  onError?: (error: Error, info: React.ErrorInfo) => void;
}
interface State { error: Error | null }

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    this.props.onError?.(error, info);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="rounded-lg border border-sw-alert p-6">
        <h2 className="font-medium">This view failed to load</h2>
        <p className="mt-1 text-sm text-sw-fg2">Retry, or switch to another tab.</p>
        <button className="mt-4 rounded-md border border-sw-line px-3 py-1.5 text-sm hover:border-sw-active" onClick={() => this.setState({ error: null })}>
          Retry
        </button>
      </div>
    );
  }
}
