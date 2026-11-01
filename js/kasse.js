const LIMIT = 24; // ab dieser Anzahl lokaler Rechnungen wird automatisch hochgeladen

let products = [], currentBill = [], savedBills = [], activeCategory = null, uploading = false;

// ---------- lokaler Speicher ----------
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

function persist() {
  try {
    localStorage.setItem('products', JSON.stringify(products));
    localStorage.setItem('savedBills', JSON.stringify(savedBills));
  } catch (e) {
    notify('Lokales Speichern fehlgeschlagen', 'error');
  }
}

products = load('products', []);
savedBills = load('savedBills', []);
// Rechnungen aus älteren Versionen haben keine ID: wie früher aus dem Zeitstempel ableiten
savedBills.forEach(b => { b.id ||= 'BILL-' + new Date(b.timestamp).getTime(); });
persist();

// ---------- API-URL ----------
const modal = $('apiKeyModal');
const showModal = () => { modal.classList.add('show'); $('apiKeyInput').focus(); };
const hideModal = () => modal.classList.remove('show');

$('settingsBtn').onclick = () => { $('apiKeyInput').value = scriptUrl || ''; showModal(); };
$('closeModalBtn').onclick = () => (scriptUrl ? hideModal() : notify('Bitte zuerst eine API-URL eingeben', 'error'));
$('saveApiKeyBtn').onclick = () => {
  const url = $('apiKeyInput').value.trim();
  if (!URL_RE.test(url)) return notify('Ungültige URL. Erwartet: https://script.google.com/macros/s/…/exec', 'error');
  localStorage.setItem('scriptURL', url);
  scriptUrl = url;
  hideModal();
  notify('API-URL gespeichert', 'success');
  refreshProducts();
};

function requireUrl() {
  if (scriptUrl) return true;
  notify('API-URL nicht konfiguriert', 'error');
  showModal();
  return false;
}

// ---------- Produkte ----------
async function refreshProducts() {
  if (!requireUrl()) return;
  notify('Produkte werden geladen...');
  try {
    products = (await api('getProducts')).products;
    persist();
    if (!products.length) notify('Keine Produkte in der Tabelle.', 'error');
    else notify('Produkte erfolgreich geladen', 'success');
    renderProducts();
  } catch (e) {
    notify('Fehler beim Laden der Produkte: ' + e.message, 'error');
  }
}

function renderProducts() {
  const cats = [...new Set(products.map(p => p.category))];
  if (!cats.includes(activeCategory)) activeCategory = cats[0] ?? null;

  $('categories').innerHTML = cats.map(c =>
    `<div class="category-tab ${c === activeCategory ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</div>`).join('');

  $('productsGrid').innerHTML = products.length
    ? products.map((p, i) => p.category !== activeCategory ? '' : `
        <div class="product-card" data-i="${i}">
          <div class="product-name">${esc(p.name)}</div>
          <div class="product-price">${eur(p.price)}</div>
        </div>`).join('')
    : '<div class="empty-state">Clicke "Produkte aktualisieren" um die Produkte zu laden.</div>';
}

$('categories').onclick = e => {
  const tab = e.target.closest('[data-cat]');
  if (tab) { activeCategory = tab.dataset.cat; renderProducts(); }
};
$('productsGrid').onclick = e => {
  const card = e.target.closest('[data-i]');
  if (!card) return;
  const p = products[+card.dataset.i];
  const item = currentBill.find(i => i.name === p.name);
  if (item) item.amount++;
  else currentBill.push({ name: p.name, price: p.price, amount: 1 });
  renderBill();
};

// ---------- aktuelle Rechnung ----------
function renderBill() {
  const total = currentBill.reduce((s, i) => s + i.price * i.amount, 0);
  $('billItems').innerHTML = currentBill.length
    ? currentBill.map((i, idx) => `
        <div class="bill-item">
          <div class="bill-item-info">
            <div class="bill-item-name">${esc(i.name)}</div>
            <div class="bill-item-details">${i.amount}x ${eur(i.price)} = ${eur(i.amount * i.price)}</div>
          </div>
          <button class="bill-item-remove" data-rm="${idx}">Entfernen</button>
        </div>`).join('')
    : '<div class="empty-state">Keine Produkte hinzugefügt</div>';
  $('billTotal').textContent = 'Total: ' + eur(total);
}

$('billItems').onclick = e => {
  const btn = e.target.closest('[data-rm]');
  if (btn) { currentBill.splice(+btn.dataset.rm, 1); renderBill(); }
};

function saveBill() {
  if (!currentBill.length) return notify('Rechnung ist leer', 'error');
  const now = new Date();
  savedBills.push({
    id: `BILL-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`, // eindeutig, auch über mehrere Geräte
    timestamp: now.toISOString(),
    items: currentBill
  });
  currentBill = [];
  persist();
  renderBill();
  notify('Rechnung lokal gespeichert', 'success');
  if (savedBills.length > LIMIT) uploadBills();
}

// ---------- Upload ----------
async function uploadBills() {
  if (!requireUrl()) return;
  if (uploading) return notify('Upload läuft bereits');
  if (!savedBills.length) return notify('Keine Rechnungen lokal verfügbar', 'error');

  uploading = true;
  const batch = [...savedBills]; // Momentaufnahme: Rechnungen, die währenddessen entstehen, bleiben lokal
  notify('Rechnungen werden hochgeladen...');
  try {
    const res = await api('uploadBills', { bills: batch });
    const done = new Set(res.ids);              // nur vom Server bestätigte Rechnungen löschen
    savedBills = savedBills.filter(b => !done.has(b.id));
    persist();
    const rest = batch.length - done.size;
    notify(`${res.added} Rechnungen hochgeladen` + (res.skipped ? ` (${res.skipped} waren bereits vorhanden)` : '') +
      (rest ? `, ${rest} nicht übernommen` : ''), rest ? 'error' : 'success');
  } catch (e) {
    notify('Hochladen fehlgeschlagen: ' + e.message, 'error'); // Rechnungen bleiben lokal, erneuter Versuch ist gefahrlos
  } finally {
    uploading = false;
  }
}

// ---------- Start ----------
$('refreshBtn').onclick = refreshProducts;
$('uploadBillsBtn').onclick = uploadBills;
$('saveBillBtn').onclick = saveBill;
$('viewBillsBtn').onclick = () => { location.href = 'bills-viewer.html'; };

renderProducts();
renderBill();
refreshProducts();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshProducts();
});
