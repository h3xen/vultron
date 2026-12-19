// SPDX-License-Identifier: GPL-3.0-or-later

// Karta planu lekcji.
//   type: custom:vultron-card
//   entity: sensor.vultron_plan_<uczen>_curr            (karta sama czyta też _prev i _next)
//   freq_entity: sensor.vultron_freq_<uczen>            (opcjonalnie: znaczniki frekwencji)
//   tests_entity: sensor.vultron_terminarz_<uczen>      (opcjonalnie: etykiety sprawdzianów)
//   next_week_from: { day: pt, hour: 16 }               (opcjonalnie: od kiedy pokazywać następny tydzień)
// Dane z dziennika trafiają na stronę wyłącznie przez textContent (bez innerHTML).
// Bez składni nowszej niż Chrome 92 (starsze tablety z aplikacją HA).

// Wersja karty - podbijaj przy każdej zmianie pliku, żeby w konsoli przeglądarki
// (F12) i w atrybucie data-version od razu widać było, czy Home Assistant załadował nowy plik, a nie cache.
const VULTRON_CARD_VERSION = '7.4.0-h3xen.1';

const DNI = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek'];
const DNI_KROTKO = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt'];
const DNI_PROG = { pon: 1, wt: 2, sr: 3, czw: 4, pt: 5, sob: 6, nie: 7 };
const KIEDY = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'];
const MIES = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
// [wzorzec nazwy, kolor, ikona] - pierwszy pasujący wygrywa
const PRZEDMIOTY = [
  [/angielsk|j\. ?ang/i, '#ff8a80', 'mdi:translate'],
  [/informat|programow|komput/i, '#b39ddb', 'mdi:laptop'],
  [/lego|robot/i, '#ffd54f', 'mdi:toy-brick'],
  [/matemat/i, '#ffb74d', 'mdi:calculator-variant'],
  [/fizyczn|ruchow|basen|sport/i, '#81c784', 'mdi:run'],
  [/religi|etyka/i, '#fff176', 'mdi:book-cross'],
  [/szach/i, '#bcaaa4', 'mdi:chess-knight'],
  [/kolor|plasty/i, '#f48fb1', 'mdi:palette'],
  [/muzy|rytmik|chór/i, '#ce93d8', 'mdi:music'],
  [/kreatywn/i, '#4db6ac', 'mdi:lightbulb-on-outline'],
  [/świetlic/i, '#90a4ae', 'mdi:teddy-bear'],
  [/wczesnoszk/i, '#64b5f6', 'mdi:school'],
];
const STATUS = {
  ODWOL: ['odwołane', '#ef5350', 1, 'mdi:cancel'], ZWOL: ['zwolnienie', '#90a4ae', 1, 'mdi:exit-run'], PRZEN: ['przeniesione', '#ffb300', 1, 'mdi:calendar-arrow-right'], NIEOB: ['nieobecni', '#90a4ae', 1, 'mdi:account-off'],
  ZAST: ['zastępstwo', '#ffa726', 0, 'mdi:account-switch'], WLASNE: ['z kalendarza', '#4db6ac', 0, 'mdi:calendar-star'],
};
const OBECNOSC = {
  1: ['mdi:check-circle', '#66bb6a', 'obecność'], 2: ['mdi:close-circle', '#ef5350', 'nieobecność'], 3: ['mdi:minus-circle', '#42a5f5', 'nieobecność usprawiedliwiona'],
  4: ['mdi:clock-alert', '#ffa726', 'spóźnienie'], 5: ['mdi:clock-check', '#26c6da', 'spóźnienie usprawiedliwione'], 6: ['mdi:school-outline', '#ab47bc', 'nieobecność z przyczyn szkolnych'], 7: ['mdi:exit-run', '#90a4ae', 'zwolnienie'],
};
// Uwaga: żadnego overflow: auto/scroll w karcie - simple-swipe-card blokuje wtedy przesuwanie palcem.
const CSS_PLAN = `
  :host { display: block; }
  * { box-sizing: border-box; }
  .plan { color: #fff; font-family: var(--ha-font-family-body, Roboto, sans-serif); padding: 10px 14px 14px; }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .head { position: relative; display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .arrow { width: 48px; height: 48px; border-radius: 50%; background: rgba(15,22,26,.75); flex: none; display: flex; align-items: center; justify-content: center; }
  .arrow[disabled] { opacity: .25; cursor: default; }
  .mid { flex: 0 1 auto; margin: 0 auto; min-width: 0; text-align: center; padding: 5px 20px 6px; border-radius: 18px; background: rgba(15,22,26,.75); }
  .week { font-size: 22px; line-height: 28px; font-weight: 600; }
  .week small { font-size: 15px; font-weight: 400; opacity: .75; margin-left: 8px; }
  .next { font-size: 15px; line-height: 20px; color: #ffcc80; }
  .grid { display: grid; grid-template-columns: 58px repeat(5, minmax(0, 1fr)); gap: 6px; }
  .day { text-align: center; padding: 7px 4px; border-radius: 12px; background: rgba(15,22,26,.8); font-size: 16px; font-weight: 600; }
  .day span { font-weight: 400; opacity: .75; margin-left: 6px; }
  .day.today { background: #ff9800; color: #1a1a1a; }
  .day.today span { opacity: .85; }
  .time { display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 12px; background: rgba(15,22,26,.8); font-size: 16px; font-weight: 600; line-height: 19px; }
  .time small { font-size: 13px; font-weight: 400; opacity: .7; }
  .time.now { background: #ff9800; color: #1a1a1a; }
  .cell { display: flex; flex-direction: column; gap: 4px; min-height: 56px; border-radius: 12px; background: rgba(15,22,26,.28); }
  .les { position: relative; flex: 1; width: 100%; text-align: left; padding: 6px 10px 6px 14px; border-radius: 12px; overflow: hidden;
    background: linear-gradient(var(--tint), var(--tint)), #141c21; border: 1px solid rgba(255,255,255,.08); display: flex; flex-direction: column; justify-content: center; }
  .les::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; background: var(--c); }
  .name { display: flex; gap: 7px; align-items: flex-start; font-size: 16px; line-height: 20px; font-weight: 600; padding-right: 20px; overflow-wrap: anywhere; }
  .name ha-icon { --mdc-icon-size: 19px; color: var(--c); flex: none; margin-top: -1px; }
  .meta { font-size: 14px; line-height: 18px; opacity: .8; }
  .rog { position: absolute; right: 8px; top: 7px; display: flex; gap: 3px; --mdc-icon-size: 17px; }
  .rog .znak { display: none; }
  .rzad { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 6px; margin-top: 2px; }
  .tag { flex: none; padding: 0 8px; border-radius: 9px; font-size: 12px; line-height: 17px; font-weight: 700; color: #1a1a1a; background: var(--t); }
  .les.off { background: rgba(20,28,33,.75); border: 1px dashed rgba(239,83,80,.55); }
  .les.off::before { background: #616161; }
  .les.off .name, .les.off .meta { opacity: .55; }
  .les.off .name b { text-decoration: line-through; }
  .les.off .name ha-icon { color: #9e9e9e; }
  .les.now { box-shadow: 0 0 0 2px #ff9800, 0 0 18px rgba(255,152,0,.45); }
  .bar { position: absolute; left: 0; bottom: 0; height: 4px; background: #ff9800; }
  .les .full { display: none; }
  .les.open .full { display: block; }
  .les.open .short { display: none; }
  .name b { font-weight: 600; }
  .free { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 12px 8px; min-height: 120px; text-align: center; border-radius: 14px;
    background: rgba(27,94,32,.72); border: 1px solid rgba(129,199,132,.5); font-size: 16px; line-height: 21px; font-weight: 600; }
  .free ha-icon { --mdc-icon-size: 34px; color: #a5d6a7; }
  .more { display: flex; align-items: center; gap: 6px; margin-top: 10px; min-height: 40px; padding: 0 12px; border-radius: 12px; background: rgba(15,22,26,.7); font-size: 14px; }
  .head .more { position: absolute; right: 56px; top: 50%; margin: -20px 0 0; }
  .extra { margin-top: 6px; }
  .ex { border-radius: 12px; background: rgba(15,22,26,.7); padding: 8px 10px; font-size: 13px; line-height: 17px; }
  .ex div + div { margin-top: 6px; }
  .ex b { font-weight: 600; }
  .ex .x { text-decoration: line-through; opacity: .5; }
  .empty { padding: 40px; text-align: center; font-size: 18px; border-radius: 14px; background: rgba(15,22,26,.7); }
  /* laptop */
  .lap { padding: 6px 12px 10px; }
  .lap .head { margin-bottom: 6px; }
  .lap .day { padding: 5px 4px; font-size: 15px; }
  .lap .cell { min-height: 50px; }
  .lap .les { padding: 4px 8px 4px 12px; }
  .lap .name { font-size: 14.5px; line-height: 19px; gap: 5px; padding-right: 16px; } .lap .name ha-icon { --mdc-icon-size: 17px; }
  .lap .meta { font-size: 13px; line-height: 17px; }
  .lap .rzad { margin-top: 0; }
  .lap .rog { right: 6px; top: 5px; --mdc-icon-size: 15px; }
  .lap .tag { font-size: 11.5px; line-height: 16px; padding: 0 7px; }
  /* tablet: węższe kolumny */
  .mid-size { padding: 4px 8px 4px; }
  .mid-size .head { margin-bottom: 4px; }
  .mid-size .head .more { right: 48px; padding: 0 10px 0 6px; font-size: 13px; }
  .mid-size .les:not(.open) .rzad { flex-wrap: nowrap; }
  .mid-size .les:not(.open) .meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mid-size .arrow { width: 42px; height: 42px; }
  .mid-size .week { font-size: 18px; line-height: 22px; }
  .mid-size .next { font-size: 14px; line-height: 18px; }
  .mid-size .grid { grid-template-columns: 46px repeat(5, minmax(0, 1fr)); gap: 4px; }
  .mid-size .day { font-size: 14px; padding: 5px 2px; }
  .mid-size .time { font-size: 14px; line-height: 16px; } .mid-size .time small { font-size: 12px; }
  .mid-size .cell { min-height: 46px; }
  .mid-size .les { padding: 3px 4px 3px 10px; }
  /* ikona w pierwszej linii tekstu, żeby długie słowa miały całą szerokość kafelka */
  .mid-size .name { display: block; font-size: 13px; line-height: 16px; padding-right: 0; } .mid-size .name ha-icon { --mdc-icon-size: 15px; display: inline-flex; vertical-align: -3px; margin: 0 4px 0 0; }
  .mid-size .mid { padding: 3px 16px 4px; }
  .mid-size .meta { font-size: 12px; line-height: 15px; }
  .mid-size .rog { right: 4px; top: 4px; gap: 1px; --mdc-icon-size: 14px; }
  .mid-size .rog .znak { display: inline-flex; }
  .mid-size .les:not(.open) .tag { display: none; }
  .mid-size .rzad { margin-top: 1px; }
  .mid-size .tag { font-size: 11px; line-height: 14px; padding: 0 6px; }
  /* telefon: jeden dzień i zakładki */
  .tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-bottom: 8px; }
  .tabs button { min-height: 52px; border-radius: 12px; background: rgba(15,22,26,.8); font-size: 15px; font-weight: 600; line-height: 19px; }
  .tabs button span { display: block; font-size: 13px; font-weight: 400; opacity: .75; }
  .tabs button.today { box-shadow: inset 0 0 0 2px #ff9800; }
  .tabs button.sel { background: #ff9800; color: #1a1a1a; }
  .one .grid { grid-template-columns: 58px minmax(0, 1fr); }
  .one .week { font-size: 18px; line-height: 23px; } .one .week small { display: block; margin: 0; font-size: 13px; line-height: 16px; }
`;
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const zakres = (g) => { const p = String(g).split(/[-–—]/).map((t) => { const x = t.trim().split(':'); return x[0] * 60 + +x[1]; }); return { s: p[0], e: p[1] }; };
const hm = (m) => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const ikona = (n, cls) => { const i = document.createElement('ha-icon'); i.setAttribute('icon', n); if (cls) i.className = cls; return i; };
// Dyżury i konsultacje to nie lekcje: trwają godzinami i rozrywałyby siatkę.
// Własne zajęcia z kalendarza zawsze są w siatce, niezależnie od długości.
const dodatkowe = (l) => { if (l.st === 'WLASNE') return false; const z = zakres(l.g); return /dyżur|rozmowy z ucz|konsultac/i.test(l.p) || z.e - z.s > 100; };
const krotka = (p) => { const s = String(p).replace(/^koło j\. ang\. /i, '').replace(/^Zajęcia wprowadzające w zagadnienia ?: ?/i, '').replace(/ (kl\.)? ?\d[-a-z]\d?$/i, '').replace(/\.$/, '').replace(/^Zajęcia świetlicowe/i, 'Świetlica').replace(/^Zajęcia rozwijające kreatywność/i, 'Kreatywność').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
const sala = (s) => (!s ? '' : s === 'sg' ? 'sala gimn.' : /\d/.test(s) && String(s).length < 6 ? 's. ' + s : s);
const styl = (p) => PRZEDMIOTY.find((x) => x[0].test(p)) || [0, '#80cbc4', 'mdi:book-open-variant'];

class VultronPlanCard extends HTMLElement {
  setConfig(c) {
    if (!c || !c.entity) throw new Error('Entity missing');
    this._c = c; this._off = null; this._day = null; this._extra = false;
    this._base = c.entity.replace(/_(prev|curr|next)$/, '');
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
  }

  getCardSize() { return 8; }

  set hass(h) {
    this._hass = h;
    const k = [this._base + '_prev', this._base + '_curr', this._base + '_next', this._c.freq_entity, this._c.tests_entity].map((e) => h.states[e]);
    if (this._k && k.every((s, i) => s === this._k[i])) return;
    this._k = k;
    this._render();
  }

  connectedCallback() {
    // Atrybuty wolno ustawiać dopiero po podpięciu do DOM (nie w konstruktorze).
    this.setAttribute('data-version', VULTRON_CARD_VERSION);
    this._t = setInterval(() => this._render(), 30000);
    this._ro = new ResizeObserver(() => { const m = this._tryb(); if (m !== this._m) this._render(); });
    this._ro.observe(this);
    this._render();
  }

  disconnectedCallback() { clearInterval(this._t); if (this._ro) this._ro.disconnect(); }

  _tryb() { const w = this.clientWidth; return w && w < 600 ? 'one' : w < 1000 ? 'mid-size' : w < 1400 ? 'lap' : ''; }

  _auto(now) {
    const n = this._c.next_week_from, prog = n && DNI_PROG[n.day];
    if (!prog) return 0;
    const d = now.getDay() || 7;
    return d > prog || (d === prog && now.getHours() >= (n.hour || 0)) ? 1 : 0;
  }

  // Bieżąca albo najbliższa lekcja, niezależnie od oglądanego tygodnia.
  _najblizsza(lek, now) {
    const t = iso(now), m = now.getHours() * 60 + now.getMinutes();
    const l = lek.filter((x) => !dodatkowe(x) && !(STATUS[x.st] || [])[2]).map((x) => ({ x, z: zakres(x.g) }))
      .filter((o) => o.x.d > t || (o.x.d === t && o.z.e > m)).sort((a, b) => (a.x.d + a.x.g < b.x.d + b.x.g ? -1 : 1))[0];
    if (!l) return '';
    const opis = krotka(l.x.p) + (l.x.s ? ', ' + sala(l.x.s) : '');
    if (l.x.d === t && l.z.s <= m) return 'Teraz: ' + opis + ' · do ' + hm(l.z.e);
    const jutro = new Date(now); jutro.setDate(now.getDate() + 1);
    const d = new Date(l.x.d + 'T12:00');
    const kiedy = l.x.d === t ? 'dziś' : l.x.d === iso(jutro) ? 'jutro' : KIEDY[d.getDay()] + (d - now > 6 * 864e5 ? ' ' + d.getDate() + ' ' + MIES[d.getMonth()] : '');
    return 'Następna: ' + opis + ' · ' + kiedy + ' ' + hm(l.z.s);
  }

  _lekcja(l, o) {
    const s = styl(l.p), st = STATUS[l.st], z = zakres(l.g);
    const e = el('button', 'les' + (st && st[2] ? ' off' : ''));
    e.style.setProperty('--c', s[1]); e.style.setProperty('--tint', s[1] + '26');
    const n = el('div', 'name'); n.appendChild(ikona(s[2]));
    const b = el('b'); b.appendChild(el('span', 'short', krotka(l.p))); b.appendChild(el('span', 'full', l.p)); n.appendChild(b); e.appendChild(n);
    // W zajęciach z kalendarza pole n to notatka, nie nauczyciel - zostaje w całości.
    const nazwisko = l.st === 'WLASNE' ? l.n : String(l.n || '').split(' ')[0];
    const m = el('div', 'meta');
    m.appendChild(el('span', 'short', [sala(l.s), nazwisko].filter(Boolean).join(' · ')));
    m.appendChild(el('span', 'full', [l.g, sala(l.s), l.n].filter(Boolean).join(' · ')));
    const rzad = el('div', 'rzad'); rzad.appendChild(m); e.appendChild(rzad);
    const rog = el('div', 'rog'); e.appendChild(rog);
    // Etykieta stoi obok sali i nauczyciela; na tablecie (wąskie kafelki) zastępuje ją ikona w rogu.
    const tag = (txt, kol, ik) => {
      const t = el('span', 'tag', txt); t.style.setProperty('--t', kol); rzad.appendChild(t);
      if (ik) { const i = ikona(ik, 'znak'); i.style.color = kol; i.title = txt; rog.appendChild(i); }
    };
    if (st) tag(st[0], st[1], st[3]);
    o.testy.filter((t) => t.data === l.d && t.przedmiot && (l.p.toLowerCase().indexOf(t.przedmiot.toLowerCase()) === 0)).forEach((t) => tag(String(t.typ || 'sprawdzian').toLowerCase(), '#ff80ab', 'mdi:file-document-edit'));
    const f = o.freq.find((x) => x.d === l.d && zakres(x.t + '-' + x.t).s === z.s), ob = f && OBECNOSC[f.k];
    if (ob) {
      const i = ikona(ob[0], 'pres'); i.style.color = ob[1]; i.title = ob[2]; rog.appendChild(i);
      if (f.k !== 1) tag(ob[2], ob[1]);
    }
    if (l.d === o.dzis && o.min >= z.s && o.min < z.e && !(st && st[2])) {
      e.classList.add('now'); const p = el('div', 'bar'); p.style.width = (100 * (o.min - z.s)) / (z.e - z.s) + '%'; e.appendChild(p);
    }
    e.addEventListener('click', () => e.classList.toggle('open'));
    return e;
  }

  _render() {
    if (!this._hass || !this._c) return;
    const now = new Date(), dzis = iso(now), st = this._hass.states, mode = (this._m = this._tryb());
    const lista = (e, k) => (st[e] && st[e].attributes[k]) || [];
    const enc = ['_prev', '_curr', '_next'].map((x) => this._base + x);
    // Łączymy trzy tygodnie i wybieramy po datach: działa też, zanim dodatek przesunie tydzień w poniedziałek rano.
    const lek = [].concat(...enc.map((e) => lista(e, 'lekcje'))), wolne = [].concat(...enc.map((e) => lista(e, 'dni_wolne')));
    const o = { dzis, min: now.getHours() * 60 + now.getMinutes(), freq: lista(this._c.freq_entity, 'wpisy'), testy: lista(this._c.tests_entity, 'lista') };
    const auto = this._auto(now), off = this._off === null ? auto : this._off;
    const pon = new Date(now); pon.setDate(now.getDate() - ((now.getDay() + 6) % 7) + off * 7);
    const daty = DNI.map((_, i) => { const d = new Date(pon); d.setDate(pon.getDate() + i); return d; });

    const uczen = String((st[enc[1]] && st[enc[1]].attributes.friendly_name) || '').replace(/^Plan( prev| curr| next)?: /, '').split(' ')[0];

    const root = el('div', 'plan ' + mode);
    const head = el('div', 'head');
    const strz = (ic, d, txt) => { const b = el('button', 'arrow'); b.appendChild(ikona(ic)); b.title = txt; b.setAttribute('aria-label', txt); b.disabled = off + d < -1 || off + d > 1; b.addEventListener('click', () => { this._off = off + d; this._day = null; this._render(); }); return b; };
    const mid = el('div', 'mid'), a = daty[0], z = daty[4];
    const w = el('div', 'week', a.getDate() + (a.getMonth() === z.getMonth() ? '' : ' ' + MIES[a.getMonth()]) + '–' + z.getDate() + ' ' + MIES[z.getMonth()]);
    w.appendChild(el('small', '', ['poprzedni tydzień', 'ten tydzień', 'następny tydzień'][off + 1] + (uczen ? ' · ' + uczen : '')));
    mid.appendChild(w);
    const nast = this._najblizsza(lek, now); if (nast) mid.appendChild(el('div', 'next', nast));
    head.appendChild(strz('mdi:chevron-left', -1, 'Poprzedni tydzień')); head.appendChild(mid); head.appendChild(strz('mdi:chevron-right', 1, 'Następny tydzień'));
    root.appendChild(head);

    let dni = daty.map((d, i) => ({ d, i, k: iso(d) }));
    if (mode === 'one') {
      if (this._day === null) { const i = dni.findIndex((x) => x.k === dzis); this._day = i < 0 ? 0 : i; }
      const tabs = el('div', 'tabs');
      dni.forEach((x) => { const b = el('button', (x.k === dzis ? 'today ' : '') + (x.i === this._day ? 'sel' : ''), DNI_KROTKO[x.i]); b.appendChild(el('span', '', x.d.getDate() + '.' + String(x.d.getMonth() + 1).padStart(2, '0'))); b.addEventListener('click', () => { this._day = x.i; this._render(); }); tabs.appendChild(b); });
      root.appendChild(tabs);
      dni = [dni[this._day]];
    }
    const widoczne = lek.filter((l) => dni.some((x) => x.k === l.d)), zwykle = widoczne.filter((l) => !dodatkowe(l)), extra = widoczne.filter(dodatkowe);
    const sloty = [...new Set(zwykle.map((l) => l.g))].sort();
    const grid = el('div', 'grid');
    if (mode !== 'one') {
      grid.appendChild(el('div'));
      dni.forEach((x) => { const h = el('div', 'day' + (x.k === dzis ? ' today' : ''), mode === 'mid-size' ? DNI_KROTKO[x.i] : DNI[x.i]); h.appendChild(el('span', '', x.d.getDate() + '.' + String(x.d.getMonth() + 1).padStart(2, '0'))); grid.appendChild(h); });
    }
    const r0 = mode === 'one' ? 1 : 2, ile = Math.max(sloty.length, 1);
    sloty.forEach((g, r) => {
      const c = zakres(g), t = el('div', 'time' + (dni.some((x) => x.k === dzis) && o.min >= c.s && o.min < c.e ? ' now' : ''), hm(c.s));
      t.appendChild(el('small', '', hm(c.e))); t.style.gridRow = r + r0; t.style.gridColumn = 1; grid.appendChild(t);
    });
    dni.forEach((x, i) => {
      const f = wolne.find((q) => q.d === x.k);
      if (f) { const b = el('div', 'free'); b.appendChild(ikona(/świąt|narodz|wigil/i.test(f.n) ? 'mdi:pine-tree' : 'mdi:party-popper')); b.appendChild(el('div', '', f.n)); b.style.gridColumn = i + 2; b.style.gridRow = r0 + ' / span ' + ile; grid.appendChild(b); return; }
      sloty.forEach((g, r) => { const c = el('div', 'cell'); c.style.gridColumn = i + 2; c.style.gridRow = r + r0; zwykle.filter((l) => l.d === x.k && l.g === g).forEach((l) => c.appendChild(this._lekcja(l, o))); grid.appendChild(c); });
    });
    if (sloty.length || dni.some((x) => wolne.some((q) => q.d === x.k))) root.appendChild(grid);
    else root.appendChild(el('div', 'empty', lek.length ? 'Brak lekcji' : 'Brak danych planu z dodatku Vultron'));

    if (extra.length) {
      const b = el('button', 'more'); b.appendChild(ikona(this._extra ? 'mdi:chevron-up' : 'mdi:chevron-down')); b.appendChild(document.createTextNode((mode === 'one' ? 'Dyżury i konsultacje (' : 'Dyżury (') + extra.length + ')'));
      b.addEventListener('click', () => { this._extra = !this._extra; this._render(); }); b.title = 'Dyżury i konsultacje'; if (mode === 'one') root.appendChild(b); else head.insertBefore(b, head.lastChild);
      if (this._extra) {
        const g = el('div', 'grid extra'); g.appendChild(el('div'));
        dni.forEach((x) => { const c = el('div', 'ex'); extra.filter((l) => l.d === x.k).sort((p, q) => (p.g < q.g ? -1 : 1)).forEach((l) => { const q = el('div', (STATUS[l.st] || [])[2] ? 'x' : ''); q.appendChild(el('b', '', l.g.replace('-', '–'))); q.appendChild(document.createTextNode(' ' + krotka(l.p) + ', ' + sala(l.s) + ', ' + l.n)); c.appendChild(q); }); if (!c.firstChild) c.textContent = '–'; g.appendChild(c); });
        root.appendChild(g);
      }
    }
    const css = document.createElement('style'); css.textContent = CSS_PLAN;
    this.shadowRoot.replaceChildren(css, root);
  }
}
customElements.define("vultron-card", VultronPlanCard);

console.info(`vultron-card ${VULTRON_CARD_VERSION}`);
