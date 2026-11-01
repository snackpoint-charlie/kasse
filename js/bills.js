const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const DAY = 24 * 60 * 60 * 1000;

let bills = [], root = null, path = [], view = 'bills';
let period = 'all', sort = 'revenue', from = null, to = null;

// ---------- Laden ----------
async function loadBills() {
  if (!scriptUrl) {
    $('listContainer').innerHTML = `
      <div class="empty-state">
        <h3 style="margin-bottom: 16px;">Keine API-URL konfiguriert</h3>
        <p style="margin-bottom: 16px;">Bitte zuerst in der Kasse die Google Apps Script URL einrichten.</p>
        <button class="btn" onclick="location.href='index.html'">Zur Kasse</button>
      </div>`;
    return notify('API-URL nicht konfiguriert', 'error', 5000);
  }
  notify('Rechnungen werden geladen...');
  try {
    bills = (await api('getBills')).bills;
    buildTree();
    render();
    notify('Rechnungen erfolgreich geladen', 'success');
  } catch (e) {
    notify('Fehler beim Laden: ' + e.message, 'error');
  }
}

// ---------- Rechnungen: Jahr > Monat > Tag > Rechnung ----------
// Alle Summen stammen aus bill.total (= Summe der Positionen) – dieselbe Quelle wie die Produktstatistik.
function buildTree() {
  root = { total: 0, count: 0, kids: {}, bills: [] };
  bills.forEach(b => {
    const d = new Date(b.timestamp);
    let node = root;
    for (const key of [null, d.getFullYear(), d.getMonth() + 1, d.getDate()]) {
      if (key !== null) node = node.kids[key] ??= { total: 0, count: 0, kids: {}, bills: [] };
      node.total = round2(node.total + b.total);
      node.count++;
    }
    node.bills.push(b);
  });
}

const nodeAt = p => p.reduce((n, k) => n?.kids[k], root);

function navigateTo(p) { path = p; render(); }

function render() {
  const node = nodeAt(path) ?? { total: 0, count: 0 };
  const [y, m, d] = path;
  const label = [ 'Alle Jahre', y, `${MONTHS_SHORT[m - 1]} ${y}`, `${d}.${m}.${y}` ][path.length];

  $('summaryTotal').textContent = eur(node.total);
  $('summaryPeriod').textContent = label;
  $('summaryCount').textContent = node.count + ' Rechnungen';
  $('summaryAverage').textContent = 'Ø ' + eur(node.count ? node.total / node.count : 0);

  const crumbs = ['Alle Jahre', y, MONTHS_SHORT[m - 1], d + '.'].slice(0, path.length + 1);
  $('breadcrumb').innerHTML = crumbs.map((c, i) =>
    (i ? '<span class="breadcrumb-separator">›</span>' : '') +
    `<span class="breadcrumb-item ${i === path.length ? 'active' : ''}" data-path="${path.slice(0, i)}">${c}</span>`).join('');

  renderList(nodeAt(path));
}

function renderList(node) {
  const box = $('listContainer');
  if (!node || !node.count) return void (box.innerHTML = `<div class="empty-state">${root?.count ? 'Keine Daten' : 'Keine Rechnungen verfügbar'}</div>`);

  const row = (name, n, attrs) => `
    <div class="level-item">
      <div class="level-header" ${attrs}>
        <div class="level-title"><div class="level-icon">▶</div><div class="level-name">${name}</div></div>
        <div class="level-info">
          <span class="level-count">${n.count} Rechnungen</span>
          <span class="level-amount">${eur(n.total)}</span>
        </div>
      </div>
    </div>`;

  if (path.length < 3) {
    const keys = Object.keys(node.kids).sort((a, b) => b - a);
    box.innerHTML = keys.map(k => {
      const name = path.length === 0 ? k
        : path.length === 1 ? MONTHS[k - 1]
        : `${k}. ${new Date(path[0], path[1] - 1, k).toLocaleDateString('de-DE', { weekday: 'long' })}`;
      return row(name, node.kids[k], `data-path="${[...path, k]}"`);
    }).join('');
    return;
  }

  box.innerHTML = [...node.bills].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).map(b => {
    const time = new Date(b.timestamp).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return `
      <div class="level-item">
        <div class="level-header" data-toggle>
          <div class="level-title"><div class="level-icon">▶</div><div class="level-name">${time}</div></div>
          <div class="level-info">
            <span class="level-count">${b.items.length} Artikel</span>
            <span class="level-amount">${eur(b.total)}</span>
          </div>
        </div>
        <div class="level-content">
          <div class="bill-card">
            <div class="bill-card-header">
              <div class="bill-time">${time} Uhr</div>
              <div class="bill-id">${esc(b.id)}</div>
            </div>
            <div class="bill-items">
              ${b.items.map(i => `
                <div class="bill-item-row">
                  <div class="bill-item-left">
                    <span class="bill-item-name">${esc(i.name)}</span>
                    <span class="bill-item-calc">${i.amount}x ${eur(i.price)}</span>
                  </div>
                  <span class="bill-item-price">${eur(i.subtotal)}</span>
                </div>`).join('')}
              <div class="bill-total-row"><span>Gesamt</span><span class="bill-item-price">${eur(b.total)}</span></div>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');
}

$('listContainer').onclick = e => {
  const h = e.target.closest('.level-header');
  if (!h) return;
  if (h.dataset.path !== undefined) navigateTo(h.dataset.path.split(',').map(Number));
  else h.closest('.level-item').classList.toggle('expanded');
};
$('breadcrumb').onclick = e => {
  const c = e.target.closest('[data-path]');
  if (c) navigateTo(c.dataset.path ? c.dataset.path.split(',').map(Number) : []);
};

// ---------- Top Produkte ----------
function inPeriod(date) {
  if (period === 'custom') return date >= from && date <= to;
  const now = new Date();
  if (period === 'today') return date.toDateString() === now.toDateString();
  const days = { week: 7, month: 30, year: 365 }[period];
  return !days || date >= new Date(now - days * DAY);
}

function renderStats() {
  const data = {};
  bills.filter(b => inPeriod(new Date(b.timestamp))).forEach(b => b.items.forEach(i => {
    const p = data[i.name] ??= { name: i.name, quantity: 0, revenue: 0 };
    p.quantity += i.amount;
    p.revenue = round2(p.revenue + i.subtotal);
  }));

  const list = Object.values(data).sort((a, b) => b[sort] - a[sort]);
  const fmt = d => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const labels = { today: 'Heute', week: 'Letzte 7 Tage', month: 'Letzte 30 Tage', year: 'Letztes Jahr', all: 'Alle Zeit' };

  $('statsTotalValue').textContent = eur(list.reduce((s, p) => s + p.revenue, 0));
  $('statsPeriodLabel').textContent = period === 'custom' ? `${fmt(from)} - ${fmt(to)}` : labels[period];
  $('statsProductCount').textContent = list.length + ' Produkte';
  $('statsTotalItems').textContent = list.reduce((s, p) => s + p.quantity, 0) + ' Verkäufe';

  $('statsContainer').innerHTML = !bills.length ? '<div class="empty-state">Keine Daten verfügbar</div>'
    : !list.length ? '<div class="empty-state">Keine Produkte im gewählten Zeitraum</div>'
    : list.map((p, i) => `
        <div class="product-rank-item">
          <div class="rank-number ${['top1', 'top2', 'top3'][i] ?? ''}">#${i + 1}</div>
          <div class="product-info">
            <div class="product-name">${esc(p.name)}</div>
            <div class="product-meta">${p.quantity} mal verkauft</div>
          </div>
          <div class="product-stats">
            <div class="stat-box"><div class="stat-value">${p.quantity}</div><div class="stat-label">Stückzahl</div></div>
            <div class="stat-box"><div class="stat-value">${eur(p.revenue)}</div><div class="stat-label">Umsatz</div></div>
          </div>
        </div>`).join('');
}

// ---------- Steuerung ----------
function switchView(v) {
  view = v;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === v));
  $('billsView').classList.toggle('active', v === 'bills');
  $('statsView').classList.toggle('active', v === 'stats');
  if (v === 'stats') renderStats();
}
document.querySelectorAll('.tab').forEach(t => { t.onclick = () => switchView(t.dataset.view); });

function setActive(attr, btn) {
  document.querySelectorAll(`[${attr}]`).forEach(b => b.classList.toggle('active', b === btn));
}

document.querySelectorAll('[data-period]').forEach(btn => btn.onclick = () => {
  setActive('data-period', btn);
  period = btn.dataset.period;
  $('dateFrom').value = $('dateTo').value = '';
  renderStats();
});

document.querySelectorAll('[data-sort]').forEach(btn => btn.onclick = () => {
  setActive('data-sort', btn);
  sort = btn.dataset.sort;
  renderStats();
});

$('applyCustomRange').onclick = () => {
  const a = $('dateFrom').value, b = $('dateTo').value;
  if (!a || !b) return notify('Bitte beide Daten auswählen', 'error');
  if (a > b) return notify('Startdatum muss vor Enddatum liegen', 'error');
  from = new Date(a + 'T00:00:00');
  to = new Date(b + 'T23:59:59.999');
  period = 'custom';
  setActive('data-period', null);
  renderStats();
};

$('refreshBtn').onclick = async () => { await loadBills(); if (view === 'stats') renderStats(); };
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') $('refreshBtn').click();
});

$('refreshBtn').click();
