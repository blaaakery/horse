import wordmark from "../assets/horse-wordmark.svg?raw";
import "./BrandBar.css";

/**
 * The strip across the top of the window with the wordmark in it.
 *
 * The SVG is inlined (not an <img>) so its letters can use `currentColor`
 * and its θ can use the --horse-brand token. That way one file looks right
 * in both the dark and the light theme.
 */
export function BrandBar() {
  return (
    <header className="brandbar" aria-label="Horse">
      <span className="brandbar__logo" role="img" aria-label="Horse" dangerouslySetInnerHTML={{ __html: wordmark }} />
    </header>
  );
}
