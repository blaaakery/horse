import React from "react";
// Tinos, the document font, bundled so every Mac shows the same page.
import "@fontsource/tinos/400.css";
import "@fontsource/tinos/400-italic.css";
import "@fontsource/tinos/700.css";
import "@fontsource/tinos/700-italic.css";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import "./ui/print.css";
import { installTokens } from "./theme/tokens";
import { applyTheme, browserStorage, loadTheme } from "./theme/theme";

// Set up colors before the first paint, so the window never flashes the wrong theme.
installTokens();
applyTheme(loadTheme(browserStorage()));

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
