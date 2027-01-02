import React from "react";
// The fonts are bundled so every computer shows the same page, even offline.
// STIX Two Text is the document font (it matches the math); IBM Plex Mono is
// for the pane headers, the status bar and the scratch pane. Tinos stays as a
// choice in the font list for notes that want the old Times look.
import "@fontsource/stix-two-text/400.css";
import "@fontsource/stix-two-text/400-italic.css";
import "@fontsource/stix-two-text/600.css";
import "@fontsource/stix-two-text/700.css";
import "@fontsource/stix-two-text/700-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/400-italic.css";
import "@fontsource/tinos/400.css";
import "@fontsource/tinos/400-italic.css";
import "@fontsource/tinos/700.css";
import "@fontsource/tinos/700-italic.css";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import { CrashScreen } from "./ui/CrashScreen";
import "./ui/print.css";
import { installTokens } from "./theme/tokens";
import { isMac } from "./platform";
import { applyTheme, browserStorage, loadTheme } from "./theme/theme";

// Set up colors before the first paint, so the window never flashes the wrong theme.
installTokens();
applyTheme(loadTheme(browserStorage()));
document.documentElement.dataset.platform = isMac ? "mac" : "windows";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </React.StrictMode>,
);
