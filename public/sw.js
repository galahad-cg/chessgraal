// Service worker de Chessgraal : l'application et le moteur Stockfish restent utilisables hors ligne.
// Pages : réseau d'abord (nouvelle version dès qu'elle existe), repli sur le cache. Autres fichiers : cache d'abord, rafraîchi en arrière-plan (sauf /assets/, immuables).
const CACHE = "chessgraal-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/**
 * Nouvelle version publiée (page différente de celle en cache) : les fichiers /assets/ que la nouvelle page ne cite pas sont retirés,
 * sinon chaque version s'ajoute aux précédentes. Les morceaux chargés à la demande et inchangés reviennent en cache dès leur prochain usage.
 */
function purgeOldAssets(cache, response) {
  return Promise.all([response.text(), cache.match("/").then((cached) => (cached ? cached.text() : ""))])
    .then(([html, previous]) => {
      if (!previous || html === previous) return undefined;
      return cache.keys().then((requests) => Promise.all(requests.map((request) => {
        const path = new URL(request.url).pathname;
        return path.startsWith("/assets/") && !html.includes(path) ? cache.delete(request) : undefined;
      })));
    })
    .catch(() => undefined);
}

/**
 * A file asked for while a deployment is spreading gets the page instead, and /assets/ is served as immutable: the browser would keep
 * that page for a year, reloading included. Ask again, past the browser's own cache, which replaces its copy. Still the page: answer
 * with an error the browser does not keep, so that the next reload asks again.
 */
function retryAsset(request, isPage) {
  return fetch(request, { cache: "reload" }).then((response) =>
    isPage(response) ? new Response(null, { status: 404, headers: { "cache-control": "no-store" } }) : response);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Chess.com et tout ce qui est externe, requêtes partielles (audio) et le service worker lui-même : réseau direct.
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("range") || url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    // The static French page (/fr/) is not cached on its own: only the copy under "/" is the offline fallback and the reference of the purge
    // (both pages cite the same assets, but a stale /fr/ copy could otherwise keep the purge from seeing which assets are in use).
    const cacheable = !url.pathname.startsWith("/fr");
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && cacheable) {
            // Both clones are taken now, synchronously: once the page reads the body, clone() throws "body already used".
            const copy = response.clone();
            const forPurge = response.clone();
            caches.open(CACHE).then((cache) => purgeOldAssets(cache, forPurge).then(() => cache.put("/", copy)));
          }
          return response;
        })
        .catch(() => caches.match("/").then((cached) => cached || Response.error())),
    );
    return;
  }

  const isAsset = url.pathname.startsWith("/assets/");
  // Une page HTML renvoyée pour un fichier : le repli SPA de l'hébergeur.
  const isPage = (response) => (response.headers.get("content-type") ?? "").includes("text/html");

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request).then((cached) => {
        // Fichiers Vite nommés par empreinte (/assets/) : leur contenu ne change jamais, inutile de les re-télécharger.
        if (cached && isAsset) return cached;
        const network = fetch(request)
          .then((response) => (isAsset && isPage(response) ? retryAsset(request, isPage) : response))
          .then((response) => {
            // Une telle page ne doit pas être figée en cache, surtout sous /assets/.
            if (response.status === 200 && !isPage(response)) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached || Response.error());
        // The manifest comes from the network first: a stale copy would hide a new icon from the installed app until the next launch.
        return url.pathname === "/manifest.webmanifest" ? network : cached || network;
      }),
    ),
  );
});
