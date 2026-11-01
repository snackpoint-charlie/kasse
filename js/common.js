// Gemeinsame Helfer für Kasse und Rechnungsansicht
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => n.toFixed(2) + '€';
const round2 = n => Math.round(n * 100) / 100;

// Apps-Script-URL (Standard- und Workspace-Form)
const URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
let scriptUrl = localStorage.getItem('scriptURL');

let toastTimer;
function notify(msg, type = 'info', ms = 3000) {
  const el = $('notification');
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.className = `notification ${type} show`;
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// GET ohne payload, sonst POST. Wirft bei Netz- und Serverfehlern.
async function api(action, payload) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = payload
      ? await fetch(scriptUrl, { method: 'POST', body: JSON.stringify({ action, ...payload }), signal: ctl.signal })
      : await fetch(`${scriptUrl}?action=${action}`, { signal: ctl.signal });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);
    return data;
  } catch (e) {
    throw (e.name === 'AbortError' || e instanceof TypeError)
      ? new Error('Server nicht erreichbar. Internetverbindung prüfen.')
      : e;
  } finally {
    clearTimeout(timer);
  }
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js');
