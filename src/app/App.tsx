import { useTheme } from "../theme/useTheme";
import { Page } from "../ui/Page";
import { StatusBar } from "../ui/StatusBar";
import "./App.css";

export function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="app">
      <main className="app__document">
        <Page />
      </main>
      <StatusBar theme={theme} onToggleTheme={toggleTheme} />
    </div>
  );
}
