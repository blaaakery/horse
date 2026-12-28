// horse's own pages on the web. They open in your browser (Help menu).
import { repository } from "../../package.json";

const HOME = repository.url.replace(/^git\+/, "").replace(/\.git$/, "");
export const RELEASES_URL = `${HOME}/releases`;
export const ISSUES_URL = `${HOME}/issues`;
