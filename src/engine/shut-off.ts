// Takes the network, storage and worker APIs away from the run worker before a program runs in it
// (src/engine/run.worker.ts). A second layer: the Java runner gives a program none of these, and the
// page's Content-Security-Policy doesn't reach its workers, so a mistake in the engine would have
// nothing here to call. (import() is part of the language, so it can't be removed: only a response
// header could stop it.) Everything the runner needs is loaded before this.

/** The names removed from a worker's global scope. */
export const SHUT_OFF = [
  // Network.
  "fetch",
  "fetchLater",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
  "RTCPeerConnection",
  "importScripts",
  // A font can be loaded from any address.
  "FontFace",
  "fonts",
  // Storage of this site: the saved engine and pages.
  "caches",
  "indexedDB",
  "cookieStore",
  "webkitRequestFileSystem",
  "webkitRequestFileSystemSync",
  "webkitResolveLocalFileSystemURL",
  "webkitResolveLocalFileSystemSyncURL",
  // Other workers, whose scope would have all of these again, and other pages of this site.
  "Worker",
  "SharedWorker",
  "BroadcastChannel",
  // Beacons, the origin's private files, the service worker, devices.
  "navigator",
];

/** Removes them from `scope` and from every object it inherits from (browsers keep fetch, caches and more on its prototypes). */
export function shutOff(scope: object): void {
  for (let o: object | null = scope; o; o = Object.getPrototypeOf(o)) for (const name of SHUT_OFF) Reflect.deleteProperty(o, name);
}
