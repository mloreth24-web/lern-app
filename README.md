# 📚 Lern-App

Eine Quiz-App zum Lernen – läuft im Browser auf iPhone, iPad und PC und lässt sich wie eine echte App auf den Homescreen legen. Keine Anmeldung, kein Server: Punkte und Fortschritt werden nur auf deinem Gerät gespeichert.

**Erste Version:** Mathematik mit den Themen *Potenzen & Potenzgesetze*, *Potenzfunktionen* und *Nullstellen* (je 22 Fragen in drei Schwierigkeitsstufen).

---

## 🔒 Datenschutz

- **Kein Login, keine Datenbank, keine Analytics, keine Werbung, keine externen Schriften oder Dienste.**
- Der **Vorname** wird beim ersten Start abgefragt (freiwillig) und steht nirgends im Code – nur auf dem Gerät.
- Die **Daten der nächsten Mathe- und Englisch-Arbeit** werden genauso nur auf dem Gerät gespeichert.
- Auch die **eigenen Texte** aus dem Englisch-Schreibtrainer und die gewussten **Vokabelkarten** bleiben nur auf dem Gerät.
- Punkte, Highscores, Tagesziele, Themen-Stand und Fortschritt liegen nur im **localStorage des Browsers** auf dem jeweiligen Gerät (Schlüssel `lernapp-spielstand-v1`). Sie werden nie gesendet.
- Die App lädt ausschließlich ihre eigenen Dateien (HTML, CSS, JS, Icons, Fragen-JSON). Das wird doppelt abgesichert:
  1. Eine **Content-Security-Policy** in `index.html` verbietet dem Browser jede Verbindung zu fremden Servern.
  2. `app.js` lädt Fragen-Dateien nur aus dem eigenen App-Ordner – eine Internet-Adresse in `faecher.json` wird abgelehnt.
- **Löschen:** In der App „Fortschritt zurücksetzen“ antippen, oder auf dem iPhone *Einstellungen → Apps → Safari → Erweitert → Website-Daten* die Seite entfernen.

> ⚠️ Bitte die Content-Security-Policy-Zeile in `index.html` nicht entfernen, und keine fremden `<script>`-Zeilen (z. B. Google Analytics) einbauen.

---

## 🗂️ Was steckt in welchem Ordner?

```
Lern-App/
├── index.html          Das Grundgerüst der Seite
├── style.css           Das Aussehen (Farben, Schrift, Knöpfe)
├── app.js              Die Logik: Quiz, Punkte, Speichern
├── manifest.json       Infos für den Homescreen (Name, Icon, Farbe)
├── sw.js               "Service Worker": macht die App offline-fähig
├── icons/              App-Icons
└── data/
    ├── faecher.json    Liste aller Fächer und Themen
    ├── mathe/          Mathe-Themen (Potenzen, Funktionen …)
    └── englisch/       Lektüre „The Absolutely True Diary of a Part-Time Indian“
        ├── kapitel-01-05.json   Quiz (auch -06-10, -11-15)
        ├── figurenvergleich.json  Schreibtrainer
        ├── tagebuch.json        Schreibtrainer
        └── vokabeln.json        Karteikarten
```

**Du musst normalerweise nur in `data/` etwas ändern**, um neue Fragen oder Fächer hinzuzufügen.

---

## ✏️ Eine neue Frage hinzufügen

Öffne die passende Datei, z. B. `data/mathe/potenzen.json`, und füge in die Liste `"fragen": [ ... ]` einen neuen Block ein.

### Multiple Choice (`"typ": "auswahl"`)

```json
{
  "id": "pot-23",
  "stufe": 1,
  "typ": "auswahl",
  "frage": "Was ist 10^3?",
  "optionen": ["30", "1000", "300", "100"],
  "antwort": "1000",
  "tipp": "Wie viele Nullen hat das Ergebnis?",
  "schritte": [
    "10^3 = 10 · 10 · 10",
    "10 · 10 = 100",
    "100 · 10 = 1000"
  ],
  "fehler": "10 · 3 = 30 rechnen. Die 3 sagt, wie oft die 10 malgenommen wird.",
  "fehlerJeAntwort": {
    "30": "Du hast 10 · 3 gerechnet.",
    "300": "Das ist 3 · 100 – Basis und Hochzahl wurden vermischt."
  }
}
```

### Eingabe-Frage (`"typ": "eingabe"`)

```json
{
  "id": "pot-24",
  "stufe": 2,
  "typ": "eingabe",
  "frage": "Berechne 5^{-1}. (Als Bruch oder Dezimalzahl)",
  "antwort": ["1/5", "0,2"],
  "tipp": "Minus in der Hochzahl → Kehrwert.",
  "schritte": [
    "Negative Hochzahl → Kehrwert: 5^{-1} = 1 / 5^1",
    "1 / 5 = 0,2"
  ],
  "fehler": "−5 schreiben. Eine negative Hochzahl macht das Ergebnis nicht negativ.",
  "fehlerJeAntwort": {
    "-5": "Negative Hochzahl heißt Kehrwert, nicht Minus."
  }
}
```

### Was bedeuten die Felder?

| Feld | Bedeutung |
|---|---|
| `id` | Eindeutiger Name der Frage, z. B. `pot-23`. Darf in der Datei nur **einmal** vorkommen. |
| `stufe` | `1` = Leicht, `2` = Mittel, `3` = Schwer |
| `typ` | `"auswahl"` (Antwort antippen) oder `"eingabe"` (Antwort tippen) |
| `frage` | Der Fragetext |
| `optionen` | Nur bei `auswahl`: die Antwortmöglichkeiten. Werden automatisch gemischt. |
| `antwort` | Bei `auswahl`: **genau** der Text der richtigen Option. Bei `eingabe`: die richtige Antwort – oder eine Liste mit mehreren erlaubten Schreibweisen. |
| `tipp` | Optional: Hilfe, die man **vor** dem Antworten mit dem 💡-Knopf aufdecken kann. Verrät nicht die Lösung, sondern gibt einen Denkanstoß. (Mit Tipp gibt es halbe Punkte.) |
| `schritte` | Der Lösungsweg als Liste – ein Schritt pro Eintrag. Bei richtiger Antwort wird alles auf einmal gezeigt, bei falscher Antwort Schritt für Schritt zum Durchtippen. |
| `fehler` | Optional: der **typische Fehler** bei dieser Aufgabe. Erscheint nach einer falschen Antwort unter den Schritten. |
| `fehlerJeAntwort` | Optional: eine eigene Erklärung für bestimmte falsche Antworten – „Wenn jemand X antwortet, hat er wahrscheinlich Y gemacht.“ Bei `auswahl` muss der Text genau einer Option entsprechen, bei `eingabe` reicht der Wert (z. B. `"-5"`). |
| `erklaerung` | Ältere Schreibweise statt `schritte`: ein Text, bei dem jede Zeile (`\n`) als ein Schritt gilt. Funktioniert weiterhin. |
| `tastatur` | Optional, nur bei `eingabe`: `"text"` zeigt die normale Tastatur statt der Zahlentastatur (z. B. wenn die Antwort ein Wort ist). |
| `mischen` | Optional, nur bei `auswahl`: `false`, wenn die Optionen in deiner Reihenfolge bleiben sollen. |
| `kapitel` | Optional: Kapitelnummer einer Lektüre. Wird über der Frage als „📖 Chapter 3“ angezeigt. |
| `pruefen` | Optional: eine Notiz für uns („mit dem Buch abgleichen …“). Die App zeigt sie nicht an. |

### Kleine Schreib-Tricks

- **Hochzahlen:** `x^2` wird zu x². Längere Hochzahlen in geschweifte Klammern: `2^{-3}` → 2⁻³, `8^{1/3}` → 8 mit hochgestelltem 1/3.
- **Malpunkt:** `·`, **Minus:** `−` oder `-`, **Wurzel:** `√`.
- Bei Eingabe-Fragen ist die App großzügig: `0,5`, `0.5`, `1/2` und `x = 0,5` werden alle als gleich erkannt.

### ⚠️ Die drei häufigsten JSON-Fehler

1. **Komma vergessen** zwischen zwei Fragen-Blöcken: `}` **,** `{`
2. **Komma zu viel** nach dem letzten Eintrag einer Liste: `"antwort": "5",` ← vor `}` darf kein Komma stehen.
3. **Gerade Anführungszeichen** benutzen: `"` – nicht `„` oder `“`.

Keine Sorge: Wenn etwas nicht stimmt, zeigt die App beim Thema eine Meldung an, **welche Datei** bzw. **welche Frage** das Problem hat. Zum Prüfen hilft auch [jsonlint.com](https://jsonlint.com).

---

## 🆕 Ein neues Thema oder Fach hinzufügen

1. Neue Datei anlegen, z. B. `data/bio/zelle.json`:
   ```json
   {
     "thema": "Die Zelle",
     "fragen": [
       {
         "id": "zelle-01",
         "stufe": 1,
         "typ": "auswahl",
         "frage": "Wo befindet sich die Erbinformation?",
         "optionen": ["Im Zellkern", "In der Zellwand", "Im Zellsaft"],
         "antwort": "Im Zellkern",
         "schritte": ["Die Erbinformation (DNA) liegt im Zellkern."]
       }
     ]
   }
   ```
2. In `data/faecher.json` eintragen – entweder als neues Thema bei einem bestehenden Fach oder als ganz neues Fach:
   ```json
   {
     "id": "bio",
     "name": "Biologie",
     "icon": "🧬",
     "farbe": "#e17055",
     "themen": [
       { "id": "zelle", "name": "Die Zelle", "icon": "🔬", "datei": "data/bio/zelle.json" }
     ]
   }
   ```
   (Das kommt in die Liste `"faecher": [ ... ]` – mit Komma hinter dem vorherigen Fach!)

Fertig – beim nächsten Öffnen erscheint das neue Fach.

### Andere Themen-Arten: Karteikarten und Schreibtrainer

Neben dem Quiz kennt die App zwei weitere Arten. Man erkennt sie am Feld `"art"` ganz oben in der Datei.

**Karteikarten** (`"art": "karten"`) – vorne das Wort, hinten die Übersetzung. Antippen dreht die Karte um, „Gewusst“ merkt sie sich, „Nochmal“ legt sie ein paar Karten weiter nach hinten.
```json
{
  "art": "karten",
  "sprachen": ["English", "Deutsch"],
  "karten": [
    { "id": "v01", "kapitel": 1, "vorne": "reservation", "hinten": "Reservat", "beispiel": "Junior lives on a reservation." }
  ]
}
```
Mit `kapitel` gibt es automatisch Filter wie „Ch. 1–5“. `kapitel: 0` heißt: allgemeines Wort, nur unter „Alle“.

**Schreibtrainer** (`"art": "schreiben"`) – Aufgabe, Hilfen, nützliche Wendungen, eine Sortier-Übung, ein Textfeld (speichert automatisch nur auf dem Gerät), eine Checkliste zum Abhaken und eine Musterlösung.
```json
{
  "art": "schreiben",
  "einleitung": "Kurzer Text über der Aufgabenliste",
  "aufgaben": [
    {
      "id": "tagebuch-1",
      "titel": "My first day",
      "auftrag": "Write a diary entry …",
      "hilfen": ["Leitfrage 1", "Leitfrage 2"],
      "wendungen": [{ "en": "Dear Diary, …", "de": "Liebes Tagebuch, …" }],
      "sortieren": {
        "titel": "Who is it?",
        "anleitung": "Tippe an, wer passt.",
        "spalten": ["Junior", "Rowdy", "both"],
        "karten": [{ "text": "loves comics", "spalte": "both", "warum": "Begründung" }]
      },
      "checkliste": ["Punkt 1", "Punkt 2"],
      "woerter": "150–200",
      "musterHinweis": "Erst selbst schreiben!",
      "muster": "Absatz 1\n\nAbsatz 2"
    }
  ]
}
```
`sortieren` ist optional. In `muster` und `auftrag` trennt eine Leerzeile (`\n\n`) die Absätze. Eine Aufgabe gilt als erledigt, wenn der Text mindestens 20 Wörter hat und alle Haken gesetzt sind.

> 📅 Einen Countdown gibt es für Mathe und Englisch. Die smarte Tagesmission wählt nur Mathe-Aufgaben aus, aber jede beantwortete Quizfrage, auch in Englisch, zählt fürs Tagesziel.

---

## 💻 Die App auf dem Computer testen

Weil die App die Fragen-Dateien nachlädt, funktioniert ein einfacher Doppelklick auf `index.html` **nicht**. Starte stattdessen einen kleinen Webserver im Projektordner:

```powershell
python -m http.server 8000
```

Dann im Browser öffnen: <http://localhost:8000>. Beenden mit `Strg + C`.

**Tipp zum Testen am iPhone im gleichen WLAN:** Die IP-Adresse des PCs herausfinden (`ipconfig`, Zeile „IPv4-Adresse“) und in Safari `http://<IP-Adresse>:8000` öffnen. (Zum Homescreen hinzufügen klappt richtig erst mit der veröffentlichten https-Version.)

---

## 🌍 Kostenlos veröffentlichen mit GitHub Pages

1. **Konto anlegen** auf [github.com](https://github.com) (kostenlos).
2. **Neues Repository** erstellen: oben rechts **+** → *New repository* → Name z. B. `lern-app` → **Public** → *Create repository*.
3. **Dateien hochladen:** Auf der Repository-Seite *uploading an existing file* anklicken und **den Inhalt** des Ordners `Lern-App` (alle Dateien und Ordner `data`, `icons`) hineinziehen → *Commit changes*.
4. **Pages einschalten:** *Settings* → *Pages* → bei *Branch* `main` und Ordner `/ (root)` wählen → *Save*.
5. Nach 1–2 Minuten ist die App online unter
   `https://<dein-benutzername>.github.io/lern-app/`

**Später Änderungen veröffentlichen:** Geänderte Dateien einfach wieder hochladen (gleicher Name überschreibt die alte Datei) oder direkt auf github.com mit dem Stift-Symbol ✏️ bearbeiten. Nach kurzer Zeit ist die neue Version online.

> Für Fortgeschrittene: Statt Hochladen im Browser kann man auch [GitHub Desktop](https://desktop.github.com) oder `git` verwenden.

---

## 📱 Auf dem iPhone / iPad zum Homescreen hinzufügen

1. Die GitHub-Pages-Adresse in **Safari** öffnen.
2. Unten auf das **Teilen-Symbol** (Quadrat mit Pfeil nach oben) tippen.
3. **„Zum Home-Bildschirm“** wählen → *Hinzufügen*.

Jetzt startet die Lern-App wie eine normale App im Vollbild – und funktioniert nach dem ersten Öffnen auch offline.

> Hinweis: Punkte und Fortschritt sind pro Gerät und pro Browser gespeichert. Auf dem iPad startet man also bei 0, wenn man vorher nur auf dem iPhone gespielt hat.

---

## 🎮 So funktionieren die Punkte

| | Punkte |
|---|---|
| Richtige Antwort Stufe ⭐ / ⭐⭐ / ⭐⭐⭐ | 10 / 20 / 30 |
| Serien-Bonus ab 3 richtigen in Folge | +5, +10, +15 … (max. +25) |
| Tipp benutzt | halbe Punkte für diese Frage (Serien-Bonus bleibt) |

Eine Runde hat 10 Fragen. Der **Highscore** pro Thema ist die beste Punktzahl einer vollständigen Runde. **Gemeistert** zählt, wie viele verschiedene Fragen eines Themas schon mindestens einmal richtig beantwortet wurden.

Die Werte kannst du ganz oben in `app.js` ändern (z. B. `FRAGEN_PRO_RUNDE`, oder `TIPP_FAKTOR = 1`, damit Tipps nichts kosten).

---

## 📅 Lernplan bis zur Klassenarbeit

- **Datum der Arbeit:** wird beim ersten Start gefragt und lässt sich über das ⚙️-Zahnrad ändern. Es steht nur auf dem Gerät, nie im Code.
- **Countdown:** „Noch X Tage bis zur Mathe-Arbeit“ und daneben (auf dem iPhone darunter) „… bis zur Englisch-Arbeit“. Jedes Fach hat sein eigenes Datum, einzutragen über den Countdown oder das Zahnrad. Am Tag selbst kommt ein Mutmacher, danach kann man das nächste Datum eintragen. Weitere Fächer bekommen einen Countdown über die Liste `ARBEITEN` in `app.js`.
- **Tagesziel:** 10 Aufgaben pro Tag (`TAGESZIEL`). Jede beantwortete Frage zählt, egal in welchem Modus. Ist das Ziel erreicht, gibt es Konfetti; alles danach zählt als Bonus.
- **Serie:** wie viele Tage am Stück das Tagesziel geschafft wurde.
- **Themen-Stand:** aus den letzten 20 Antworten pro Thema: ✅ *sitzt* (über 80 %), 🟡 *fast* (50–80 %), 🔴 *noch üben* (unter 50 %). Unter 5 Antworten steht dort ✨ *neu*.
- **Tagesmission:** 10 Aufgaben, davon ca. 60 % (`ANTEIL_UEBEN`) aus „noch üben“- und „fast“-Themen. Wer noch übt, bekommt eher leichte Fragen, wer schon fast sicher ist, eher schwere.
