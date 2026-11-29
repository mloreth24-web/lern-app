'use strict';
/* =========================================================
   Lern-App – das "Gehirn" der App
   Ablauf: Fragen laden → Thema wählen → Stufe wählen →
           Quiz spielen → Ergebnis anzeigen
   ========================================================= */

// ---------- Einstellungen (darfst du gern ändern) ----------
const FRAGEN_PRO_RUNDE = 10;
const PUNKTE_PRO_STUFE = { 1: 10, 2: 20, 3: 30 };
const BONUS_PRO_SERIE = 5;      // ab 3 richtigen Antworten in Folge gibt es Bonus
const MAX_BONUS = 25;
const TIPP_FAKTOR = 0.5;        // mit Tipp gibt es halbe Punkte (1 = Tipps kosten nichts)
const SPEICHER_SCHLUESSEL = 'lernapp-spielstand-v1';

// Lernplan
const TAGESZIEL = 10;           // Aufgaben pro Tag
const ANTEIL_UEBEN = 0.6;       // so viele Tagesaufgaben kommen aus "noch üben" / "fast"
const VERLAUF_LAENGE = 20;      // Themen-Stand = die letzten 20 Antworten pro Thema
const MIN_ANTWORTEN = 5;        // erst ab 5 Antworten gibt es eine Einschätzung
const STATUS = {
  sitzt: { text: 'sitzt', icon: '✅', klasse: 'sitzt' },
  fast:  { text: 'fast',  icon: '🟡', klasse: 'fast' },
  ueben: { text: 'noch üben', icon: '🔴', klasse: 'ueben' },
  neu:   { text: 'neu', icon: '✨', klasse: 'neu' },
};

const STUFEN = [
  { wert: 1, name: 'Leicht', sterne: '⭐' },
  { wert: 2, name: 'Mittel', sterne: '⭐⭐' },
  { wert: 3, name: 'Schwer', sterne: '⭐⭐⭐' },
];
const LOB = ['Super!', 'Richtig!', 'Klasse!', 'Stark!', 'Genau!', 'Perfekt!', 'Spitze!'];
const TROST = ['Leider nicht ganz.', 'Knapp daneben.', 'Nicht schlimm – so lernt man!'];

const app = document.getElementById('app');
let faecher = [];          // alles aus data/faecher.json + die Fragen
let runde = null;          // die gerade laufende Quiz-Runde
let spielstand = ladeSpielstand();

// =========================================================
// 1. Speichern im Browser (localStorage)
// =========================================================
function ladeSpielstand() {
  try {
    const s = JSON.parse(localStorage.getItem(SPEICHER_SCHLUESSEL));
    if (s && s.themen) return s;
  } catch (e) { /* kaputter Speicher → neu anfangen */ }
  return { gesamtPunkte: 0, themen: {} };
}

function speichere() {
  try { localStorage.setItem(SPEICHER_SCHLUESSEL, JSON.stringify(spielstand)); }
  catch (e) { /* z. B. privater Modus – dann eben ohne Speichern */ }
}

function themenStand(thema) {
  if (!spielstand.themen[thema.schluessel]) {
    spielstand.themen[thema.schluessel] = { highscore: 0, gemeistert: [], runden: 0 };
  }
  return spielstand.themen[thema.schluessel];
}

// Jede Frage braucht eine eindeutige Kennung, damit wir uns merken,
// welche schon richtig beantwortet wurden. Ohne "id" nehmen wir den Fragetext.
const frageId = f => f.id || f.frage;

function gemeistertAnzahl(thema) {
  const st = spielstand.themen[thema.schluessel];
  if (!st) return 0;
  return thema.fragen.filter(f => st.gemeistert.includes(frageId(f))).length;
}

// ---------- Lernplan: Datum, Tagesziel, Serie, Themen-Stand ----------
// Alles liegt nur im Spielstand auf dem Gerät (localStorage).
const zwei = n => String(n).padStart(2, '0');
const datumText = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const heute = () => datumText(new Date());
const alsDatum = text => { const [j, m, t] = text.split('-').map(Number); return new Date(j, m - 1, t); };
const gueltigesDatum = text => /^\d{4}-\d{2}-\d{2}$/.test(text || '') && !isNaN(alsDatum(text));

function tageBis(text) {
  const [j1, m1, t1] = heute().split('-').map(Number);
  const [j2, m2, t2] = text.split('-').map(Number);
  return Math.round((Date.UTC(j2, m2 - 1, t2) - Date.UTC(j1, m1 - 1, t1)) / 86400000);
}

function tagDavor(text) {
  const d = alsDatum(text);
  d.setDate(d.getDate() - 1);
  return datumText(d);
}

const schoenesDatum = text => alsDatum(text).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const aufgabenAm = tag => (spielstand.tage && spielstand.tage[tag]) || 0;

// Wie viele Tage am Stück wurde das Tagesziel geschafft?
// Heute zählt mit, sobald es geschafft ist – sonst zählt die Serie bis gestern.
function tagesSerie() {
  let tag = aufgabenAm(heute()) >= TAGESZIEL ? heute() : tagDavor(heute());
  let serie = 0;
  while (aufgabenAm(tag) >= TAGESZIEL) { serie++; tag = tagDavor(tag); }
  return serie;
}

// Jede beantwortete Frage zählt fürs Tagesziel und für den Themen-Stand.
// Rückgabe: true, wenn genau mit dieser Antwort das Tagesziel erreicht wurde.
function zaehleAntwort(thema, richtig) {
  spielstand.tage = spielstand.tage || {};
  spielstand.verlauf = spielstand.verlauf || {};
  const tag = heute();
  spielstand.tage[tag] = aufgabenAm(tag) + 1;
  // Alte Tage (älter als 100 Tage) aufräumen, damit der Speicher klein bleibt
  for (const t of Object.keys(spielstand.tage)) {
    if (tageBis(t) < -100) delete spielstand.tage[t];
  }
  const liste = spielstand.verlauf[thema.schluessel] || [];
  liste.push(richtig ? 1 : 0);
  spielstand.verlauf[thema.schluessel] = liste.slice(-VERLAUF_LAENGE);
  return spielstand.tage[tag] === TAGESZIEL;
}

function themaStatus(thema) {
  const liste = (spielstand.verlauf && spielstand.verlauf[thema.schluessel]) || [];
  if (liste.length < MIN_ANTWORTEN) return { ...STATUS.neu, art: 'neu', prozent: null, anzahl: liste.length };
  const prozent = Math.round(liste.reduce((a, b) => a + b, 0) / liste.length * 100);
  const art = prozent > 80 ? 'sitzt' : prozent >= 50 ? 'fast' : 'ueben';
  return { ...STATUS[art], art, prozent, anzahl: liste.length };
}

// Der Lernplan (Countdown, Tagesmission) gehört zum Fach Mathe
const LERNPLAN_FACH = 'mathe';
function alleThemen() {
  return faecher.filter(fach => fach.id === LERNPLAN_FACH)
    .flatMap(fach => fach.themen || []).filter(t => t.fragen && t.fragen.length);
}

// ---------- Smarte Auswahl der Tagesaufgaben ----------
// ca. 60 % aus Themen mit "noch üben" oder "fast", der Rest aus den anderen Themen.
// Die Schwierigkeit passt sich an: wer noch übt, bekommt eher leichte Fragen.
const STUFEN_FUER = { ueben: [1, 2], fast: [2, 3], sitzt: [3, 2], neu: [1, 2] };

function zieheFragen(themen, anzahl, schonDrin) {
  const ergebnis = [];
  const reihe = mische(themen);
  let versuche = 0;
  while (ergebnis.length < anzahl && reihe.length && versuche < anzahl * reihe.length * 3) {
    const thema = reihe[versuche % reihe.length];
    versuche++;
    const gemeistert = (spielstand.themen[thema.schluessel] || { gemeistert: [] }).gemeistert;
    const frei = thema.fragen.filter(f => !schonDrin.has(frageId(f)));
    if (!frei.length) continue;
    const stufen = STUFEN_FUER[themaStatus(thema).art];
    // Reihenfolge der Wünsche: passende Stufe & noch nicht gemeistert → passende Stufe → irgendeine
    const kandidaten =
      [f => stufen.includes(f.stufe) && !gemeistert.includes(frageId(f)), f => stufen.includes(f.stufe), () => true]
        .map(bedingung => frei.filter(bedingung)).find(l => l.length);
    const frage = zufall(kandidaten);
    schonDrin.add(frageId(frage));
    ergebnis.push({ frage, thema });
  }
  return ergebnis;
}

function tagesAuswahl() {
  const themen = alleThemen();
  const ueben = themen.filter(t => ['ueben', 'fast'].includes(themaStatus(t).art));
  const neu = themen.filter(t => themaStatus(t).art === 'neu');
  // Gibt es (noch) keine Schwachstellen, nehmen wir die Themen ohne Einschätzung
  const schwerpunkt = ueben.length ? ueben : neu.length ? neu : themen;
  const andere = themen.filter(t => !schwerpunkt.includes(t));
  const schonDrin = new Set();
  const anzahlSchwerpunkt = Math.round(TAGESZIEL * ANTEIL_UEBEN);
  const auswahl = zieheFragen(schwerpunkt, anzahlSchwerpunkt, schonDrin);
  auswahl.push(...zieheFragen(andere.length ? andere : themen, TAGESZIEL - auswahl.length, schonDrin));
  if (auswahl.length < TAGESZIEL) auswahl.push(...zieheFragen(themen, TAGESZIEL - auswahl.length, schonDrin));
  return mische(auswahl);
}

// =========================================================
// 2. Fragen laden
// =========================================================
async function ladeJson(pfad) {
  // Datenschutz: nur Dateien aus dem eigenen App-Ordner laden, nie von fremden Servern
  const adresse = new URL(pfad, location.href);
  if (adresse.origin !== location.origin) {
    throw new Error('Nur Dateien aus dem App-Ordner sind erlaubt (z. B. "data/mathe/thema.json"), keine Internet-Adressen.');
  }
  const antwort = await fetch(adresse, { cache: 'no-cache', credentials: 'omit' });
  if (!antwort.ok) throw new Error('Datei nicht gefunden (Fehler ' + antwort.status + ').');
  const text = await antwort.text();
  try { return JSON.parse(text); }
  catch (e) { throw new Error('Tippfehler in der JSON-Datei: ' + e.message); }
}

// Prüft jede Frage. Fehlerhafte Fragen werden übersprungen und gemeldet.
function pruefeFragen(liste, thema) {
  thema.warnungen = [];
  return liste.filter((f, i) => {
    let problem = null;
    if (!f || typeof f.frage !== 'string') problem = 'Es fehlt "frage".';
    else if (![1, 2, 3].includes(f.stufe)) problem = '"stufe" muss 1, 2 oder 3 sein.';
    else if (f.typ === 'auswahl') {
      if (!Array.isArray(f.optionen) || f.optionen.length < 2) {
        problem = 'Bei "auswahl" braucht es mindestens 2 "optionen".';
      } else if (!f.optionen.map(String).includes(String(f.antwort))) {
        problem = '"antwort" muss genau so geschrieben sein wie eine der "optionen".';
      }
    } else if (f.typ === 'eingabe') {
      if (f.antwort === undefined || f.antwort === '' ||
          (Array.isArray(f.antwort) && f.antwort.length === 0)) problem = 'Es fehlt "antwort".';
    } else {
      problem = '"typ" muss "auswahl" oder "eingabe" sein.';
    }
    const name = 'Frage ' + (i + 1) + (f && f.id ? ' (' + f.id + ')' : '');
    if (problem) {
      thema.warnungen.push(name + ' – übersprungen: ' + problem);
      return false;
    }
    // Kleinere Hinweise: Frage wird trotzdem benutzt
    if (f.schritte !== undefined && !Array.isArray(f.schritte)) {
      thema.warnungen.push(name + ': "schritte" muss eine Liste sein: ["Schritt 1", "Schritt 2"].');
    }
    if (f.typ === 'auswahl' && f.fehlerJeAntwort) {
      for (const k of Object.keys(f.fehlerJeAntwort)) {
        if (!f.optionen.map(String).includes(k)) {
          thema.warnungen.push(name + ': In "fehlerJeAntwort" passt "' + k + '" zu keiner Option.');
        }
      }
    }
    return true;
  });
}

async function start() {
  try {
    const index = await ladeJson('data/faecher.json');
    faecher = index.faecher || [];
  } catch (e) {
    app.innerHTML = `<div class="karte"><h1>Oh nein 😕</h1>
      <div class="hinweis fehler"><strong>data/faecher.json</strong><br>${esc(e.message)}</div></div>`;
    return;
  }

  // Alle Themen-Dateien gleichzeitig laden
  const ladeAuftraege = [];
  for (const fach of faecher) {
    for (const thema of fach.themen || []) {
      thema.schluessel = fach.id + '/' + thema.id;
      thema.fachName = fach.name;
      ladeAuftraege.push(
        ladeJson(thema.datei)
          .then(daten => {
            // "art" in der Datei: "quiz" (Standard), "karten" (Karteikarten) oder "schreiben" (Schreibtrainer)
            thema.art = daten.art || 'quiz';
            if (thema.art === 'quiz') {
              thema.fragen = pruefeFragen(daten.fragen || [], thema);
            } else {
              thema.daten = daten;
              thema.fragen = [];
              thema.warnungen = [];
            }
          })
          .catch(e => { thema.fehler = e.message; thema.fragen = []; thema.warnungen = []; })
      );
    }
  }
  await Promise.all(ladeAuftraege);
  zeigeStart();
}

function findeThema(schluessel) {
  for (const fach of faecher) {
    for (const thema of fach.themen || []) if (thema.schluessel === schluessel) return thema;
  }
  return null;
}

// =========================================================
// 3. Hilfsfunktionen
// =========================================================
function esc(text) {
  return String(text).replace(/[&<>"']/g, z =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
}

// Macht aus "x^2" ein schönes x² und aus "2^{-3}" ein 2⁻³.
function mathe(text) {
  return esc(text)
    .replace(/\^\{([^}]*)\}/g, '<sup>$1</sup>')
    .replace(/\^(-?\d+(?:[.,]\d+)?|-?[a-zA-Z])/g, '<sup>$1</sup>')
    .replace(/\n/g, '<br>');
}

function mische(liste) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const zufall = liste => liste[Math.floor(Math.random() * liste.length)];

function zeige(html) {
  app.innerHTML = html;
  window.scrollTo(0, 0);
}

function beiKlick(selektor, aktion) {
  app.querySelectorAll(selektor).forEach(el => el.addEventListener('click', () => aktion(el)));
}

// Eingaben vergleichen: "0,5" = "0.5" = "1/2" = "x = 0,5"
function normalisiere(s) {
  return String(s).toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[−–]/g, '-')
    .replace(/,/g, '.')
    .replace(/^([a-z]|[a-z]\([a-z]\))=/, '');   // "x=" oder "f(x)=" vorne weglassen
}

function alsZahl(s) {
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const bruch = s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if (bruch && parseFloat(bruch[2]) !== 0) return parseFloat(bruch[1]) / parseFloat(bruch[2]);
  return null;
}

function eingabeRichtig(eingabe, antwort) {
  const erlaubt = (Array.isArray(antwort) ? antwort : [antwort]).map(normalisiere);
  const e = normalisiere(eingabe);
  if (erlaubt.includes(e)) return true;
  const zahl = alsZahl(e);
  if (zahl === null) return false;
  return erlaubt.some(a => { const z = alsZahl(a); return z !== null && Math.abs(z - zahl) < 1e-9; });
}

// =========================================================
// 4. Begrüßung
//    Der Name wird nur auf dem Gerät gespeichert (localStorage),
//    er steht nirgends im Code und landet nie auf GitHub.
// =========================================================
const SPRUECHE = [
  'Bock auf ’ne Runde? 🔥',
  'Mathe-Mode: an. 😎',
  'Kurze Runde, großer Effekt. 💪',
  'Heute schon Punkte gesammelt? 👀',
  'Du packst das. Easy. ✨',
  'Der Highscore wartet auf dich. 🏆',
  'Zehn Fragen. Du schaffst das. 🚀',
];

const name = () => (spielstand.name || '').trim();
// "Stark{, Marla}!" → mit Name: "Stark, Marla!", ohne Name: "Stark!"
const mitName = (text, trenner = ', ') => text.replace('{name}', name() ? trenner + esc(name()) : '');

function begruessung() {
  const stunde = new Date().getHours();
  if (stunde >= 5 && stunde < 10) return { titel: mitName('Morgen{name} ☀️'), text: 'Kurz was lernen, bevor’s losgeht?' };
  if (stunde >= 22 || stunde < 5) return { titel: mitName('Noch wach{name}? 🌙'), text: 'Eine Runde geht noch – dann ab ins Bett.' };
  return { titel: mitName('Hey{name} 👋'), text: zufall(SPRUECHE) };
}

function zeigeNamensfrage() {
  zeige(`
    <div class="karte willkommen">
      <div class="gross-icon">👋</div>
      <h1>Hey, willkommen!</h1>
      <p>Wie heißt du? Dann weiß die App, wen sie anfeuern soll.</p>
      <form id="namensform" autocomplete="off">
        <input class="eingabe" id="namensfeld" type="text" maxlength="20" placeholder="Dein Vorname"
               autocapitalize="words" autocorrect="off" spellcheck="false" aria-label="Dein Vorname" value="${esc(name())}">
        <div style="height:14px"></div>
        <button class="haupt" type="submit">Los geht’s 🚀</button>
      </form>
      <button class="link-knopf" id="ohne-name">Lieber ohne Namen</button>
      <p class="klein">🔒 Dein Name bleibt nur auf diesem Gerät.</p>
    </div>`);
  app.querySelector('#namensform').addEventListener('submit', e => {
    e.preventDefault();
    spielstand.name = app.querySelector('#namensfeld').value.trim().slice(0, 20);
    spielstand.nameGefragt = true;
    speichere();
    zeigeStart();
  });
  beiKlick('#ohne-name', () => {
    spielstand.name = '';
    spielstand.nameGefragt = true;
    speichere();
    zeigeStart();
  });
}

// =========================================================
// 5. Startbildschirm
// =========================================================
function zeigeStart() {
  runde = null;
  if (!spielstand.nameGefragt) { zeigeNamensfrage(); return; }
  if (!spielstand.arbeitGefragt) { zeigeArbeitFrage(true); return; }
  const hallo = begruessung();
  let html = `
    <header class="kopf">
      <div><h1>${hallo.titel}</h1><p>${hallo.text}</p></div>
      <div class="kopf-rechts">
        <div class="punkte-badge" title="Gesamtpunkte">🏆 ${spielstand.gesamtPunkte}</div>
        <button class="zahnrad" id="einstellungen" aria-label="Einstellungen">⚙️</button>
      </div>
    </header>
    ${countdownsHtml()}
    ${tageszielHtml()}`;

  for (const fach of faecher) {
    html += `<section class="fach"><h2>${esc(fach.icon || '📚')} ${esc(fach.name)} <small class="leise">· Themen-Stand</small></h2><div class="themen">`;
    for (const thema of fach.themen || []) {
      if (thema.art === 'karten' || thema.art === 'schreiben') { html += sonderKarteHtml(thema, fach); continue; }
      const st = spielstand.themen[thema.schluessel] || { highscore: 0 };
      const gesamt = thema.fragen.length;
      const geschafft = gemeistertAnzahl(thema);
      const prozent = gesamt ? Math.round(geschafft / gesamt * 100) : 0;
      const stand = themaStatus(thema);
      const standText = stand.art === 'neu'
        ? `${stand.icon} neu`
        : `${stand.icon} ${stand.text} · ${stand.prozent} %`;
      const meta = thema.fehler
        ? '⚠️ Datei hat einen Fehler – tippen für Details'
        : `${geschafft} / ${gesamt} gemeistert · Highscore ${st.highscore}`;
      html += `
        <button class="thema-karte" data-thema="${esc(thema.schluessel)}" style="--farbe:${esc(thema.farbe || fach.farbe || '#6c5ce7')}">
          <div class="thema-oben">
            <div class="thema-icon">${esc(thema.icon || '📘')}</div>
            <div class="thema-text">
              <div class="thema-name">${mathe(thema.name)}</div>
              <div class="thema-meta">${meta}</div>
              <span class="status-chip ${stand.klasse}" title="${stand.art === 'neu'
                ? `Noch zu wenig Antworten für eine Einschätzung (${stand.anzahl}/${MIN_ANTWORTEN})`
                : `Aus den letzten ${stand.anzahl} Antworten`}">${standText}</span>
            </div>
          </div>
          <div class="balken"><div style="width:${prozent}%"></div></div>
        </button>`;
    }
    html += `</div></section>`;
  }
  html += `<p class="legende">✅ sitzt = über 80 % · 🟡 fast = 50–80 % · 🔴 noch üben = unter 50 %<br>
    (aus den letzten ${VERLAUF_LAENGE} Antworten pro Thema)</p>`;
  zeige(html);

  beiKlick('.thema-karte', el => {
    const thema = findeThema(el.dataset.thema);
    if (thema.art === 'karten') zeigeKarten(thema);
    else if (thema.art === 'schreiben') zeigeSchreibListe(thema);
    else zeigeStufenwahl(thema);
  });
  beiKlick('#einstellungen', zeigeEinstellungen);
  beiKlick('.datum-eintragen', el => zeigeArbeitFrage(false, el.dataset.fach));
  beiKlick('#mission', starteTagesmission);
}

// Themenkarte für Karteikarten und Schreibtrainer
function sonderKarteHtml(thema, fach) {
  let meta, prozent;
  if (thema.fehler) {
    meta = '⚠️ Datei hat einen Fehler'; prozent = 0;
  } else if (thema.art === 'karten') {
    const alle = thema.daten.karten || [];
    const gewusst = kartenGewusst(thema).filter(id => alle.some(k => k.id === id)).length;
    meta = `🃏 Karteikarten · ${gewusst} / ${alle.length} gewusst`;
    prozent = alle.length ? Math.round(gewusst / alle.length * 100) : 0;
  } else {
    const aufgaben = thema.daten.aufgaben || [];
    const fertig = aufgaben.filter(a => aufgabeFertig(thema, a)).length;
    meta = `✍️ Schreibtrainer · ${fertig} / ${aufgaben.length} Aufgaben erledigt`;
    prozent = aufgaben.length ? Math.round(fertig / aufgaben.length * 100) : 0;
  }
  return `
    <button class="thema-karte" data-thema="${esc(thema.schluessel)}" style="--farbe:${esc(thema.farbe || fach.farbe || '#6c5ce7')}">
      <div class="thema-oben">
        <div class="thema-icon">${esc(thema.icon || '📘')}</div>
        <div class="thema-text">
          <div class="thema-name">${esc(thema.name)}</div>
          <div class="thema-meta">${meta}</div>
        </div>
      </div>
      <div class="balken"><div style="width:${prozent}%"></div></div>
    </button>`;
}

// ---------- Countdowns bis zu den Klassenarbeiten ----------
// Jedes Fach hat sein eigenes Datum. Mathe steht aus alten Versionen unter "arbeit".
const ARBEITEN = [
  { fach: 'mathe',    feld: 'arbeit',         name: 'Mathe-Arbeit',
    aufwaermen: 'Kurz aufwärmen? Eine Tagesmission geht immer.' },
  { fach: 'englisch', feld: 'arbeitEnglisch', name: 'Englisch-Arbeit',
    aufwaermen: 'Kurz aufwärmen? Vokabelkarten oder ein Kapitel-Quiz gehen immer.' }
];
const arbeitInfo = fach => ARBEITEN.find(a => a.fach === fach) || ARBEITEN[0];

function countdownsHtml() {
  // Nur Fächer, die es in faecher.json auch gibt
  const liste = ARBEITEN.filter(a => faecher.some(f => f.id === a.fach));
  return `<div class="countdown-reihe">${liste.map(countdownHtml).join('')}</div>`;
}

function countdownHtml(arbeit) {
  const datum = spielstand[arbeit.feld];
  const klasse = `countdown fach-${arbeit.fach}`;
  if (!gueltigesDatum(datum)) {
    return `<div class="${klasse} leer">
        <div class="countdown-klein">📅 Wann ist die nächste ${arbeit.name}?</div>
        <button class="zweit datum-eintragen" data-fach="${arbeit.fach}">Datum eintragen</button>
      </div>`;
  }
  const tage = tageBis(datum);
  if (tage < 0) {
    return `<div class="${klasse} vorbei">
        <div class="countdown-gross">${arbeit.name} geschafft! 🙌</div>
        <div class="countdown-klein">Wann ist die nächste? Dann planen wir wieder.</div>
        <button class="zweit datum-eintragen" data-fach="${arbeit.fach}">Neues Datum eintragen</button>
      </div>`;
  }
  if (tage === 0) {
    return `<div class="${klasse} heute">
        <div class="countdown-klein"><strong>${arbeit.name}</strong></div>
        <div class="countdown-gross">Heute ist es so weit – du schaffst das! 💪</div>
        <div class="countdown-klein">${arbeit.aufwaermen}</div>
      </div>`;
  }
  const spruch = tage === 1 ? 'Morgen ist es so weit. Du bist vorbereitet! 🍀'
    : tage <= 3 ? 'Endspurt! Jetzt die Wackelkandidaten festigen. 🎯'
    : tage <= 7 ? 'Noch eine Woche – jeden Tag ein bisschen. 🔥'
    : 'Genug Zeit, entspannt Stück für Stück. 😎';
  return `<div class="${klasse}">
      <div class="countdown-zeile">Noch <span class="countdown-zahl">${tage}</span> ${tage === 1 ? 'Tag' : 'Tage'}</div>
      <div class="countdown-gross">bis zur ${arbeit.name}</div>
      <div class="countdown-klein">${esc(schoenesDatum(datum))} · ${spruch}</div>
    </div>`;
}

// ---------- Tagesziel mit Fortschrittsbalken und Serie ----------
function tageszielHtml() {
  const anzahl = aufgabenAm(heute());
  const geschafft = anzahl >= TAGESZIEL;
  const serie = tagesSerie();
  const prozent = Math.min(100, anzahl / TAGESZIEL * 100);
  const serieText = serie > 0
    ? `🔥 ${serie} ${serie === 1 ? 'Tag' : 'Tage'} am Stück`
    : '🔥 Starte deine Serie!';
  const status = geschafft
    ? `<strong>✅ Für heute geschafft!</strong>${anzahl > TAGESZIEL ? ` <span class="bonus-chip">+${anzahl - TAGESZIEL} Bonus</span>` : ''}`
    : `<strong>${anzahl} von ${TAGESZIEL}</strong> Aufgaben heute`;
  return `<div class="karte tagesziel ${geschafft ? 'geschafft' : ''}">
      <div class="tagesziel-kopf">
        <h2>🎯 Tagesziel</h2>
        <span class="serie-chip">${serieText}</span>
      </div>
      <div class="ziel-balken"><div style="width:${prozent}%"></div></div>
      <p class="ziel-text">${status}</p>
      <button class="haupt" id="mission">${geschafft ? 'Weiterüben – zählt als Bonus ✨' : anzahl ? 'Tagesmission weitermachen 🚀' : 'Tagesmission starten 🚀'}</button>
      <p class="ziel-hinweis">10 Aufgaben, zu ca. 60 % aus deinen „noch üben“- und „fast“-Themen.</p>
    </div>`;
}

// ---------- Datum einer Klassenarbeit eintragen ----------
function zeigeArbeitFrage(ersterStart, fach = 'mathe', zurueck = zeigeStart) {
  const arbeit = arbeitInfo(fach);
  const alt = spielstand[arbeit.feld];
  const wert = gueltigesDatum(alt) && tageBis(alt) >= 0 ? alt : '';
  const text = arbeit.fach === 'mathe'
    ? 'Dann zählt die App die Tage runter und plant jeden Tag 10 Aufgaben für dich.'
    : 'Dann zählt die App die Tage runter – und du siehst immer, wie viel Zeit noch bleibt.';
  zeige(`
    ${ersterStart ? '' : '<header class="leiste"><button class="zurueck">‹ Zurück</button></header>'}
    <div class="karte willkommen">
      <div class="gross-icon">${arbeit.fach === 'englisch' ? '🇬🇧' : '📅'}</div>
      <h1>Wann ist die nächste ${arbeit.name}?</h1>
      <p>${text}</p>
      <form id="datumsform" autocomplete="off">
        <input class="eingabe datum" id="datumsfeld" type="date" min="${heute()}" value="${wert}" aria-label="Datum der ${arbeit.name}" required>
        <p class="fehlermeldung" id="datumsfehler" hidden>Bitte ein Datum ab heute auswählen.</p>
        <div style="height:14px"></div>
        <button class="haupt" type="submit">Speichern ✅</button>
      </form>
      ${ersterStart ? '<button class="link-knopf" id="spaeter">Weiß ich noch nicht</button>' : ''}
      <p class="klein">🔒 Das Datum bleibt nur auf diesem Gerät.</p>
    </div>`);
  const fertig = () => { spielstand.arbeitGefragt = true; speichere(); zurueck(); };
  app.querySelector('#datumsform').addEventListener('submit', e => {
    e.preventDefault();
    const datum = app.querySelector('#datumsfeld').value;
    if (!gueltigesDatum(datum) || tageBis(datum) < 0) {
      app.querySelector('#datumsfehler').hidden = false;
      return;
    }
    spielstand[arbeit.feld] = datum;
    fertig();
  });
  beiKlick('#spaeter', fertig);
  beiKlick('.zurueck', zurueck);
}

// ---------- Einstellungen (Zahnrad) ----------
function zeigeEinstellungen() {
  const arbeiten = ARBEITEN.filter(a => faecher.some(f => f.id === a.fach)).map(a => {
    const datum = gueltigesDatum(spielstand[a.feld]) ? spielstand[a.feld] : '';
    return `
      <div class="einstellung">
        <div><strong>📅 ${a.name}</strong><span>${datum ? esc(schoenesDatum(datum)) : 'noch kein Datum'}</span></div>
        <button class="zweit klein-knopf datum-eintragen" data-fach="${a.fach}">${datum ? 'Ändern' : 'Eintragen'}</button>
      </div>
      ${datum ? `<button class="link-knopf datum-loeschen" data-fach="${a.fach}">Datum entfernen</button>` : ''}`;
  }).join('');
  zeige(`
    <header class="leiste"><button class="zurueck">‹ Übersicht</button></header>
    <div class="karte">
      <h1>⚙️ Einstellungen</h1>
      ${arbeiten}
      <div class="einstellung">
        <div><strong>👋 Name</strong><span>${name() ? esc(name()) : 'ohne Namen'}</span></div>
        <button class="zweit klein-knopf" id="name-aendern">Ändern</button>
      </div>
      <div class="einstellung">
        <div><strong>🧹 Fortschritt</strong><span>Punkte, Highscores, Tagesziele, Themen-Stand, Karteikarten und eigene Texte löschen</span></div>
        <button class="zweit klein-knopf gefahr" id="zuruecksetzen">Löschen</button>
      </div>
      <p class="klein datenschutz">🔒 Alles – Name, Datum, Punkte, Fortschritt – wird nur auf diesem Gerät gespeichert. Nichts wird ins Internet geschickt.</p>
    </div>`);
  beiKlick('.zurueck', zeigeStart);
  beiKlick('.datum-eintragen', el => zeigeArbeitFrage(false, el.dataset.fach, zeigeEinstellungen));
  beiKlick('.datum-loeschen', el => {
    delete spielstand[arbeitInfo(el.dataset.fach).feld];
    speichere(); zeigeEinstellungen();
  });
  beiKlick('#name-aendern', zeigeNamensfrage);
  beiKlick('#zuruecksetzen', () => {
    if (confirm('Wirklich alle Punkte, Highscores, Tagesziele, den Themen-Stand, Karteikarten und deine eigenen Texte löschen?')) {
      // Name und die Daten der Klassenarbeiten bleiben erhalten
      const { name: n, nameGefragt, arbeit, arbeitEnglisch, arbeitGefragt } = spielstand;
      spielstand = { gesamtPunkte: 0, themen: {}, name: n, nameGefragt, arbeit, arbeitEnglisch, arbeitGefragt };
      speichere();
      zeigeStart();
    }
  });
}

// =========================================================
// 5. Schwierigkeit wählen
// =========================================================
function zeigeStufenwahl(thema) {
  const st = spielstand.themen[thema.schluessel] || { highscore: 0, runden: 0 };
  const anzahl = stufe => thema.fragen.filter(f => stufe === 0 || f.stufe === stufe).length;

  let html = `
    <header class="leiste"><button class="zurueck">‹ Übersicht</button></header>
    <div class="karte">
      <div class="thema-titel">
        <div class="gross-icon">${esc(thema.icon || '📘')}</div>
        <h1>${mathe(thema.name)}</h1>
      </div>
      <div class="statistik">
        <div><strong>${st.highscore}</strong><span>Highscore</span></div>
        <div><strong>${gemeistertAnzahl(thema)}/${thema.fragen.length}</strong><span>gemeistert</span></div>
        <div><strong>${st.runden}</strong><span>Runden</span></div>
      </div>`;

  if (thema.fehler) {
    html += `<div class="hinweis fehler"><strong>Problem mit ${esc(thema.datei)}:</strong><br>${esc(thema.fehler)}</div>`;
  }
  if (thema.warnungen && thema.warnungen.length) {
    html += `<div class="hinweis warnung"><strong>Hinweise zu ${esc(thema.datei)}:</strong>
      <ul>${thema.warnungen.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
  }

  html += `<div class="stufen">`;
  for (const s of STUFEN) {
    html += `<button class="stufe-knopf" data-stufe="${s.wert}" ${anzahl(s.wert) ? '' : 'disabled'}>
      <span>${s.sterne} ${s.name}</span><small>${anzahl(s.wert)} Fragen</small></button>`;
  }
  html += `<button class="stufe-knopf gemischt" data-stufe="0" ${anzahl(0) ? '' : 'disabled'}>
      <span>🎲 Gemischt</span><small>${anzahl(0)} Fragen</small></button>
    </div></div>`;
  zeige(html);

  beiKlick('.zurueck', zeigeStart);
  beiKlick('.stufe-knopf', el => starteRunde(thema, Number(el.dataset.stufe)));
}

// =========================================================
// 6. Das Quiz
// =========================================================
function starteRunde(thema, stufe) {
  const auswahl = thema.fragen.filter(f => stufe === 0 || f.stufe === stufe);
  const fragen = mische(auswahl).slice(0, FRAGEN_PRO_RUNDE);
  runde = {
    thema, stufe, fragen,
    themen: fragen.map(() => thema),
    index: 0, punkte: 0, richtig: 0, serie: 0, besteSerie: 0,
  };
  zeigeFrage();
}

// Tagesmission: 10 Fragen aus verschiedenen Themen (smarte Auswahl)
function starteTagesmission() {
  const auswahl = tagesAuswahl();
  if (!auswahl.length) return;
  runde = {
    mission: true, thema: null, stufe: 0,
    fragen: auswahl.map(a => a.frage),
    themen: auswahl.map(a => a.thema),
    index: 0, punkte: 0, richtig: 0, serie: 0, besteSerie: 0,
  };
  zeigeFrage();
}

function zeigeFrage() {
  const f = runde.fragen[runde.index];
  const thema = runde.themen[runde.index];
  const nr = runde.index + 1;
  const gesamt = runde.fragen.length;
  runde.beantwortet = false;
  runde.tippGenutzt = false;

  let html = `
    <header class="quiz-leiste">
      <button class="abbrechen" aria-label="Runde beenden">✕</button>
      <div class="fortschritt"><div style="width:${(runde.index / gesamt) * 100}%"></div></div>
      <div class="punkte-anzeige">⭐ ${runde.punkte}</div>
    </header>
    ${runde.serie >= 2 ? `<div class="serie">🔥 ${runde.serie}er-Serie!</div>` : ''}
    <div class="karte">
      <div class="frage-meta">${runde.mission ? `🚀 Tagesmission · ${esc(thema.icon || '📘')} ${mathe(thema.name)}<br>` : ''}${f.kapitel ? `📖 Chapter ${esc(f.kapitel)} · ` : ''}Frage ${nr} von ${gesamt} · ${STUFEN[f.stufe - 1].sterne} ${STUFEN[f.stufe - 1].name}</div>
      <h2 class="frage-text">${mathe(f.frage)}</h2>`;

  if (f.tipp) {
    const kosten = TIPP_FAKTOR < 1 ? ' <small>(halbe Punkte)</small>' : '';
    html += `<button class="tipp-knopf">💡 Tipp anzeigen${kosten}</button>
      <div class="tipp-box" hidden><strong>💡 Tipp:</strong> ${mathe(f.tipp)}</div>`;
  }

  if (f.typ === 'auswahl') {
    runde.optionen = f.mischen === false ? [...f.optionen] : mische(f.optionen);
    html += `<div class="optionen">` +
      runde.optionen.map((o, i) => `<button class="option" data-i="${i}">${mathe(o)}</button>`).join('') +
      `</div>`;
  } else {
    // "tastatur": "text" in der Frage → volle Tastatur, sonst Zahlentastatur
    const modus = f.tastatur === 'text' ? 'text' : 'decimal';
    html += `
      <form class="eingabe-form" autocomplete="off">
        <input class="eingabe" type="text" inputmode="${modus}" autocapitalize="off"
               autocorrect="off" spellcheck="false" placeholder="${modus === 'text' ? 'Your answer' : 'Deine Antwort'}" aria-label="Deine Antwort">
        <div class="tasten"${modus === 'text' ? ' hidden' : ''}>
          <button type="button" data-zeichen="-">−</button>
          <button type="button" data-zeichen=",">,</button>
          <button type="button" data-zeichen="/">/</button>
          <button type="button" data-zeichen="^">^</button>
        </div>
        <button class="haupt" type="submit">Prüfen</button>
      </form>`;
  }
  html += `<div id="feedback"></div></div>`;
  zeige(html);

  beiKlick('.abbrechen', () => {
    const text = runde.mission
      ? 'Mission pausieren? Alle beantworteten Aufgaben zählen schon fürs Tagesziel.'
      : 'Runde beenden? Deine Punkte bis jetzt bleiben gespeichert, aber es zählt nicht für den Highscore.';
    if (confirm(text)) {
      if (runde.mission) zeigeStart();
      else zeigeStufenwahl(runde.thema);
    }
  });

  beiKlick('.tipp-knopf', knopf => {
    if (runde.beantwortet) return;
    runde.tippGenutzt = true;
    knopf.remove();
    app.querySelector('.tipp-box').hidden = false;
  });

  if (f.typ === 'auswahl') {
    beiKlick('.option', el => {
      if (runde.beantwortet) return;
      const gewaehlt = runde.optionen[Number(el.dataset.i)];
      const richtig = String(gewaehlt) === String(f.antwort);
      app.querySelectorAll('.option').forEach(b => {
        b.disabled = true;
        if (String(runde.optionen[Number(b.dataset.i)]) === String(f.antwort)) b.classList.add('richtig');
      });
      if (!richtig) el.classList.add('falsch');
      werteAus(richtig, String(f.antwort), String(gewaehlt));
    });
  } else {
    const form = app.querySelector('.eingabe-form');
    const feld = form.querySelector('.eingabe');
    // Sonder-Tasten: fügen das Zeichen ein, ohne dass die Tastatur zugeht
    form.querySelectorAll('[data-zeichen]').forEach(t => {
      t.addEventListener('pointerdown', e => e.preventDefault());
      t.addEventListener('click', () => {
        const pos = feld.selectionStart ?? feld.value.length;
        const ende = feld.selectionEnd ?? pos;
        feld.value = feld.value.slice(0, pos) + t.dataset.zeichen + feld.value.slice(ende);
        feld.focus();
        feld.setSelectionRange(pos + 1, pos + 1);
      });
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (runde.beantwortet) return;
      if (!feld.value.trim()) {
        feld.classList.remove('wackel'); void feld.offsetWidth; feld.classList.add('wackel');
        return;
      }
      const richtig = eingabeRichtig(feld.value, f.antwort);
      feld.disabled = true;
      feld.classList.add(richtig ? 'richtig' : 'falsch');
      form.querySelectorAll('button').forEach(b => { b.disabled = true; });
      form.querySelector('.haupt').style.display = 'none';
      form.querySelector('.tasten').style.display = 'none';
      feld.blur();
      const loesung = Array.isArray(f.antwort) ? f.antwort[0] : f.antwort;
      werteAus(richtig, String(loesung), feld.value.trim());
    });
  }
}

// Gibt es zur falschen Antwort einen eigenen Hinweis ("fehlerJeAntwort")?
function hinweisZurAntwort(f, gegeben) {
  const hinweise = f.fehlerJeAntwort;
  if (!hinweise || typeof hinweise !== 'object') return null;
  for (const [antwort, text] of Object.entries(hinweise)) {
    const passt = f.typ === 'auswahl' ? antwort === gegeben : eingabeRichtig(gegeben, antwort);
    if (passt) return text;
  }
  return null;
}

// Lösungsschritte: neue Fragen haben "schritte" (Liste),
// ältere nur "erklaerung" (Text) – dann wird an jedem \n geteilt.
function schritteVon(f) {
  if (Array.isArray(f.schritte)) return f.schritte.map(String);
  if (f.erklaerung) return String(f.erklaerung).split('\n').filter(s => s.trim());
  return [];
}

function werteAus(richtig, loesung, gegeben) {
  runde.beantwortet = true;
  const f = runde.fragen[runde.index];
  const schritte = schritteVon(f);
  const thema = runde.themen[runde.index];
  const tippKnopf = app.querySelector('.tipp-knopf');
  if (tippKnopf) tippKnopf.remove();
  let titel, extra = '', inhalt = '';

  // Fürs Tagesziel und den Themen-Stand zählen (jede Antwort, in jedem Modus)
  const zielErreicht = zaehleAntwort(thema, richtig);
  speichere();

  if (richtig) {
    runde.serie++;
    runde.richtig++;
    runde.besteSerie = Math.max(runde.besteSerie, runde.serie);
    const basis = Math.round(PUNKTE_PRO_STUFE[f.stufe] * (runde.tippGenutzt ? TIPP_FAKTOR : 1));
    const bonus = runde.serie >= 3 ? Math.min((runde.serie - 2) * BONUS_PRO_SERIE, MAX_BONUS) : 0;
    runde.punkte += basis + bonus;
    spielstand.gesamtPunkte += basis + bonus;

    const st = themenStand(thema);
    if (!st.gemeistert.includes(frageId(f))) st.gemeistert.push(frageId(f));
    speichere();

    titel = `✅ ${zufall(LOB)} +${basis} Punkte${runde.tippGenutzt && TIPP_FAKTOR < 1 ? ' (mit Tipp)' : ''}`;
    if (bonus) extra = `<div class="bonus">🔥 ${runde.serie}er-Serie: +${bonus} Bonus</div>`;
    if (schritte.length) {
      inhalt = `<div class="erklaerung"><strong>💡 So geht's:</strong>
        <ol class="schritte">${schritte.map(s => `<li>${mathe(s)}</li>`).join('')}</ol></div>`;
    }

    const anzeige = app.querySelector('.punkte-anzeige');
    anzeige.textContent = '⭐ ' + runde.punkte;
    anzeige.classList.add('hupf');
  } else {
    runde.serie = 0;
    titel = `❌ ${zufall(TROST)}`;
    extra = `<div class="loesung">
      Deine Antwort: <strong>${mathe(gegeben)}</strong><br>
      Richtig ist: <strong>${mathe(loesung)}</strong></div>`;

    // Herleitung: zuerst nur Schritt 1 sichtbar, der Rest wird nacheinander aufgedeckt
    if (schritte.length) {
      inhalt += `<div class="erklaerung"><strong>🪜 Schritt für Schritt:</strong>
        <ol class="schritte">${schritte.map((s, i) => `<li${i > 0 ? ' hidden' : ''}>${mathe(s)}</li>`).join('')}</ol></div>`;
    }
    const hinweis = hinweisZurAntwort(f, gegeben);
    if (hinweis || f.fehler) {
      inhalt += `<div class="fehler-box"${schritte.length > 1 ? ' hidden' : ''}>
        ${hinweis ? `<p><strong>🔍 Zu deiner Antwort:</strong> ${mathe(hinweis)}</p>` : ''}
        ${f.fehler ? `<p><strong>⚠️ Typischer Fehler:</strong> ${mathe(f.fehler)}</p>` : ''}
      </div>`;
    }
  }

  const letzte = runde.index === runde.fragen.length - 1;
  const weiterText = letzte ? 'Zum Ergebnis 🏁' : 'Weiter →';
  const box = app.querySelector('#feedback');
  if (zielErreicht) {
    konfetti();
    extra += `<div class="ziel-erreicht">🎉 Für heute geschafft${mitName('{name}')}! Tagesziel erreicht – alles ab jetzt ist Bonus.</div>`;
  }
  box.innerHTML = `
    <div class="feedback ${richtig ? 'richtig' : 'falsch'}">
      <div class="feedback-titel">${titel}</div>
      ${extra}
      ${inhalt || '<div style="height:14px"></div>'}
      <button class="haupt weiter">${weiterText}</button>
      <button class="link-knopf alle-zeigen" hidden>Alle Schritte auf einmal zeigen</button>
    </div>`;

  const knopf = box.querySelector('.weiter');
  const alleKnopf = box.querySelector('.alle-zeigen');
  const offen = () => box.querySelectorAll('.schritte li[hidden]');

  function allesAufdecken() {
    box.querySelectorAll('[hidden]').forEach(el => { el.hidden = false; });
    alleKnopf.remove();
    knopf.textContent = weiterText;
  }
  function knopfAktualisieren() {
    const rest = offen().length;
    if (rest === 0) allesAufdecken();
    else knopf.textContent = `Nächster Schritt (${schritte.length - rest + 1}/${schritte.length}) ▸`;
  }

  if (offen().length) { alleKnopf.hidden = false; knopfAktualisieren(); }
  else alleKnopf.remove();

  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  alleKnopf.addEventListener('click', allesAufdecken);
  knopf.addEventListener('click', () => {
    const naechster = offen()[0];
    if (naechster) {
      naechster.hidden = false;
      knopfAktualisieren();
      knopf.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (letzte) zeigeErgebnis();
    else { runde.index++; zeigeFrage(); }
  });
}

// =========================================================
// 7. Ergebnis
// =========================================================
function zeigeErgebnis() {
  if (runde.mission) { zeigeMissionsErgebnis(); return; }
  const { thema, punkte, richtig, besteSerie } = runde;
  const gesamt = runde.fragen.length;
  const st = themenStand(thema);
  const neuerRekord = punkte > st.highscore;
  if (neuerRekord) st.highscore = punkte;
  st.runden++;
  speichere();

  const quote = richtig / gesamt;
  const [icon, text] =
    quote >= 0.9 ? ['🏆', mitName('Krass{name}! Fast alles richtig. Absolut stark.')] :
    quote >= 0.7 ? ['🎉', mitName('Richtig gut{name}! Da geht noch was Richtung Highscore.')] :
    quote >= 0.5 ? ['👍', mitName('Solide{name}! Mit ein bisschen Übung sitzt das bald.')] :
                   ['💪', mitName('Nicht aufgeben{name}! Schau dir die Lösungswege nochmal an und starte direkt neu.')];

  zeige(`
    <div class="karte ergebnis">
      <div class="gross-icon">${icon}</div>
      <h1>Runde geschafft!</h1>
      <p>${text}</p>
      ${neuerRekord && punkte > 0 ? '<div class="rekord">🌟 Neuer Highscore!</div>' : ''}
      <div class="statistik">
        <div><strong>${punkte}</strong><span>Punkte</span></div>
        <div><strong>${richtig}/${gesamt}</strong><span>richtig</span></div>
        <div><strong>${besteSerie}</strong><span>beste Serie</span></div>
      </div>
      <div style="height:18px"></div>
      <button class="haupt" id="nochmal">Nochmal spielen 🔁</button>
      <button class="zweit" id="stufe">Andere Schwierigkeit</button>
      <button class="zweit" id="start">Zur Übersicht</button>
    </div>`);

  if (neuerRekord && punkte > 0) konfetti();
  const { stufe } = runde;
  beiKlick('#nochmal', () => starteRunde(thema, stufe));
  beiKlick('#stufe', () => zeigeStufenwahl(thema));
  beiKlick('#start', zeigeStart);
}

function zeigeMissionsErgebnis() {
  const { punkte, richtig, besteSerie } = runde;
  const gesamt = runde.fragen.length;
  const anzahl = aufgabenAm(heute());
  const geschafft = anzahl >= TAGESZIEL;
  const serie = tagesSerie();

  // Welche Themen waren dabei, und wie stehen sie jetzt?
  const themen = [...new Set(runde.themen)];
  const liste = themen.map(t => {
    const s = themaStatus(t);
    return `<li><span>${esc(t.icon || '📘')} ${mathe(t.name)}</span><span class="status-chip ${s.klasse}">${s.icon} ${s.text}</span></li>`;
  }).join('');

  zeige(`
    <div class="karte ergebnis">
      <div class="gross-icon">${geschafft ? '🏅' : '🚀'}</div>
      <h1>${geschafft ? mitName('Für heute geschafft{name}!') : 'Mission erledigt!'}</h1>
      <p>${geschafft
        ? (anzahl > TAGESZIEL ? `Tagesziel erreicht – und schon ${anzahl - TAGESZIEL} Bonus-Aufgaben obendrauf. 😎` : 'Tagesziel erreicht. Stark durchgezogen! 💜')
        : `Heute ${anzahl} von ${TAGESZIEL} – nur noch ${TAGESZIEL - anzahl} bis zum Tagesziel!`}</p>
      ${serie > 1 ? `<div class="rekord">🔥 ${serie} Tage am Stück!</div>` : ''}
      <div class="statistik">
        <div><strong>${punkte}</strong><span>Punkte</span></div>
        <div><strong>${richtig}/${gesamt}</strong><span>richtig</span></div>
        <div><strong>${besteSerie}</strong><span>beste Serie</span></div>
      </div>
      <h2 class="liste-titel">Themen-Stand</h2>
      <ul class="stand-liste">${liste}</ul>
      <div style="height:18px"></div>
      <button class="haupt" id="nochmal">${geschafft ? 'Weiterüben – zählt als Bonus ✨' : 'Noch eine Mission 🚀'}</button>
      <button class="zweit" id="start">Zur Übersicht</button>
    </div>`);
  beiKlick('#nochmal', starteTagesmission);
  beiKlick('#start', zeigeStart);
}

function konfetti() {
  const zeichen = ['🎉', '⭐', '✨', '🎊', '💜'];
  for (let i = 0; i < 28; i++) {
    const el = document.createElement('span');
    el.className = 'konfetti';
    el.textContent = zufall(zeichen);
    el.style.left = Math.random() * 100 + 'vw';
    el.style.animationDuration = 2 + Math.random() * 2 + 's';
    el.style.animationDelay = Math.random() * 0.8 + 's';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }
}

// =========================================================
// 8. Karteikarten (z. B. Vokabeln)
//    Datei: { "art": "karten", "karten": [ { "id", "vorne", "hinten", "beispiel", "kapitel" } ] }
// =========================================================
let kartenRunde = null;

function kartenGewusst(thema) {
  spielstand.karten = spielstand.karten || {};
  return spielstand.karten[thema.schluessel] || [];
}

function setzeGewusst(thema, id, gewusst) {
  const liste = new Set(kartenGewusst(thema));
  if (gewusst) liste.add(id); else liste.delete(id);
  spielstand.karten[thema.schluessel] = [...liste];
  speichere();
}

// Filter: alle, nur noch nicht gewusste, oder nach Kapitel-Bereich (1–5, 6–10 …)
function kartenFilter(thema) {
  const karten = thema.daten.karten || [];
  const kapitel = karten.map(k => Number(k.kapitel)).filter(Boolean);
  const filter = [{ id: 'alle', name: 'Alle' }, { id: 'neu', name: 'Noch nicht gewusst' }];
  if (kapitel.length) {
    const max = Math.max(...kapitel);
    for (let von = 1; von <= max; von += 5) {
      filter.push({ id: `${von}-${von + 4}`, name: `Ch. ${von}–${Math.min(von + 4, max)}` });
    }
  }
  return filter;
}

function kartenAuswahl(thema, filterId) {
  const karten = thema.daten.karten || [];
  if (filterId === 'neu') return karten.filter(k => !kartenGewusst(thema).includes(k.id));
  const bereich = filterId.match(/^(\d+)-(\d+)$/);
  if (bereich) return karten.filter(k => Number(k.kapitel) >= Number(bereich[1]) && Number(k.kapitel) <= Number(bereich[2]));
  return karten;
}

function zeigeKarten(thema, filterId = 'alle', richtung = 'vorne') {
  const auswahl = kartenAuswahl(thema, filterId);
  kartenRunde = { thema, filterId, richtung, stapel: mische(auswahl), gesamt: auswahl.length, gewusst: 0, nochmal: 0, gedreht: false };
  zeichneKarte();
}

function zeichneKarte() {
  const r = kartenRunde;
  const { thema } = r;
  const alle = thema.daten.karten || [];
  const gewusstGesamt = kartenGewusst(thema).filter(id => alle.some(k => k.id === id)).length;
  const filterKnoepfe = kartenFilter(thema).map(f =>
    `<button class="filter-chip ${f.id === r.filterId ? 'aktiv' : ''}" data-filter="${esc(f.id)}">${esc(f.name)}</button>`).join('');
  const sprachen = thema.daten.sprachen || ['English', 'Deutsch'];
  const kopf = `
    <header class="leiste"><button class="zurueck">‹ Übersicht</button></header>
    <div class="karte">
      <div class="thema-titel"><div class="gross-icon">${esc(thema.icon || '🃏')}</div><h1>${esc(thema.name)}</h1></div>
      <p class="mittig leise">${gewusstGesamt} von ${alle.length} Karten gewusst</p>
      <div class="filter-reihe">${filterKnoepfe}</div>
      <button class="link-knopf richtung" id="richtung">Richtung: ${r.richtung === 'vorne'
        ? `${esc(sprachen[0])} → ${esc(sprachen[1])}` : `${esc(sprachen[1])} → ${esc(sprachen[0])}`} ⇄</button>
    </div>`;

  if (!r.stapel.length) {
    const leer = r.gesamt === 0;
    zeige(kopf + `
      <div class="karte ergebnis">
        <div class="gross-icon">${leer ? '🎉' : '🏁'}</div>
        <h2>${leer ? 'Hier ist gerade nichts zu üben.' : 'Stapel geschafft!'}</h2>
        <p>${leer ? 'Alle Karten in diesem Filter sitzen schon. Stark!' : `${r.gewusst} gewusst · ${r.nochmal}-mal „nochmal“ gedrückt`}</p>
        <div style="height:14px"></div>
        <button class="haupt" id="neu-mischen">Nochmal mischen 🔁</button>
      </div>`);
    if (!leer && r.gewusst === r.gesamt) konfetti();
  } else {
    const k = r.stapel[0];
    const vorne = r.richtung === 'vorne' ? k.vorne : k.hinten;
    const hinten = r.richtung === 'vorne' ? k.hinten : k.vorne;
    zeige(kopf + `
      <p class="mittig leise">Noch ${r.stapel.length} im Stapel${k.kapitel ? ` · 📖 Chapter ${esc(k.kapitel)}` : ''}</p>
      <button class="lernkarte ${r.gedreht ? 'gedreht' : ''}" id="lernkarte" aria-label="Karte umdrehen">
        <span class="lernkarte-wort">${esc(r.gedreht ? hinten : vorne)}</span>
        ${r.gedreht && k.beispiel ? `<span class="lernkarte-beispiel">„${esc(k.beispiel)}“</span>` : ''}
        <span class="lernkarte-hinweis">${r.gedreht ? '' : 'Tippen zum Umdrehen 👆'}</span>
      </button>
      <div class="karten-knoepfe">
        <button class="zweit nochmal-knopf" id="nochmal" ${r.gedreht ? '' : 'disabled'}>Nochmal 🔁</button>
        <button class="haupt" id="gewusst" ${r.gedreht ? '' : 'disabled'}>Gewusst ✅</button>
      </div>`);
  }

  beiKlick('.zurueck', zeigeStart);
  beiKlick('.filter-chip', el => zeigeKarten(r.thema, el.dataset.filter, r.richtung));
  beiKlick('#richtung', () => zeigeKarten(r.thema, r.filterId, r.richtung === 'vorne' ? 'hinten' : 'vorne'));
  beiKlick('#neu-mischen', () => zeigeKarten(r.thema, r.filterId, r.richtung));
  beiKlick('#lernkarte', () => { r.gedreht = !r.gedreht; zeichneKarte(); });
  beiKlick('#gewusst', () => {
    const k = r.stapel.shift();
    setzeGewusst(r.thema, k.id, true);
    r.gewusst++; r.gedreht = false; zeichneKarte();
  });
  beiKlick('#nochmal', () => {
    const k = r.stapel.shift();
    setzeGewusst(r.thema, k.id, false);
    r.stapel.splice(Math.min(3, r.stapel.length), 0, k);   // kommt in 3 Karten wieder
    r.nochmal++; r.gedreht = false; zeichneKarte();
  });
}

// =========================================================
// 9. Schreibtrainer (Tagebucheintrag, Figurenvergleich …)
//    Datei: { "art": "schreiben", "einleitung", "aufgaben": [ { "id", "titel", "auftrag",
//             "hilfen": [], "sortieren": { "spalten": [], "karten": [{ "text", "spalte", "warum" }] },
//             "wendungen": [{ "en", "de" }], "checkliste": [], "muster", "musterHinweis" } ] }
//    Der eigene Text und die Häkchen werden nur auf dem Gerät gespeichert.
// =========================================================
function textStand(thema, aufgabe) {
  spielstand.texte = spielstand.texte || {};
  const schluessel = thema.schluessel + '/' + aufgabe.id;
  if (!spielstand.texte[schluessel]) spielstand.texte[schluessel] = { text: '', haken: [] };
  return spielstand.texte[schluessel];
}

const woerter = text => (text.trim().match(/\S+/g) || []).length;

function aufgabeFertig(thema, aufgabe) {
  const st = spielstand.texte && spielstand.texte[thema.schluessel + '/' + aufgabe.id];
  if (!st) return false;
  const liste = aufgabe.checkliste || [];
  return woerter(st.text) >= 20 && (liste.length === 0 || st.haken.length >= liste.length);
}

function zeigeSchreibListe(thema) {
  const aufgaben = thema.daten.aufgaben || [];
  zeige(`
    <header class="leiste"><button class="zurueck">‹ Übersicht</button></header>
    <div class="karte">
      <div class="thema-titel"><div class="gross-icon">${esc(thema.icon || '✍️')}</div><h1>${esc(thema.name)}</h1></div>
      ${thema.daten.einleitung ? `<p class="mittig leise absatz">${esc(thema.daten.einleitung)}</p>` : ''}
      <div class="stufen">
        ${aufgaben.map(a => {
          const st = spielstand.texte && spielstand.texte[thema.schluessel + '/' + a.id];
          const zahl = st ? woerter(st.text) : 0;
          return `<button class="stufe-knopf aufgabe-knopf" data-id="${esc(a.id)}">
            <span>${aufgabeFertig(thema, a) ? '✅' : zahl ? '✏️' : '📝'} ${esc(a.titel)}</span>
            <small>${zahl ? `${zahl} Wörter` : 'neu'}</small></button>`;
        }).join('')}
      </div>
    </div>`);
  beiKlick('.zurueck', zeigeStart);
  beiKlick('.aufgabe-knopf', el => zeigeSchreibAufgabe(thema, aufgaben.find(a => a.id === el.dataset.id)));
}

function absaetze(text) {
  return String(text).split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
}

function zeigeSchreibAufgabe(thema, aufgabe) {
  const st = textStand(thema, aufgabe);
  const sortieren = aufgabe.sortieren;
  let html = `
    <header class="leiste"><button class="zurueck">‹ Alle Aufgaben</button></header>
    <div class="karte">
      <div class="frage-meta">${esc(thema.icon || '✍️')} ${esc(thema.name)}</div>
      <h1 class="aufgabe-titel">${esc(aufgabe.titel)}</h1>
      <div class="auftrag"><strong>📝 Task</strong>${absaetze(aufgabe.auftrag)}</div>`;

  if (aufgabe.hilfen && aufgabe.hilfen.length) {
    html += `<details class="aufklapp"><summary>💡 Hilfen &amp; Leitfragen</summary>
      <ul>${aufgabe.hilfen.map(h => `<li>${esc(h)}</li>`).join('')}</ul></details>`;
  }
  if (aufgabe.wendungen && aufgabe.wendungen.length) {
    html += `<details class="aufklapp"><summary>🗣️ Useful phrases</summary>
      <ul class="wendungen">${aufgabe.wendungen.map(w =>
        `<li><strong>${esc(w.en)}</strong>${w.de ? `<span>${esc(w.de)}</span>` : ''}</li>`).join('')}</ul></details>`;
  }
  html += `</div>`;

  if (sortieren && sortieren.karten && sortieren.karten.length) {
    html += `<div class="karte">
      <h2>🧩 ${esc(sortieren.titel || 'Sortiere zu')}</h2>
      ${sortieren.anleitung ? `<p class="leise absatz">${esc(sortieren.anleitung)}</p>` : ''}
      <div class="sortier-liste">
        ${sortieren.karten.map((k, i) => `
          <div class="sortier-karte" data-i="${i}">
            <p>${esc(k.text)}</p>
            <div class="sortier-knoepfe">${sortieren.spalten.map(s =>
              `<button class="sortier-knopf" data-spalte="${esc(s)}">${esc(s)}</button>`).join('')}</div>
            <p class="sortier-warum" hidden></p>
          </div>`).join('')}
      </div>
      <p class="sortier-stand" id="sortier-stand"></p>
    </div>`;
  }

  const liste = aufgabe.checkliste || [];
  html += `
    <div class="karte">
      <h2>✍️ Dein Text</h2>
      <textarea class="schreibfeld" id="schreibfeld" rows="10" lang="en" spellcheck="true"
        placeholder="Write here … (wird nur auf diesem Gerät gespeichert)">${esc(st.text)}</textarea>
      <p class="leise wortzahl" id="wortzahl">${woerter(st.text)} Wörter${aufgabe.woerter ? ` · Ziel: ${esc(aufgabe.woerter)}` : ''}</p>
    </div>`;

  if (liste.length) {
    html += `<div class="karte">
      <h2>✅ Checkliste</h2>
      <p class="leise absatz">Lies deinen Text noch einmal und hake ab, was schon drin ist.</p>
      <div class="checkliste">${liste.map((c, i) => `
        <label class="check-zeile"><input type="checkbox" data-i="${i}" ${st.haken.includes(i) ? 'checked' : ''}>
          <span>${esc(c)}</span></label>`).join('')}</div>
    </div>`;
  }

  if (aufgabe.muster) {
    html += `<div class="karte">
      <button class="haupt" id="muster-knopf">👀 Musterlösung zeigen</button>
      <div class="muster" id="muster" hidden>
        <h2>📄 Musterlösung</h2>
        ${aufgabe.musterHinweis ? `<p class="leise absatz">${esc(aufgabe.musterHinweis)}</p>` : ''}
        <div class="muster-text">${absaetze(aufgabe.muster)}</div>
        <p class="leise absatz">Vergleiche: Was hast du ähnlich? Was fehlt dir noch? Was hast du vielleicht sogar besser? 💪</p>
      </div>
    </div>`;
  }
  zeige(html);

  beiKlick('.zurueck', () => zeigeSchreibListe(thema));

  // Text automatisch speichern (nur lokal)
  const feld = app.querySelector('#schreibfeld');
  const zahl = app.querySelector('#wortzahl');
  feld.addEventListener('input', () => {
    st.text = feld.value.slice(0, 20000);
    zahl.textContent = `${woerter(st.text)} Wörter${aufgabe.woerter ? ` · Ziel: ${aufgabe.woerter}` : ''}`;
    speichere();
  });

  app.querySelectorAll('.checkliste input').forEach(box => box.addEventListener('change', () => {
    const i = Number(box.dataset.i);
    st.haken = box.checked ? [...new Set([...st.haken, i])] : st.haken.filter(x => x !== i);
    speichere();
    if (st.haken.length === liste.length) konfetti();
  }));

  // Sortier-Übung
  if (sortieren) {
    let richtig = 0, beantwortet = 0;
    const standText = app.querySelector('#sortier-stand');
    app.querySelectorAll('.sortier-karte').forEach(karte => {
      const k = sortieren.karten[Number(karte.dataset.i)];
      karte.querySelectorAll('.sortier-knopf').forEach(knopf => knopf.addEventListener('click', () => {
        if (karte.classList.contains('fertig')) return;
        const passt = knopf.dataset.spalte === k.spalte;
        karte.classList.add('fertig', passt ? 'richtig' : 'falsch');
        karte.querySelectorAll('.sortier-knopf').forEach(b => {
          b.disabled = true;
          if (b.dataset.spalte === k.spalte) b.classList.add('richtig');
        });
        if (!passt) knopf.classList.add('falsch');
        const warum = karte.querySelector('.sortier-warum');
        warum.textContent = (passt ? '✅ ' : `❌ Richtig: ${k.spalte}. `) + (k.warum || '');
        warum.hidden = false;
        beantwortet++; if (passt) richtig++;
        standText.textContent = `${richtig} von ${beantwortet} richtig sortiert` +
          (beantwortet === sortieren.karten.length ? (richtig === beantwortet ? ' – perfekt! 🎉' : ' – fertig!') : '');
      }));
    });
  }

  beiKlick('#muster-knopf', knopf => {
    if (woerter(st.text) < 30 && !confirm('Erst selbst schreiben bringt am meisten. Trotzdem die Musterlösung zeigen?')) return;
    app.querySelector('#muster').hidden = false;
    knopf.remove();
    app.querySelector('#muster').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// =========================================================
// 10. Los geht's!
// =========================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
start();
