"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error in Almanac Dashboard:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "2rem", maxWidth: "600px", margin: "4rem auto", textAlign: "center" }}>
          <div className="glass-card" style={{ borderColor: "#f87171", background: "rgba(248, 113, 113, 0.05)" }}>
            <h2 style={{ color: "#f87171", marginBottom: "1rem" }}>
              {this.props.fallbackTitle || "Application Error"}
            </h2>
            <p style={{ opacity: 0.8, marginBottom: "1.5rem", fontSize: "0.9rem" }}>
              {this.state.error?.message || "An unexpected error occurred during rendering."}
            </p>
            <button
              type="button"
              className="date-picker"
              onClick={this.handleReset}
              style={{ cursor: "pointer", borderColor: "rgba(248, 113, 113, 0.4)" }}
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
