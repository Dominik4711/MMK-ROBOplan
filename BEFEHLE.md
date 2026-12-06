# Terminal-Befehle für ROBOplan

Alle Befehle, die man zum Starten, Testen und Pflegen des Prototyps braucht. Die Befehle gibst du im Terminal ein, auf dem Mac z. B. über *Programme → Dienstprogramme → Terminal* oder in VS Code über *Terminal → Neues Terminal*.

## 1. In den Projektordner wechseln

Alle weiteren Befehle müssen im Projektordner ausgeführt werden.

```bash
cd "Pfad/zum/Ordner/MMK-Low-Fidelity"
```

Tipp: `cd ` tippen (mit Leerzeichen), den Projektordner aus dem Finder ins Terminal ziehen und Enter drücken. In VS Code ist das Terminal meistens schon im richtigen Ordner.

## 2. Prüfen, ob Python installiert ist

```bash
python3 --version
```

Es muss eine Version ab 3.8 erscheinen. Auf dem Mac ist Python meist schon vorhanden. Unter Windows bei Bedarf von python.org installieren und dann `python` statt `python3` verwenden.

## 3. Server starten

```bash
python3 server.py
```

Startet den Testserver auf Port 8000. Im Terminal stehen danach die Adressen:

- **iPad (Testperson):** `http://<IP-Adresse>:8000/ipad`, auf dem Tablet im selben WLAN öffnen
- **Testleitung:** `http://localhost:8000/testleitung`, am Laptop öffnen
- **Auswertung:** `http://localhost:8000/auswertung`

Das Terminalfenster muss offen bleiben, solange getestet wird.

Falls Port 8000 schon belegt ist, einen anderen Port verwenden. Dann ändert sich auch die Adresse:

```bash
python3 server.py --port 8080
```

## 4. Server beenden

Im Terminalfenster, in dem der Server läuft:

```
Ctrl + C
```

Läuft der Server noch irgendwo im Hintergrund und Port 8000 ist belegt, findest du ihn so und beendest ihn:

```bash
lsof -nP -iTCP:8000 -sTCP:LISTEN     # zeigt den Prozess (Spalte PID)
kill <PID>                           # PID durch die angezeigte Nummer ersetzen
```

## 5. IP-Adresse des Laptops herausfinden (Mac)

```bash
ipconfig getifaddr en0
```

Das ist die Adresse für das Tablet. Sie ändert sich bei jedem Netzwerkwechsel. Der Server zeigt sie auch beim Start an.

## 6. Testdaten löschen

Vor dem echten Test die Probesitzungen entfernen. Achtung: Das löscht alle gespeicherten Sitzungen.

```bash
rm -r studien-daten
```

Der Ordner wird beim nächsten Serverstart leer neu angelegt. Alternativ einzelne Sitzungen in der Auswertung per Haken „Ausschließen“ aussortieren.

## 7. Offline-Version neu erzeugen

Nach Änderungen an der App die Einzeldatei für den Versand aktualisieren. Sie funktioniert ohne Server, aber auch ohne Testmodus.

```bash
python3 build_demo.py --output ROBOplan-Export.html
```

## 8. Git: aktuellen Stand holen und eigene Änderungen hochladen

```bash
git pull                              # neuesten Stand von GitHub holen
git switch nutzertest-hifi            # auf den Branch mit dem Nutzertest wechseln
git switch main                       # zurück auf den Hauptstand
git status                            # zeigt, was sich geändert hat
git add -A                            # alle Änderungen vormerken
git commit -m "Kurze Beschreibung"    # Änderungen speichern
git push                              # zu GitHub hochladen
```

Beim ersten Hochladen eines neuen Branches stattdessen:

```bash
git push -u origin <branch-name>
```

Fragt Git nach einem Passwort, gilt dein normales GitHub-Passwort nicht. Am einfachsten lädst du dann über VS Code hoch (Quellcodeverwaltung → „Branch veröffentlichen“ bzw. „Synchronisieren“).
