// Application entry point: mount React into the #root element from index.html.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// Global styles (Tailwind) are imported once here for the whole app.
import "./index.css";
import App from "./App.tsx";
import { applyTheme, readStoredTheme } from "./lib/theme";

// Apply the saved theme before the first paint so light mode never flashes dark.
applyTheme(readStoredTheme());

// StrictMode highlights unsafe lifecycle/effect usage during development only.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
