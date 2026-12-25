// What the iPhone and iPad app does for the game: small taps you can feel, and knowing when you are on the water.
// Everywhere else these do nothing.
export const tell = m => { const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.surf; if (h) h.postMessage(m); };
const app = () => !!(window.surfShell && window.surfShell.buzz);
export const canBuzz = () => !!navigator.vibrate || app();
export function vibrate(p) { if (navigator.vibrate) try { navigator.vibrate(p); } catch { /* not allowed here */ } else if (app()) tell({ buzz: [].concat(p) }); }
