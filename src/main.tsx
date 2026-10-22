import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  render() {
    if (this.state.error)
      return (
        <div
          style={{
            padding: 40,
            fontFamily: "system-ui",
            background: "#111",
            color: "#ddd",
            minHeight: "100vh",
          }}
        >
          <h1>DECKROOM couldn’t open the workspace.</h1>
          <p>{this.state.error}</p>
          <p>Your saved library is still on this device.</p>
          <button onClick={() => location.reload()}>Reload workspace</button>
        </div>
      );
    return this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
