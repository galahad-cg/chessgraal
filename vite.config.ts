import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { moveFactsVersion } from './scripts/move-facts-version.ts';
// Origin isolation: without it, Galahad's voice is synthesised on a single thread, hence much slower.
// Not `server.headers`: Vite forgets them on its 304s, and the browser then refuses the Stockfish worker it kept in cache without these headers.
const isolate: Connect.NextHandleFunction = (_request, response, next) => {
  response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  response.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
  next();
};
const crossOriginIsolation: Plugin = {
  name: "cross-origin-isolation",
  configureServer: (server) => { server.middlewares.use(isolate); },
  configurePreviewServer: (server) => { server.middlewares.use(isolate); },
};

// Cloudflare Pages redirects /fr to /fr/; without this, the dev and preview servers answer /fr with the English root page.
const frenchSlash: Connect.NextHandleFunction = (request, response, next) => {
  const [path, query] = (request.url ?? "").split("?");
  if (path !== "/fr") return next();
  response.writeHead(308, { Location: query ? `/fr/?${query}` : "/fr/" });
  response.end();
};
const frenchRedirect: Plugin = {
  name: "french-page-redirect",
  configureServer: (server) => { server.middlewares.use(frenchSlash); },
  configurePreviewServer: (server) => { server.middlewares.use(frenchSlash); },
};

export default defineConfig(({ command }) => ({
  // Production only: in development the code changes under the running app, nothing is kept.
  define: command === "build" ? { __MOVE_FACTS_VERSION__: JSON.stringify(moveFactsVersion(import.meta.dirname)) } : {},
  plugins: [react(), crossOriginIsolation, frenchRedirect],
  server: { port: 5173 },
  worker: { format: "es" },
  // Lightning CSS reads the named media queries of src/styles/media.css (`@media (--phone)`), written once instead of in every file.
  css: { transformer: "lightningcss", lightningcss: { drafts: { customMedia: true } } },
  build: {
    // Published next to the files (the code is public anyway): Sentry reads them to name the function and line of a crash.
    sourcemap: true,
    rollupOptions: {
      // Two entry pages sharing the same application: the root (English) and the static French page /fr/ (what French searches land on).
      input: { main: "index.html", fr: "fr/index.html" },
      output: {
        // Dependencies in separate chunks: the application bundle goes under the 500 kB limit and caches better.
        manualChunks(id) {
          if (id.indexOf("node_modules") === -1) return undefined;
          if (id.indexOf("react-chessboard") !== -1 || id.indexOf("@dnd-kit") !== -1) return "chessboard";
          if (id.indexOf("chess.js") !== -1) return "chess";
          // Imported on demand (download.ts): outside “vendor”, otherwise loaded at startup.
          if (id.indexOf("@capacitor/filesystem") !== -1 || id.indexOf("@capacitor/share") !== -1) return undefined;
          return "vendor";
        },
      },
    },
  },
}));
