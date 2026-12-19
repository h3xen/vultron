const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '../vultron/vultron-card.js'), 'utf8');

// Minimalny DOM: drzewo elementów z klasami i tekstem, bez przeglądarki.
class Element {
  constructor() {
    this.kids = []; this.text = ''; this.className = ''; this.style = { setProperty() {} };
    this.classList = { add: (c) => { this.className += ` ${c}`; }, toggle() {} };
  }
  attachShadow() { return (this.shadowRoot = new Element()); }
  set textContent(v) { this.text = String(v); this.kids = []; }
  get textContent() { return this.text + this.kids.map((k) => k.textContent).join(' '); }
  get firstChild() { return this.kids[0]; }
  get lastChild() { return this.kids[this.kids.length - 1]; }
  appendChild(k) { this.kids.push(k); return k; }
  insertBefore(k, ref) { this.kids.splice(this.kids.indexOf(ref), 0, k); return k; }
  replaceChildren(...k) { this.kids = k; }
  setAttribute() {}
  addEventListener() {}
  all(cls) {
    const own = this.className.split(' ').includes(cls) ? [this] : [];
    return own.concat(...this.kids.map((k) => (k.all ? k.all(cls) : [])));
  }
}

// Karta z zegarem ustawionym na podaną chwilę.
function render(nowText, lekcje, config = {}, extra = {}) {
  const fixed = new Date(nowText).getTime();
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(fixed); }
  }
  let Card;
  vm.runInNewContext(SOURCE, {
    HTMLElement: Element, Date: FakeDate, console,
    customElements: { define: (_, c) => { Card = c; } },
    document: { createElement: () => new Element(), createTextNode: (t) => ({ textContent: String(t) }) },
    setInterval: () => 0, clearInterval() {},
  });
  const card = new Card();
  card.setConfig({ entity: 'sensor.vultron_plan_jan_curr', ...config });
  card.hass = { states: {
    'sensor.vultron_plan_jan_curr': { attributes: { friendly_name: 'Plan curr: Jan Kowalski', lekcje, dni_wolne: [] } },
    ...extra,
  } };
  return card.shadowRoot;
}

const lek = (d, g, p, st = '') => ({ d, g, p, s: 'D2', n: 'Nowak Anna', st });
const CZW = '2026-12-17';

test('hours-long duties stay out of the lesson grid, long calendar events stay in', () => {
  const root = render(`${CZW}T09:10:00`, [
    lek(CZW, '08:50-09:35', 'Matematyka'),
    lek(CZW, '08:15-13:15', 'Dyżur pedagoga.'),
    { ...lek(CZW, '15:00-17:30', 'Basen', 'WLASNE'), s: 'Hala', n: 'Zabrać strój' },
  ]);
  const names = root.all('les').map((e) => e.all('full')[0].textContent);
  assert.deepEqual(names, ['Matematyka', 'Basen']);
  // Miejsce z kalendarza bez skrótu "s.", a notatka w całości (to nie nazwisko).
  assert.equal(root.all('meta')[1].all('short')[0].textContent, 'Hala · Zabrać strój');
  assert.match(root.all('more')[0].textContent, /\(1\)/);
});

test('current lesson is highlighted and named in the header', () => {
  const root = render(`${CZW}T09:10:00`, [lek(CZW, '08:50-09:35', 'Matematyka')]);
  assert.equal(root.all('now').filter((e) => e.className.includes('les')).length, 1);
  assert.match(root.all('next')[0].textContent, /^Teraz: Matematyka.*do 9:35$/);
  assert.match(root.all('week')[0].textContent, /14–18 grudnia.*ten tydzień · Jan/);
});

test('cancelled lesson is never "now" nor "next"', () => {
  const root = render(`${CZW}T09:10:00`, [
    lek(CZW, '08:50-09:35', 'Matematyka', 'ODWOL'), lek(CZW, '09:45-10:30', 'Historia'),
  ]);
  assert.match(root.all('next')[0].textContent, /^Następna: Historia.*dziś 9:45$/);
  assert.equal(root.all('off').length, 1);
});

test('next_week_from switches the week only from the configured day and hour', () => {
  const week = (now, cfg) => render(now, [], cfg).all('week')[0].textContent;
  const cfg = { next_week_from: { day: 'pt', hour: 20 } };
  assert.match(week('2026-12-19T12:00:00', {}), /ten tydzień/);
  assert.match(week('2026-12-18T19:59:00', cfg), /ten tydzień/);
  assert.match(week('2026-12-18T20:00:00', cfg), /21–25 grudnia.*następny tydzień/);
  assert.match(week('2026-12-20T12:00:00', cfg), /następny tydzień/);
  assert.match(week('2026-12-21T00:00:00', cfg), /21–25 grudnia.*ten tydzień/);
});

test('test from the homework sensor is marked on its lesson', () => {
  const root = render(`${CZW}T07:00:00`, [lek(CZW, '08:50-09:35', 'Matematyka'), lek(CZW, '09:45-10:30', 'Historia')],
    { tests_entity: 'sensor.terminarz' },
    { 'sensor.terminarz': { attributes: { lista: [{ data: CZW, przedmiot: 'Historia', typ: 'Sprawdzian' }] } } });
  assert.deepEqual(root.all('les').map((e) => e.all('tag').map((t) => t.textContent)), [[], ['sprawdzian']]);
});
