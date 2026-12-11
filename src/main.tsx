import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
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
