// Uploaded button icons are served by the main process over a custom protocol
// (see electron/main.js). This works in dev, where the page comes from
// http://localhost and file:// URLs are blocked, and in packaged builds.
export function iconUrl(fileName) {
  return `sp-icon://icons/${encodeURIComponent(fileName)}`;
}
