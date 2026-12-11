# Leitfaden Nutzertest ROBOplan

Mit diesem Aufbau prüfen wir, ob die verschiedenen Nutzerrollen ihre Use Cases mit ROBOplan erledigen können und wie gut ihnen das gelingt. Die Testperson arbeitet auf dem iPad. Die Testleitung steuert den Ablauf von einem Laptop aus und übernimmt dort auch die Antworten des KI-Assistenten (Wizard of Oz).

## 1. Aufbau

| Gerät | Adresse | Wer |
| --- | --- | --- |
| Laptop (Server) | `python3 server.py` im Projektordner starten | Testleitung |
| iPad | `http://<IP-des-Laptops>:8000/ipad` | Testperson |
| Laptop | `http://localhost:8000/testleitung` | Testleitung (Ablauf, KI-Assistent eingebettet) |
| Zweiter Laptop (optional) | `http://<IP>:8000/wizard` | Person, die den KI-Assistenten spielt |
| Laptop / zweiter Rechner | `http://<IP>:8000/auswertung` | Auswertung |

Die IP-Adresse wird beim Start des Servers angezeigt. iPad und Laptop müssen im selben WLAN sein. Im Hochschul-WLAN (eduroam) sind Geräte oft voneinander abgeschirmt. Nutzt dann einen eigenen Router oder einen Hotspot. Benötigt wird nur Python 3, es gibt keine weiteren Abhängigkeiten.

Testleitungs-Konsole und KI-Steuerung lassen sich auch auf zwei Rechnern öffnen, zum Beispiel einer für die Moderation und einer für die Person, die den KI-Assistenten spielt. Beide sehen denselben Stand.

### iPad vorbereiten (einmalig)

1. Die iPad-Adresse in Safari öffnen, dann *Teilen → Zum Home-Bildschirm*. Die App startet so ohne Adressleiste im Vollbild.
2. *Einstellungen → Anzeige & Helligkeit → Automatische Sperre: Nie*.
3. *Einstellungen → Bedienungshilfen → Geführter Zugriff* aktivieren. Mit dreimaligem Drücken der Seitentaste bleibt die Testperson in der App.
4. Ton laut stellen, damit der KI-Assistent vorlesen kann. Den Stummschalter beachten.
5. Für Videoaufnahmen: das iPad per Kabel an einen Mac anschließen und in QuickTime *Neue Filmaufnahme* mit dem iPad als Quelle wählen. Alternativ die Bildschirmaufnahme im Kontrollzentrum nutzen.

## 2. Ablauf einer Sitzung

1. **Neue Sitzung** in der Testleitung: Teilnehmercode (wird automatisch vorgeschlagen), Gruppe (tatsächlicher Hintergrund der Testperson), Persona (P-001 bis P-004) und Aufgaben festlegen. Die Aufgaben sind passend zur Persona vorausgewählt. Mit „Reihenfolge mischen“ verteilt ihr Lerneffekte über die Aufgaben.
2. Das iPad setzt sich automatisch zurück und zeigt die **Begrüßung mit Einwilligung**. Die Testperson ist als Persona der Rolle angemeldet (z. B. Otto Hilfsarbeiter). Sie sieht nur die Bereiche, für die ihre Rolle Rechte hat.
3. Pro Aufgabe:
   - Die Testperson liest den Aufgabentext und tippt auf **Aufgabe starten**. Ab da läuft die Zeit.
   - Unten auf dem iPad bleibt eine Leiste mit **Aufgabe zeigen**, **Fertig** und **Aufgeben** sichtbar.
   - Die Testleitung sieht live: Zeit, Taps, Taps ohne Wirkung, Ansichten, Rücksprünge, KI-Anfragen und ob das automatische Erfolgskriterium erreicht ist.
   - Die Testleitung zählt gegebene **Hinweise** mit, schreibt **Notizen** (die Schnell-Chips helfen) und **bewertet**: Erfolg, Mit Hilfe oder Gescheitert.
   - Danach beantwortet die Testperson die **SEQ-Frage** (1 = sehr schwierig, 5 = sehr einfach) und kann darunter optional notieren, woran es gescheitert ist.
   - Vor jeder Aufgabe wird die App in den Ausgangszustand gesetzt. So hat jede Testperson dieselben Startbedingungen.
4. Nach der letzten Aufgabe folgt der **Evaluationsbogen** auf dem iPad: Angaben zur Person, SUS (10 Fragen), NASA-TLX in der Rohfassung (6 Skalen), Fragen zum Konzept und Freitexte. Aufgaben, SEQ und Fragebogen siezen die Testperson.
5. **Sitzung beenden**. Alle Daten sind gespeichert.

Die Testleitung kann jederzeit eingreifen: eine Aufgabe beenden, zu einer Aufgabe springen bzw. sie wiederholen, die App auf dem iPad neu laden oder zurücksetzen. Lädt das iPad versehentlich neu, macht es an derselben Stelle weiter.

### Moderation

- Lautes Denken zu Beginn kurz vormachen. Während der Aufgabe nur neutral nachfragen („Was erwartest du hier?“).
- Erst helfen, wenn die Testperson länger feststeckt. Jeden Hinweis mit **+ Hinweis** zählen.
- Die Bewertung „Erfolg“ gilt nur ohne Hilfe. Für Aufgaben mit mündlicher Antwort (Roboterstatus, Feldhistorie) prüft die Testleitung die Antwort selbst.

## 3. Personas und Aufgaben

Grundlage sind die Unterlagen „Use Cases: Auftragsplanung im Ackerbau“ (UC 1–5) und „MMK Requirements Ackerbaubetrieb“ (Personas, T-001 bis T-003). Beim Anlegen einer Sitzung wählt ihr die Persona aus. Die Testperson ist dann mit deren Rechten angemeldet, und die passenden Aufgaben sind vorausgewählt.

| Persona | Rechte in der App | Aufgaben (vorausgewählt) |
| --- | --- | --- |
| P-001 Moderne Betriebsleiterin (Lena Hofmann) | alle Bereiche inklusive Verwaltung (Flächen- und Roboterdaten) und Benutzerverwaltung | T-001, T-002, T-003, UC 1, UC 2, UC 3, UC 4 Wetter |
| P-002 Erfahrener Landwirt (Heinrich Brandt) | alle Bereiche außer Benutzerverwaltung; Verwaltung mit Flächen- und Roboterdaten | T-003, UC 1, UC 4 Wetter, UC 4 Befehl, UC 5 |
| P-003 Unerfahrene Hilfskraft (Tim Krüger) | Übersicht, Ackerschläge und Roboter; kein Zugriff auf Disposition und Verwaltung | T-001, T-003, UC 5 |
| P-004 Lohnunternehmer (Karl Wiesner) | alle Bereiche außer Benutzerverwaltung; Verwaltung mit Flächen- und Roboterdaten | T-002, UC 1, UC 3 |

| Aufgabe | Erfolgskriterium | Prüfung |
| --- | --- | --- |
| T-001 Betriebszustände erkennen | Zustände von AgBot · 1 (festgefahren), FarmDroid · 2 (hackt) und AgBot · 2 (Saatgut fast leer) nennen, ohne die Ansicht zu wechseln | Testleitung; Ansichtswechsel stehen im Pfad |
| T-002 Auftragsfortschritt finden | Roboter 2 = FarmDroid · 1: 32 % erledigt | Testleitung |
| T-003 Störung zuordnen | AgBot · 1, festgefahren | Testleitung |
| UC 1 Auftrag über die Schlagkartei | Säen auf dem Mühlenkamp, Priorität „Zeitnah“, Fahrzeug zugewiesen | automatisch; dazu beobachten, ob der Einstieg über die Schlagkartei erfolgt |
| UC 2 Reihenfolge vorschlagen lassen | Vorschlag eingeholt, Grubbern auf dem Sonnenstück angelegt | automatisch und Wizard |
| UC 3 Neu-Wirtschaftlichkeit | Raps 2024: Ertrag 3,3 t/ha, Umsatz 1.730 €/ha genannt (Verwaltung → Ertrag und Umsatz im Jahresvergleich) | Testleitung |
| UC 4 Wetterwarnung | Auf die Meldung von AgBot · 2 reagiert (Pausieren, Fortsetzen oder Abbrechen) | automatisch und Wizard |
| UC 4 Spontaner Befehl | Arbeitstiefe 8 cm angewiesen, Wiederholung bestätigt | automatisch und Wizard |
| UC 5 Historische Arbeitsparameter abfragen | Letztes Grubbern auf der Bachwiese (JD 6R 215): 5 cm Arbeitstiefe, 14 km/h (Schlagkartei → Letzte Arbeiten → Details) | Testleitung |

Die Konsole zeigt zu jeder Aufgabe den Bezug zu Use Case, Anforderung und Bedarf, das Erfolgskriterium und einen Hinweis für den Wizard. Die Fragen zum Konzept im Evaluationsbogen folgen den Bedürfnissen N-001 bis N-015.

**Was der Prototyp aus den Use Cases nicht abbildet** und was die Testleitung deshalb per Wizard oder gar nicht abdeckt:

- UC 1: Warnung bei nicht sinnvoller Maßnahme und Alternativen, wenn keine Maschine frei ist. Beides nur als Wizard-Antwort möglich.
- UC 2: Es gibt kein Planungsmenü für mehrere Maßnahmen. Den Reihenfolgevorschlag liefert der KI-Assistent.
- UC 4: Push-Meldungen und Rückfragen kommen vom Wizard. Einen echten Anruf gibt es nicht.
- P-004: Die Kundenauswahl ändert nur den angezeigten Namen. Kundenspezifische Rechte werden nicht getestet.

## 4. KI-Assistent und Robotermeldungen (Wizard of Oz)

Der Assistent wird über die **Wizard-Seite** gesteuert. Es gibt sie auf zwei Wegen:

- **Eigenes Fenster:** `http://<IP>:8000/wizard`, am besten auf einem zweiten Laptop. Eine Person moderiert, die andere spielt den Assistenten.
- **Eingebettet:** als rechte Spalte der Testleitung, wenn ihr zu zweit an einem Laptop testet oder allein moderiert.

Beide Ansichten zeigen denselben Stand. Was eine Person sendet, sieht die andere sofort.

### Aufbau der Wizard-Seite

- **Mikrofonstatus oben links:** Rot bedeutet „Testperson spricht …“, gelb „wartet auf Antwort“, jeweils mit Sekundenzähler. Die Testleitung hört im Raum mit, es wird kein Mikrofon aufgenommen.
- **Vorlagen:** Die Vorlagen der **laufenden Aufgabe** stehen oben und sind nummeriert, darunter die allgemeinen. Alle anderen sind eingeklappt. Ein **Klick sendet sofort**, **✎** übernimmt die Vorlage zum Bearbeiten, mit Absender und Buttons.
- **Automatischer Ablauf:** zeigt geplante Meldungen mit Countdown und gesendete Folgeantworten. Jede geplante Meldung lässt sich mit **Jetzt** sofort senden oder **abbrechen**.
- **Zustand auf dem iPad:** Status, Ort, Fortschritt und Hubwerk aller Roboter, offene und neu angelegte Aufträge und der Planstatus. Er wird live aktualisiert, sodass Antworten auch nach Änderungen der Testperson stimmen.
- **Verlauf:** alle Nachrichten und Reaktionen mit Quelle (Assistent, Zeitplan, Folgeantwort, Testperson).

### Tastenkürzel

Sie gelten, solange kein Eingabefeld ausgewählt ist. Die Übersicht öffnet sich über den Knopf **⌨ Kürzel**.

| Taste | Wirkung |
| --- | --- |
| `1` … `9`, `0` | Nummerierte Vorlage sofort senden |
| `Leertaste` | „Einen Moment …“: Denkanimation auf dem iPad |
| `Enter` | Vorgeschlagene Folgeantwort senden |
| `Esc` | Antwort auf dem iPad ausblenden bzw. Eingabefeld verlassen |
| `T` / `A` | In „Was hat die Testperson gesagt?“ bzw. „Eigene Antwort“ springen |
| `⌘`/`Strg` + `Enter` | Eigene Antwort senden (im Textfeld) |

### Folgeantworten und Zeitplan

- **Folgeantworten:** Antwort-Buttons kennen ihre passende Antwort. Tippt die Testperson zum Beispiel „Abbrechen“, kommt automatisch die Rückfrage, nach „Pausieren“ die Bestätigung. Mit **„Folgeantworten automatisch senden“** (Verzögerung einstellbar, Standard 1,5 s) läuft das ohne Zutun. Ist der Haken aus, erscheint die Folgeantwort als **Vorschlag**, den ihr mit `Enter` sendet oder verwerft.
- **Zeitplan:** Bei *UC 4 Wetterwarnung* kommt die Starkregen-Meldung automatisch 20 s nach Aufgabenstart. Reagiert die Testperson danach 60 s lang nicht, folgt automatisch „vorsorglich pausiert“. Sobald sie reagiert, entfällt diese Meldung. Sendet ihr eine geplante Vorlage vorher von Hand, wird die geplante nicht noch einmal geschickt.
- **Antwort per Sprache:** Antwortet die Testperson nicht per Button, sondern spricht, sendet ihr die passende Bestätigung selbst. Sie steht oben unter „Für diese Aufgabe“.

### Oberfläche steuern

Die Karte **„Oberfläche steuern“** auf der Wizard-Seite verändert, was die Testperson auf dem iPad sieht. Jeder Eingriff wird mit Uhrzeit protokolliert und in der Testleitung im Ereignis-Feed als „Wizard“ angezeigt.

**Szenario** verändert die simulierte Welt. Es zählt **nicht** als Hilfe.

| Bereich | Wirkung auf dem iPad |
| --- | --- |
| Störung | Roboter wird festgefahren, erkennt ein Hindernis, verliert die Verbindung, hat wenig Akku oder Tank oder wenig Saatgut. Mit „Keine Störung“ wird sie behoben, auch die festgefahrene Störung von AgBot · 1 aus dem Ausgangszustand. Übersicht, Statusampel, Flottenliste, Roboterseite und Fehlerspeicher passen sich sofort an. |
| Wetter | „Unwetterwarnung“ zeigt Warnhinweis, Gewitter, Stundenwerte und eine Unwetterzelle im Regenradar über „An den Pappeln“. Passt zur Starkregen-Meldung in UC 4. |
| Zeit | „+15 min“ bzw. „+1 h“ bringt alle laufenden Aufträge voran, gestörte oder pausierte Roboter bleiben stehen. „Auftrag fertig“ setzt einen Auftrag auf 100 %. |
| Hof | Ein Fahrzeug auf dem Hof fährt sichtbar zur Maschinenhalle, zur Werkstatt oder zur Hofausfahrt (UC 5). |
| Gerät | Anbaugerät an- oder abbauen. Beim ARION 640 endet damit die Rüstzeit. |

Das Szenario wird mit jeder Aufgabe, vor der die App zurückgesetzt wird, wieder auf den Ausgangszustand gestellt. Lädt das iPad mitten in einer Aufgabe neu, bleibt es erhalten. Wichtig: Die Vorlagen des Assistenten beschreiben den Ausgangszustand. Habt ihr das Szenario geändert, passt die Antwort mit ✎ an.

**Hilfe auf dem iPad** zählt automatisch als **Hinweis**. Wird danach das Erfolgskriterium erreicht, gilt die Aufgabe als „mit Hilfe“ gelöst, sofern die Testleitung nichts anderes bewertet.

- **Hervorheben:** Ein Element pulsiert orange mit kurzem Text („Hier tippen“ oder eigener Text), bis die Testperson es antippt, höchstens 9 Sekunden. Mit „vorher dorthin wechseln“ öffnet sich die passende Seite. Ist das Element nicht zu sehen, meldet der Wizard das zurück. Die Ziele stehen in `konfiguration.js` unter `hervorhebenZiele`.
- **Planung vorausfüllen:** öffnet die Aufgabenplanung mit Feld, Arbeit und Priorität und dem Hinweis „Vom KI-Assistenten vorbereitet“. Auf Wunsch kündigt der Assistent das an. Übertragen muss die Testperson selbst, protokolliert wird, ob sie es tut.

Antwortet ruhig und knapp, möglichst gleich bei allen Testpersonen. Fragen außerhalb des Konzepts beantwortet ihr mit „Dabei kann ich dir leider noch nicht helfen.“ (Taste für „Allgemein“). Die Vorlagen orientieren sich an den Daten der App: Wetter, festgefahrener AgBot · 1, FarmDroid · 1 mit 32 % Fortschritt und noch 2 h 10 min Laufzeit. Vorlagen, Folgeantworten und Zeitplan pflegt ihr in [studie/konfiguration.js](studie/konfiguration.js) (Felder `aufgaben`, `folge`, `zeitplan`).

## 5. Was gemessen wird

| Messgröße | Quelle |
| --- | --- |
| Aufgabenerfolg | Bewertung der Testleitung. Ohne Bewertung zählt das automatische Kriterium, oder „gescheitert“, wenn die Testperson aufgegeben hat |
| Bearbeitungszeit, Zeit bis zum Erfolgskriterium | Server-Zeitstempel |
| Taps (mit Wirkung, ohne Wirkung, auf deaktivierte Elemente, Karte), Wischen | iPad |
| Ansichtspfad, Ansichtswechsel, Rücksprünge, verweigerte Zugriffe | iPad |
| Hinweise, Notizen | Testleitung |
| SEQ je Aufgabe (mit Kommentar), SUS, Raw-TLX, Konzeptfragen, Freitext, Angaben zur Person | Testperson |
| KI-Nutzung: Anfragen, Antworten, Transkripte, angenommene Aktionen | iPad und Testleitung |

Die **Auswertung** zeigt Erfolgsquoten je Aufgabe und Rolle, Zeiten, Fehlbedienungen, SEQ, SUS und TLX sowie die Konzeptfragen und Freitexte. Filter nach Rolle und Gruppe sind möglich. Pilotsitzungen lassen sich ausschließen. Für SPSS, R oder Excel gibt es CSV-Exporte (Semikolon, Dezimalkomma).

## 6. Anpassen

Aufgaben, Erfolgskriterien, Rollen, Fragebogen und KI-Vorlagen stehen in [studie/konfiguration.js](studie/konfiguration.js). Jede Aufgabe hat einen Text, eine Startseite und eine kurze Prüffunktion für das automatische Erfolgskriterium. Nach einer Änderung das iPad und die Testleitung neu laden.

Startet nach jeder Änderung einen Pilottest mit einer Person aus dem Team und schließt die Pilotsitzung danach in der Auswertung aus.

## 7. Datenschutz

- Gespeichert werden nur Teilnehmercodes, keine Namen. Die Liste, welcher Code zu welcher Person gehört, führt ihr getrennt und auf Papier.
- Die Daten liegen lokal in `studien-daten/`. Der Ordner ist von Git ausgeschlossen und über den Server nicht abrufbar.
- Freitextfelder in der App, etwa ein Benutzername, werden nur mit ihrer Länge protokolliert, nicht mit ihrem Inhalt.
- Eine schriftliche Einwilligung nach den Vorgaben der Hochschule ersetzt die Bestätigung auf dem iPad nicht.
