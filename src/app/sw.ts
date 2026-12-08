/// <reference lib="webworker" />
import { CacheFirst, NetworkFirst, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

/**
 * Service worker de la plataforma HSEA (compilado por Serwist a `public/sw.js`, misma ruta y alcance de
 * siempre para conservar las suscripciones push).
 *
 *  - Precache de los archivos estáticos del build (`/_next/static`).
 *  - `/sin-conexion/*`: páginas del modo sin conexión, guardadas con red primero para que abran sin red.
 *  - Navegaciones sin red: sirve la página guardada `/sin-conexion` en lugar del error del navegador.
 *  - Notificaciones push y clic en la notificación (sin cambios respecto de la versión anterior).
 *  - Evento `sync` (solo Android): avisa a las ventanas abiertas para sincronizar la bandeja.
 *  - Nunca guarda `/api/*` ni páginas autenticadas fuera de `/sin-conexion`.
 */

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const offlineHomePath = "/sin-conexion";

/**
 * Las pantallas sin conexión son idénticas con cualquier `?query` (se resuelven en el cliente): se guardan y se
 * buscan sin la query para que `/sin-conexion/firmar?captura=…` abra sin red.
 */
const ignoreSearchPlugin = {
  // eslint-disable-next-line @typescript-eslint/naming-convention
  cacheKeyWillBeUsed: async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    url.search = "";
    return url.toString();
  },
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ request, url }) => request.mode === "navigate" && url.pathname.startsWith(offlineHomePath),
      handler: new NetworkFirst({ cacheName: "paginas-sin-conexion", networkTimeoutSeconds: 4, plugins: [ignoreSearchPlugin] }),
    },
    {
      // Datos de React Server Components de las rutas sin conexión (por si se navega sin recarga completa).
      matcher: ({ request, url }) => request.headers.get("RSC") === "1" && url.pathname.startsWith(offlineHomePath),
      handler: new NetworkFirst({ cacheName: "paginas-sin-conexion-rsc", networkTimeoutSeconds: 4, plugins: [ignoreSearchPlugin] }),
    },
    {
      matcher: ({ url }) => url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({ cacheName: "estaticos-next" }),
    },
    {
      matcher: ({ url }) => url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/iconos/"),
      handler: new CacheFirst({ cacheName: "fuentes-iconos" }),
    },
  ],
  fallbacks: {
    entries: [],
  },
});

serwist.addEventListeners();

// Una navegación que falla sin red muestra la portada del modo sin conexión si ya se guardó.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith(offlineHomePath)) return; // ya la atiende NetworkFirst
  event.respondWith(
    fetch(request).catch(async () => {
      const cached = await caches.match(offlineHomePath, { ignoreSearch: true });
      return (
        cached ??
        new Response("Sin conexión. Abre la aplicación con conexión para preparar el dispositivo.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      );
    }),
  );
});

self.addEventListener("push", (event) => {
  let data: { title?: string; body?: string; tag?: string; url?: string } = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Permisos de Trabajo";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/iconos/icono-192.png",
      badge: "/iconos/insignia-96.png",
      tag: data.tag,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/inicio" },
    } as NotificationOptions),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/inicio", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = windows.find((client) => client.url === target);
      if (same) return same.focus();
      const any = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (any) {
        await any.focus();
        return any.navigate(target);
      }
      return self.clients.openWindow(target);
    })(),
  );
});

// Background Sync (Android/Chrome): avisa a las ventanas abiertas para que suban la bandeja.
self.addEventListener("sync", (event) => {
  const syncEvent = event as ExtendableEvent & { tag: string };
  if (syncEvent.tag !== "hsea-bandeja") return;
  // waitUntil es el nombre del método del estándar (excepción a la convención snake_case).
  // eslint-disable-next-line @typescript-eslint/naming-convention
  syncEvent.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) client.postMessage({ type: "sync-bandeja" });
    })(),
  );
});
