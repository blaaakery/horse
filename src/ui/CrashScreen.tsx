// What you see if horse itself breaks while drawing. Without this, React
// takes everything off the screen and leaves an empty window.
import { Component, type ErrorInfo, type ReactNode } from "react";
import { ISSUES_URL } from "../app/links";
import { openLink } from "../app/openLink";
import "./Modal.css";

interface State {
  error: Error | null;
}

export class CrashScreen extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("horse stopped", error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="modal__backdrop">
        <div className="modal" role="alertdialog" aria-labelledby="crash-title" aria-describedby="crash-text">
          <h2 id="crash-title" className="modal__title">
            horse tripped
          </h2>
          <div className="modal__body">
            <p id="crash-text" className="modal__note">
              something went wrong and horse had to stop. your notes are saved a couple of seconds after you stop typing, so at
              most the last few words are missing.
            </p>
            <p className="modal__note user-text">{error.message}</p>
          </div>
          <div className="modal__actions">
            <button type="button" className="modal__button" onClick={() => void openLink(ISSUES_URL).catch(console.error)}>
              report it
            </button>
            <button type="button" className="modal__button modal__button--main" autoFocus onClick={() => location.reload()}>
              start again
            </button>
          </div>
        </div>
      </div>
    );
  }
}
