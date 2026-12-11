# ROBOplan

## Änderungen Jonas

Stand: 05.12.2026. Aus dem Low-Fidelity-Prototyp ist ein High-Fidelity-Prototyp für unseren Nutzertest geworden. Wir wollen herausfinden, ob die einzelnen Personas ihre Use Cases mit ROBOplan schaffen und wie gut ihnen das gelingt. Grundlage sind unsere Unterlagen „Use Cases: Auftragsplanung im Ackerbau“ (UC 1–5) und „MMK Requirements Ackerbaubetrieb“ (Personas P-001 bis P-004, Testkriterien T-001 bis T-003).

Alle Terminal-Befehle zum Starten, Beenden und Aufräumen stehen kurz erklärt in [BEFEHLE.md](BEFEHLE.md).

### So funktioniert der Test

- **Die Testperson** arbeitet auf dem iPad mit der echten App. Vor jeder Aufgabe liest sie einen kurzen Aufgabentext, und die App wird in den Ausgangszustand zurückgesetzt. Am Ende füllt sie auf dem iPad einen Evaluationsbogen aus: Angaben zur Person, SUS, NASA-TLX, Fragen zu unserem Konzept und Freitext.
- **Die Testleitung** sitzt am Laptop. Dort steuert sie den Ablauf, sieht live, was auf dem iPad passiert, zählt Hinweise mit und bewertet jede Aufgabe.
- **Der KI-Assistent und die Robotermeldungen sind simuliert (Wizard of Oz).** Tippt die Testperson auf „KI-Assistent“, sieht die Testleitung das sofort. Sie hört im Raum mit und schickt die Antwort vom Laptop aus. Die Antwort erscheint auf dem iPad und wird vorgelesen. Genauso kann die Testleitung Push-Meldungen eines Roboters mit Antwort-Buttons senden, etwa eine Starkregen-Warnung für UC 4.
- **Gemessen** werden pro Aufgabe Erfolg, Zeit, Taps (davon Taps ohne Wirkung), Navigationspfad, Rücksprünge, Hinweise, KI-Nutzung und die Schwierigkeit aus Sicht der Testperson (SEQ, 1–5, mit optionalem Freitext „Woran ist es gescheitert?“). Die Auswertungsseite fasst alles nach Aufgabe und Persona zusammen und exportiert es als CSV.

### Selbst ausprobieren (ca. 10 Minuten, ein Laptop reicht)

1. Im Projektordner den Server starten (nur Python 3 nötig, sonst keine Installation):
   ```bash
   python3 server.py
   ```
2. Zwei Browserfenster nebeneinander öffnen:
   - **Testleitung:** http://localhost:8000/testleitung
   - **„iPad“:** http://localhost:8000/ipad (zeigt zuerst „Gleich geht’s los“)
3. In der Testleitung auf **Neue Sitzung** klicken, als Teilnehmercode z. B. `Test-Max` eintragen, als Gruppe **Pilot** wählen und eine Persona auswählen, etwa *P-001 Moderne Betriebsleiterin*. Die passenden Aufgaben sind schon angehakt. → **Sitzung starten**.
4. Im iPad-Fenster die Einwilligung bestätigen, **Los geht’s** und dann **Aufgabe starten**.
5. Ein paar Dinge ausprobieren:
   - In der App herumklicken und in der Testleitung zusehen, wie sich Ansicht, Zähler und Ereignisliste aktualisieren.
   - Im iPad-Fenster auf **KI-Assistent** tippen. In der Testleitung wird rechts „Testperson spricht …“ rot. Eine Vorlage anklicken oder die Zifferntaste drücken, um sie zu senden. Die Wizard-Seite gibt es auch einzeln unter http://localhost:8000/wizard, etwa für einen zweiten Laptop.
   - Bei Aufgabe *UC 4 Wetterwarnung* schickt der Wizard die Starkregen-Meldung von Hand, wann es zur Testperson passt (Vorlage 1 bzw. Taste `1`). Auf dem iPad eine Option antippen: Die passende Antwort des Roboters folgt automatisch.
   - Rechts unter **Oberfläche steuern** z. B. eine Störung auslösen, auf **⛈ Unwetterwarnung** schalten, die Zeit vorspulen oder ein Element **hervorheben** und auf dem iPad zusehen, wie sich die App sofort ändert.
   - Eine Aufgabe in der Testleitung bewerten (Erfolg, Mit Hilfe oder Gescheitert), auf dem iPad **Fertig** tippen und die SEQ-Frage beantworten.
6. Zum Schluss den Fragebogen durchklicken und unter http://localhost:8000/auswertung das Ergebnis ansehen.
7. Die eigene Probesitzung in der Auswertung bei **Ausschließen** anhaken, damit sie nicht in die echten Ergebnisse eingeht.

**Mit echtem iPad:** iPad und Laptop ins selbe WLAN bringen (im eduroam klappt das oft nicht, dann einen Hotspot nehmen). Auf dem iPad in Safari `http://<IP-des-Laptops>:8000/ipad` öffnen. Die IP-Adresse zeigt der Server beim Start an. Vorbereitung des iPads, Moderation und Datenschutz stehen in [TESTLEITFADEN.md](TESTLEITFADEN.md).

### Die Wizard-Seite (simulierter KI-Assistent)

Die Person, die den KI-Assistenten spielt, arbeitet mit der Wizard-Seite. Sie ist in der Testleitung rechts eingebettet und unter `http://<IP>:8000/wizard` auch einzeln erreichbar, zum Beispiel für einen zweiten Laptop. Beide Ansichten zeigen denselben Stand.

| Bereich | Was er kann |
| --- | --- |
| **Vorlagen** | Die Antworten zur laufenden Aufgabe stehen oben und sind nummeriert. Ein Klick oder die Taste `1`–`9`/`0` sendet sie sofort. `Leertaste` = „Einen Moment …“, `Esc` = ausblenden, ✎ = vor dem Senden bearbeiten |
| **Folgeantworten** | Tippt die Testperson auf einen Antwort-Button, kommt die passende Antwort automatisch, z. B. Abbrechen → Rückfrage → Bestätigung. Alternativ erscheint sie als Vorschlag, den man mit `Enter` sendet |
| **Zeitplan** | Meldungen kommen zeitgesteuert, z. B. 60 s nach der von Hand gesendeten Starkregen-Warnung (UC 4) „vorsorglich pausiert“, falls die Testperson nicht reagiert. Mit Countdown, **Jetzt** und **Abbrechen** |
| **Zustand auf dem iPad** | Live-Tabelle aller Roboter (Status, Ort, Fortschritt, Restzeit, Gerät, Hubwerk) und der offenen Aufträge, damit die Antworten stimmen |
| **Oberfläche steuern · Szenario** | Störungen auslösen oder beheben, Unwetterwarnung, Zeit vorspulen, Fahrzeuge auf dem Hof bewegen, Anbaugeräte wechseln. Zählt **nicht** als Hilfe |
| **Oberfläche steuern · Hilfe** | Ein Element auf dem iPad orange hervorheben oder die Aufgabenplanung vorausfüllen. Zählt automatisch als **Hinweis**, ein danach erreichter Erfolg gilt als „mit Hilfe“ |

Alle Eingriffe werden protokolliert und erscheinen in der Testleitung im Ereignis-Feed als „Wizard“. Was der Wizard auslöst, zählt nicht als Bedienung der Testperson. Das Szenario wird vor jeder Aufgabe zurückgesetzt und übersteht ein Neuladen des iPads. Details und Tastenkürzel stehen in [TESTLEITFADEN.md](TESTLEITFADEN.md#4-ki-assistent-und-robotermeldungen-wizard-of-oz).

### Personas und Aufgaben

| Persona | Sieht in der App | Aufgaben |
| --- | --- | --- |
| P-001 Moderne Betriebsleiterin | alle Bereiche inklusive Verwaltung (Flächen- und Roboterdaten) und Benutzerverwaltung | T-001, T-002, T-003, UC 1, UC 2, UC 3, UC 4 Wetter |
| P-002 Erfahrener Landwirt | alle Bereiche außer Benutzerverwaltung; Verwaltung mit Flächen- und Roboterdaten | T-003, UC 1, UC 4 Wetter, UC 4 Befehl, UC 5 |
| P-003 Unerfahrene Hilfskraft | Übersicht, Ackerschläge und Roboter; kein Zugriff auf Disposition und Verwaltung | T-001, T-003, UC 5 |
| P-004 Lohnunternehmer | alle Bereiche außer Benutzerverwaltung; Verwaltung mit Flächen- und Roboterdaten | T-002, UC 1, UC 3 |

Die Rollensteuerung dient dem Prototyp-Test und blendet Bereiche im Browser ein oder aus; sie ist keine serverseitige Sicherheitsgrenze.

Aufgabentexte, Erfolgskriterien und eine Liste, was der Prototyp aus den Use Cases noch nicht abbildet, stehen in [TESTLEITFADEN.md](TESTLEITFADEN.md#3-personas-und-aufgaben). Aufgaben, Fragebogen und KI-Vorlagen ändert ihr in [studie/konfiguration.js](studie/konfiguration.js). Das geht ohne Programmierkenntnisse, die Datei ist kommentiert.

### Was neu ist

| Datei | Zweck |
| --- | --- |
| [server.py](server.py) | Kleiner Webserver: liefert die App aus, steuert den Testablauf, speichert die Daten in `studien-daten/` und exportiert CSV-Dateien |
| [studie/konfiguration.js](studie/konfiguration.js) | Personas, Aufgaben, Erfolgskriterien, Fragebogen, Vorlagen für den KI-Assistenten mit Folgeantworten und Zeitplan, Ziele zum Hervorheben |
| [studie/teilnehmer.js](studie/teilnehmer.js), [studie/teilnehmer.css](studie/teilnehmer.css) | Testmodus auf dem iPad: Aufgabenkarten, Aufgabenleiste unten, Protokollierung, KI-Fenster, Fragebogen. Wird nur mit `app.html?studie=1` geladen |
| [studie/testleitung.html](studie/testleitung.html), [studie/leitung.js](studie/leitung.js) | Konsole für die Testleitung: Ablauf, Live-Beobachtung, Notizen, Bewertung; KI-Steuerung als eingebettete Wizard-Seite |
| [studie/wizard.html](studie/wizard.html), [studie/wizard.js](studie/wizard.js) | Wizard-Seite für den simulierten KI-Assistenten (`/wizard`): Vorlagen der laufenden Aufgabe mit Tastenkürzeln, automatische Folgeantworten, zeitgesteuerte Meldungen, Live-Zustand des iPads, Oberfläche steuern (Störungen, Wetter, Zeit, Hof, Hervorheben, Vorausfüllen) |
| [studie/welt.js](studie/welt.js) | Setzt auf dem iPad das vom Wizard gesteuerte Szenario und die Hilfen um |
| [studie/auswertung.html](studie/auswertung.html) | Ergebnisse nach Aufgabe und Persona, SUS, NASA-TLX, Konzeptfragen, Freitexte, CSV-Export |
| [TESTLEITFADEN.md](TESTLEITFADEN.md) | Anleitung für die Testdurchführung |
| [.gitignore](.gitignore) | Hält die Testdaten (`studien-daten/`) aus Git heraus |

### Was sich an der App geändert hat

- **„Demo“- und „simuliert“-Hinweise entfernt.** Auf dem iPad sollen die Testpersonen ein echtes Produkt vor sich haben, zum Beispiel beim KI-Assistenten, bei der Planübernahme und auf der Kontoseite.
- **Kopfzeile auf iPad-Breite korrigiert.** Bei 1180–1194 px im Querformat hat das ROBOplan-Logo den Menüpunkt „Disposition“ verdeckt.
- **Fahrzeuge auf dem Hof lassen sich jetzt manuell bedienen.** Das wird für UC 5 (Gerätewechsel, Unterlenker heben) gebraucht. Vorher war die manuelle Steuerung nur auf dem Feld möglich.
- **Texte auf dem iPad sind besser lesbar.** Kleine Beschriftungen haben auf Tablet-Bildschirmen eine Mindestgröße, und zurückhaltende Hilfstexte sind kontrastreicher.
- **Hintergründe und Karten sind besser unterscheidbar.** Die Seitenfläche ist stärker abgesetzt, die Kopfzeile erhält einen eigenen Flächenton und Kartenrahmen sind auf allen Bereichen deutlicher.
- **Kopfzeile und multimodaler Assistent sind klarer.** Die Kopfzeile benötigt weniger Höhe, ohne die mindestens 44 px hohen Menüpunkte zu verkleinern. Roboterstatus und Uhrzeit stehen auf eigenen Flächen; der KI-Assistent ist als Spracheingabe hervorgehoben.
- **Betriebs- und Maschinenkennzahlen sind unter „Verwaltung“ gebündelt.** Die Betriebsleitung und Landwirte sehen Flächenleistung, Ertrag und Roboterdaten. Für UC 3 sehen im Nutzertest auch Lohnunternehmen die Flächenkennzahlen (Rolle `machines` zeigt weiterhin nur Verbrauch, Ausfallquote, Stillstand und Wartungsstatus). Die Kennzahlen sind Beispieldaten ohne Verbindung zu realen Maschinen.
- **Navigation ist gleichmäßig verteilt.** Alle fünf Menüpunkte passen sich gleich breit an den verfügbaren Platz an. Der aktive Reiter nutzt wieder die vorherige farbige Flächenhervorhebung statt eines zusätzlichen starken Rahmens.
- **Roboterkacheln auf der Übersicht sind klarer strukturiert.** Anbaugerät, Zustand, Einsatzort, Fortschritt und Restzeit sind geordnet; die Minikarte bleibt rechts, und Auswahl sowie „Weitere Infos“ sind besser erkennbar.
- **Übersicht, Flottenliste und Roboterseite werden live aktualisiert.** Bisher wurden sie nur einmal beim Laden aufgebaut. Jetzt zeichnen sie sich neu, wenn sich Störungen, Fortschritt, Position oder Anbaugerät ändern. Das Aussehen ist unverändert.
- **Server stabiler:** Er nimmt mehr gleichzeitige Verbindungen an. Vorher blieb das iPad nach dem Zurücksetzen manchmal leer.
- **`bootstrap.js` lädt den Testmodus bei `?studie=1` nach.** Ohne diesen Parameter verhält sich die App wie vorher, auch die Offline-Datei `ROBOplan-Export.html`. Die beiden Exportdateien sind neu erzeugt.

## Aufbau der App

- `index.html`: Startseite mit iPad-Rahmen; die gewählte Seite bleibt beim Neuladen erhalten.
- `app.html`: gemeinsame Grunddatei mit Navigation und Dialog.
- `pages/`: HTML-Inhalte der App-Seiten, darunter die Kennzahlenansicht `verwaltung.html`.
- `styles.css`: gemeinsames Layout und Gestaltung.
- `bootstrap.js`: lädt die Unterseiten über den Webserver.
- `app.js`: gemeinsame Daten, Karten, Navigation und Interaktionen.
- `preview.html`: Weiterleitung auf die neue Startseite.

Über einen Webserver öffnen, z. B. `/mmk/`. Ohne Geräte-Rahmen ist die Anwendung unter `/mmk/app.html` erreichbar. Die Unterseiten sind HTML-Fragmente und werden in die Grunddatei eingebunden. Beim Reiterwechsel bleiben Kartenansichten und Zustand erhalten.

## Versand als einzelne HTML-Datei

`ROBOplan-Export.html` enthält die gesamte Anwendung inklusive aller Unterseiten, Gestaltung, JavaScript und Kamerabild. Die Datei kann einzeln verschickt und im Browser geöffnet werden; ein Webserver ist nicht erforderlich. Der externe Link zu wetter.de benötigt Internet.

Nach Änderungen neu exportieren:

```bash
python3 build_demo.py --output ROBOplan-Export.html
```

## Disposition

Der lokale Demo-Vorschlag berücksichtigt Prioritäten, Gerätewechsel und Fahrwege. „Vorschlag zurücksetzen“ stellt den vorherigen Plan wieder her. Im Oberflächenprototyp lassen sich Aufträge mit der Maus oder nach kurzem Festhalten auf Touchgeräten aufnehmen. Ablageflächen zeigen das Zurücklegen in den Aufgabenspeicher und das Löschen; beide Aktionen sind rückgängig machbar. Die Karte kann zugunsten einer breiteren Zeitleiste ausgeblendet werden.

„Einsatzplan übernehmen“ speichert den Plan im Browser. Die Übertragung wird simuliert; es ist kein Roboterbackend angebunden. Beim erneuten Öffnen im selben Browser wird der gespeicherte Plan geladen.
