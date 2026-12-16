import * as Sentry from "@sentry/react";
import type { RootOptions } from "react-dom/client";
import { version } from "../../package.json";

/**
 * DSN of the Sentry project, set at build time in the Cloudflare Pages production variables: without it nothing is sent.
 * It only allows sending events, and can be read in the built site: it is kept out of the public repository, not secret.
 */
const DSN: string | undefined = import.meta.env.VITE_SENTRY_DSN;
const PRODUCTION_HOST = "chessgraal.pages.dev";

/**
 * Sends the crashes of the published site to Sentry, which emails an alert. Nothing is sent from the Android app, a development server,
 * a preview deployment or the tests: the Sentry project only accepts this host (Allowed Domains in its settings).
 * Errors only, with no breadcrumbs (their request URLs carry the Chess.com or Lichess username), no IP address and no session ping.
 */
export function initErrorReport(): void {
  if (!DSN || window.location.hostname !== PRODUCTION_HOST) return;
  Sentry.init({
    dsn: DSN,
    environment: "production",
    release: `chessgraal@${version}`,
    integrations: (defaults) => defaults.filter(({ name }) => name !== "BrowserSession"),
    maxBreadcrumbs: 0,
    dataCollection: { userInfo: false, cookies: false, urlQueryParams: false, httpBodies: [] },
    // Browser extensions throw inside the page too: only the application's own files raise an alert.
    allowUrls: [window.location.origin],
  });
}

/** React keeps the errors it catches to itself (ErrorBoundary): these hooks hand them over, and keep the console trace of the others. */
export const reactErrorHooks: RootOptions = {
  onCaughtError: Sentry.reactErrorHandler(),
  onUncaughtError: Sentry.reactErrorHandler((error) => console.error(error)),
  onRecoverableError: Sentry.reactErrorHandler((error) => console.warn(error)),
};
