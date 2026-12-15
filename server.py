"""ROBOplan-Nutzertest: Webserver, Ablaufsteuerung und Datenspeicher.

Start:   python3 server.py            (Port 8000)
         python3 server.py --port 8080

Nur Python-Standardbibliothek. iPad und Testleitungsrechner müssen im selben
WLAN sein. Die Adressen werden beim Start ausgegeben.

Datenfluss
- iPad (app.html?studie=1) und Testleitung (/testleitung) verbinden sich per
  Server-Sent Events mit /api/strom und erhalten darüber den Sitzungsstand,
  KI-Antworten und Live-Ereignisse.
- Beide Seiten ändern den Ablauf über POST /api/sitzung. Der Server ist die
  einzige Quelle für Phase, Zeiten und Ergebnisse; Zeitstempel setzt der Server.
- Rohereignisse (Taps, Ansichten, Aktionen) gehen per POST /api/protokoll in
  studien-daten/<sitzung>.ereignisse.jsonl.
"""
import argparse
import csv
import io
import json
import mimetypes
import os
import queue
import re
import socket
import threading
import time
import uuid
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'studien-daten'
LOCK = threading.RLock()
CLIENTS = []  # [{'rolle': 'ipad'|'leitung', 'q': Queue}]
STATE = {'sitzung': None}
# Wizard of Oz: Einstellungen, gesendete Nachrichten (für Folgeantworten der Buttons),
# geplante Meldungen (Zeitplan und automatische Folgeantworten) und Live-Zustand des iPads.
WIZARD = {'autoFolge': True, 'verzoegerungMs': 1500, 'vorlesen': True}
NACHRICHTEN = {}
GEPLANT = []
LIVE = {'zustand': None, 'zeit': None, 'vorschlag': None}
# „Welt“ des Szenarios, vom Wizard gesteuert: Wetter und pro Roboter Störung, Fortschritt, Ort, Gerät.
STATE['welt'] = {'wetter': 'normal', 'roboter': {}}
STOERUNGEN = ('festgefahren', 'hindernis', 'verbindung', 'akku', 'saatgut', 'keine')
WETTER = ('normal', 'unwetter')
ORTE = ('hofplatz', 'maschinenhalle', 'werkstatt', 'hofausfahrt')
PHASES = ('willkommen', 'intro', 'laeuft', 'seq', 'fragebogen', 'danke', 'beendet')
BLOCKED = ('studien-daten', '.git', '.claude')


def now_ms():
    return int(time.time() * 1000)


def iso(ms):
    if not ms:
        return ''
    return time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(ms / 1000))


# ---------------------------------------------------------------- Speicher
def session_path(sid):
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', sid or ''):
        raise ValueError('Ungültige Sitzungs-ID')
    return DATA / (sid + '.json')


def save_session(s):
    DATA.mkdir(exist_ok=True)
    path = session_path(s['id'])
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding='utf-8')
    os.replace(tmp, path)
    (DATA / 'aktiv.json').write_text(json.dumps({'id': s['id'] if s['phase'] != 'beendet' else None}), encoding='utf-8')


def load_session(sid):
    return json.loads(session_path(sid).read_text(encoding='utf-8'))


def all_sessions():
    if not DATA.exists():
        return []
    out = []
    for p in sorted(DATA.glob('*.json')):
        if p.name == 'aktiv.json':
            continue
        try:
            out.append(json.loads(p.read_text(encoding='utf-8')))
        except (OSError, ValueError):
            pass
    out.sort(key=lambda s: s.get('erstellt', 0))
    return out


def append_events(sid, events):
    DATA.mkdir(exist_ok=True)
    with open(DATA / (sid + '.ereignisse.jsonl'), 'a', encoding='utf-8') as fh:
        for ev in events:
            fh.write(json.dumps(ev, ensure_ascii=False) + '\n')


def restore_active():
    try:
        sid = json.loads((DATA / 'aktiv.json').read_text(encoding='utf-8')).get('id')
        if sid:
            STATE['sitzung'] = load_session(sid)
    except (OSError, ValueError):
        pass


# ---------------------------------------------------------------- Verteilung
def broadcast(event, payload, rolle=None):
    msg = 'event: %s\ndata: %s\n\n' % (event, json.dumps(payload, ensure_ascii=False))
    with LOCK:
        for c in CLIENTS:
            if rolle is None or c['rolle'] == rolle:
                c['q'].put(msg)


def device_status():
    with LOCK:
        return {'ipad': sum(c['rolle'] == 'ipad' for c in CLIENTS),
                'leitung': sum(c['rolle'] == 'leitung' for c in CLIENTS)}


def push_state():
    broadcast('sitzung', STATE['sitzung'])


# ---------------------------------------------------------------- Ablauf
def new_result(task):
    return {'id': task['id'], 'titel': task.get('titel', task['id']), 'start': None, 'ende': None,
            'dauerMs': None, 'ergebnis': None, 'bewertung': None, 'autoErfolg': False,
            'autoErfolgNachMs': None, 'seq': None, 'seqSkala': None, 'seqKommentar': '', 'hinweise': 0, 'metriken': None, 'notizen': []}


def enter_intro(s, index):
    if index >= len(s['aufgaben']):
        s['phase'], s['index'] = 'fragebogen', None
    else:
        s['phase'], s['index'] = 'intro', index
        if s['aufgaben'][index].get('zuruecksetzen', True):
            welt_zuruecksetzen()


def finish_running(s, ergebnis):
    r = s['ergebnisse'][s['index']]
    r['ende'] = now_ms()
    r['dauerMs'] = r['ende'] - r['start'] if r['start'] else None
    r['ergebnis'] = ergebnis
    s['phase'] = 'seq'


def apply_action(body):
    """Ändert den Sitzungsstand. Gibt (status, antwort) zurück."""
    a = body.get('aktion')
    s = STATE['sitzung']
    if a == 'neu':
        aufgaben = [t for t in body.get('aufgaben', []) if isinstance(t, dict) and t.get('id')]
        if not aufgaben:
            return 400, {'fehler': 'Keine Aufgaben ausgewählt'}
        if s and s['phase'] not in ('beendet',):
            s['phase'] = 'beendet'
            s['beendet'] = now_ms()
            save_session(s)
        code = re.sub(r'[^A-Za-z0-9_-]', '', str(body.get('teilnehmer', '')))[:20] or 'P'
        sid = time.strftime('%Y%m%d-%H%M%S') + '-' + code
        s = {'id': sid, 'teilnehmer': code, 'name': str(body.get('name', '')).strip()[:80], 'gruppe': str(body.get('gruppe', ''))[:60],
             'rolle': str(body.get('rolle', 'admin')), 'notiz': str(body.get('notiz', ''))[:500],
             'rollenrechte': bool(body.get('rollenrechte', True)), 'erstellt': now_ms(), 'beendet': None,
             'phase': 'willkommen', 'index': None, 'einwilligung': None, 'aufgaben': aufgaben,
             'ergebnisse': [new_result(t) for t in aufgaben], 'fragebogen': None, 'ki': [],
             'notizen': [], 'ausgeschlossen': False}
        STATE['sitzung'] = s
        welt_zuruecksetzen()
    elif not s:
        return 409, {'fehler': 'Keine aktive Sitzung'}
    elif a == 'beginnen':
        if s['phase'] != 'willkommen':
            return 409, {'fehler': 'Falsche Phase'}
        s['einwilligung'] = now_ms() if body.get('einwilligung') else None
        enter_intro(s, 0)
    elif a == 'start':
        if s['phase'] != 'intro' or body.get('index', s['index']) != s['index']:
            return 409, {'fehler': 'Falsche Phase'}
        r = s['ergebnisse'][s['index']]
        r.update({'start': now_ms(), 'ende': None, 'dauerMs': None, 'ergebnis': None,
                  'autoErfolg': False, 'autoErfolgNachMs': None, 'metriken': None})
        s['phase'] = 'laeuft'
        zeitplan_starten(s)
    elif a == 'fertig':
        if s['phase'] != 'laeuft' or body.get('index') != s['index']:
            return 409, {'fehler': 'Falsche Phase'}
        finish_running(s, 'aufgegeben' if body.get('ergebnis') == 'aufgegeben' else 'fertig')
    elif a == 'auto':
        i = body.get('index')
        if isinstance(i, int) and 0 <= i < len(s['ergebnisse']):
            r = s['ergebnisse'][i]
            if not r['autoErfolg'] and r['start']:
                r['autoErfolg'] = True
                r['autoErfolgNachMs'] = now_ms() - r['start']
                r['autoErfolgMitHilfe'] = r.get('eingriffeHilfe', 0) > 0
    elif a == 'metriken':
        i = body.get('index')
        if isinstance(i, int) and 0 <= i < len(s['ergebnisse']) and isinstance(body.get('metriken'), dict):
            s['ergebnisse'][i]['metriken'] = body['metriken']
            if body['metriken'].get('autoErfolg') and not s['ergebnisse'][i]['autoErfolg']:
                s['ergebnisse'][i]['autoErfolg'] = True
    elif a == 'seq':
        if s['phase'] != 'seq' or body.get('index') != s['index']:
            return 409, {'fehler': 'Falsche Phase'}
        v, skala, kommentar = body.get('wert'), body.get('skala'), body.get('kommentar')
        skala = skala if isinstance(skala, int) and 2 <= skala <= 10 else 7
        r = s['ergebnisse'][s['index']]
        r['seq'] = v if isinstance(v, int) and 1 <= v <= skala else None
        r['seqSkala'] = skala
        r['seqKommentar'] = kommentar.strip()[:2000] if isinstance(kommentar, str) else ''
        enter_intro(s, s['index'] + 1)
    elif a == 'fragebogen':
        if s['phase'] != 'fragebogen':
            return 409, {'fehler': 'Falsche Phase'}
        s['fragebogen'] = {'zeit': now_ms(), 'antworten': body.get('antworten', {})}
        s['phase'] = 'danke'
    # --- nur Testleitung
    elif a == 'weiter':
        if s['phase'] == 'willkommen':
            enter_intro(s, 0)
        elif s['phase'] == 'intro':
            apply_action({'aktion': 'start', 'index': s['index']})
        elif s['phase'] == 'laeuft':
            finish_running(s, 'durch Testleitung beendet')
        elif s['phase'] == 'seq':
            enter_intro(s, s['index'] + 1)
        elif s['phase'] == 'fragebogen':
            s['phase'] = 'danke'
    elif a == 'springen':
        i = body.get('index')
        if s['phase'] == 'laeuft':
            finish_running(s, 'durch Testleitung beendet')
        if i == 'fragebogen':
            s['phase'], s['index'] = 'fragebogen', None
        elif isinstance(i, int) and 0 <= i < len(s['aufgaben']):
            enter_intro(s, i)
    elif a == 'bewerten':
        i = body.get('index')
        if isinstance(i, int) and 0 <= i < len(s['ergebnisse']):
            v = body.get('bewertung')
            s['ergebnisse'][i]['bewertung'] = v if v in ('erfolg', 'hilfe', 'gescheitert') else None
    elif a == 'hinweis':
        i = body.get('index')
        if isinstance(i, int) and 0 <= i < len(s['ergebnisse']):
            s['ergebnisse'][i]['hinweise'] = max(0, s['ergebnisse'][i]['hinweise'] + int(body.get('delta', 1)))
    elif a == 'notiz':
        text = str(body.get('text', '')).strip()[:2000]
        if text:
            s['notizen'].append({'zeit': now_ms(), 'index': s['index'], 'phase': s['phase'], 'text': text})
    elif a == 'beenden':
        if s['phase'] == 'laeuft':
            finish_running(s, 'durch Testleitung beendet')
        s['phase'] = 'beendet'
        s['beendet'] = now_ms()
    else:
        return 400, {'fehler': 'Unbekannte Aktion'}
    save_session(s)
    push_state()
    geplant_aufraeumen()
    geplant_senden()
    return 200, s


# ---------------------------------------------------------------- KI-Assistent (Wizard of Oz)
def clean_payload(body, tiefe=0):
    """Bereinigt eine Antwort; Folgeantworten der Buttons bleiben verschachtelt erhalten."""
    optionen = []
    for o in (body.get('optionen') or [])[:4]:
        if isinstance(o, dict) and o.get('label'):
            folge = o.get('folge')
            optionen.append({'label': str(o['label'])[:40], 'aktion': str(o.get('aktion') or '')[:80],
                             'folge': clean_payload(folge, tiefe + 1) if isinstance(folge, dict) and tiefe < 6 else None})
    return {'art': 'antwort', 'text': str(body.get('text', ''))[:2000], 'vorlage': str(body.get('vorlage') or '')[:60],
            'aktion': str(body.get('aktion') or '')[:80], 'aktionLabel': str(body.get('aktionLabel') or '')[:80],
            'modus': body.get('modus') if body.get('modus') in ('direkt', 'vorschlag') else '',
            'absender': str(body.get('absender') or '')[:40], 'meldung': bool(body.get('meldung')), 'optionen': optionen,
            'vorlesen': body['vorlesen'] if isinstance(body.get('vorlesen'), bool) else None}


def ki_senden(body, quelle='testleitung'):
    """Schickt eine Nachricht an das iPad und protokolliert sie. quelle: testleitung, zeitplan, folge."""
    s = STATE['sitzung']
    art = body.get('art', 'antwort')
    if art == 'antwort':
        msg = clean_payload(body)
        if msg['vorlesen'] is None:
            msg['vorlesen'] = WIZARD['vorlesen']
    else:
        msg = {'art': art, 'text': str(body.get('text', ''))[:2000]}
    msg['id'] = uuid.uuid4().hex
    if art == 'antwort':
        NACHRICHTEN[msg['id']] = msg
        for alt in list(NACHRICHTEN)[:-300]:
            del NACHRICHTEN[alt]
    entry = None
    if s:
        optionen = ' / '.join(o['label'] for o in msg.get('optionen', []))
        entry = {'zeit': now_ms(), 'index': s['index'], 'art': 'testleitung-' + art,
                 'text': (msg.get('absender') + ': ' if msg.get('absender') else '') + msg['text'] + (' [' + optionen + ']' if optionen else ''),
                 'aktion': msg.get('aktion', ''), 'modus': 'meldung' if msg.get('meldung') else msg.get('modus', ''),
                 'quelle': quelle, 'vorlage': msg.get('vorlage', '')}
        s['ki'].append(entry)
        save_session(s)
        append_events(s['id'], [dict(entry, typ='ki-' + art, sitzung=s['id'], ts=entry['zeit'], aufgabe=s['index'])])
    if art != 'transkript':
        ipad = dict(msg, optionen=[{'label': o['label'], 'aktion': o['aktion']} for o in msg.get('optionen', [])])
        broadcast('ki', ipad, 'ipad')
    if entry:
        broadcast('ki-protokoll', entry, 'leitung')
    if art == 'antwort' and s and s['phase'] == 'laeuft':
        if msg['vorlage']:
            # Manuell gesendete Vorlage ersetzt dieselbe geplante Meldung.
            for g in GEPLANT:
                if g['status'] == 'wartet' and g['art'] == 'zeitplan' and g['payload'].get('vorlage') == msg['vorlage'] and g is not body.get('_geplant'):
                    g['status'] = 'manuell gesendet'
            zeitplan_nach_vorlage(s, msg['vorlage'])
        geplant_senden()
    return msg


def plane(s, label, faellig, payload, art, bedingung=None, schluessel=''):
    if schluessel:
        for g in GEPLANT:
            if g['status'] == 'wartet' and g.get('schluessel') == schluessel:
                g['status'] = 'ersetzt'
    GEPLANT.append({'id': uuid.uuid4().hex, 'sitzung': s['id'], 'aufgabe': s['index'], 'label': str(label)[:120],
                    'faellig': int(faellig), 'erstellt': now_ms(), 'payload': payload, 'art': art,
                    'bedingung': bedingung, 'schluessel': schluessel, 'status': 'wartet'})
    del GEPLANT[:-80]


def zeitplan_starten(s):
    """Plant beim Aufgabenstart alle Meldungen, die nach X Sekunden kommen sollen."""
    task, start = s['aufgaben'][s['index']], s['ergebnisse'][s['index']]['start']
    for n, e in enumerate(task.get('zeitplan') or []):
        if isinstance(e, dict) and isinstance(e.get('payload'), dict) and not e.get('nachVorlage'):
            plane(s, e.get('label') or e['payload'].get('text', '')[:80], start + float(e.get('nach', 0)) * 1000,
                  e['payload'], 'zeitplan', 'keineReaktion' if e.get('wennKeineReaktion') else None, '%s-%d-%d' % (s['id'], s['index'], n))


def zeitplan_nach_vorlage(s, vorlage):
    """Plant Meldungen, die X Sekunden nach einer bestimmten Vorlage kommen sollen."""
    task = s['aufgaben'][s['index']]
    for n, e in enumerate(task.get('zeitplan') or []):
        if isinstance(e, dict) and e.get('nachVorlage') == vorlage and isinstance(e.get('payload'), dict):
            plane(s, e.get('label') or e['payload'].get('text', '')[:80], now_ms() + float(e.get('nach', 0)) * 1000,
                  e['payload'], 'zeitplan', 'keineReaktion' if e.get('wennKeineReaktion') else None, '%s-%d-%d' % (s['id'], s['index'], n))


def geplant_aufraeumen():
    """Verwirft geplante Meldungen und Vorschläge, deren Aufgabe nicht mehr läuft."""
    s, geaendert = STATE['sitzung'], False
    laeuft = bool(s) and s['phase'] == 'laeuft'
    for g in GEPLANT:
        if g['status'] == 'wartet' and (not laeuft or g['sitzung'] != s['id'] or g['aufgabe'] != s['index']):
            g['status'] = 'verfallen'
            geaendert = True
    v = LIVE['vorschlag']
    if v and (not laeuft or v['sitzung'] != s['id'] or v['aufgabe'] != s['index']):
        LIVE['vorschlag'] = None
        broadcast('vorschlag', None, 'leitung')
    return geaendert


def welt_zuruecksetzen():
    STATE['welt'] = {'wetter': 'normal', 'roboter': {}}
    broadcast('welt', STATE['welt'])


def eingriff_protokollieren(befehl, details, art):
    """Wizard-Eingriff in die Oberfläche. art: szenario (Weltzustand) oder hilfe (zählt als Hinweis)."""
    s = STATE['sitzung']
    if not s:
        return
    entry = {'zeit': now_ms(), 'index': s['index'], 'phase': s['phase'], 'befehl': befehl, 'details': details, 'art': art}
    s.setdefault('eingriffe', []).append(entry)
    if s['phase'] == 'laeuft' and isinstance(s['index'], int):
        r = s['ergebnisse'][s['index']]
        schluessel = 'eingriffeHilfe' if art == 'hilfe' else 'eingriffeSzenario'
        r[schluessel] = r.get(schluessel, 0) + 1
        if art == 'hilfe':
            r['hinweise'] = r.get('hinweise', 0) + 1
    ereignis = {'typ': 'wizard-eingriff', 'sitzung': s['id'], 'ts': entry['zeit'], 't': entry['zeit'],
                'aufgabe': s['index'] if s['phase'] == 'laeuft' else None, 'ziel': befehl, 'art': art, 'details': details}
    append_events(s['id'], [ereignis])
    save_session(s)
    push_state()
    broadcast('live', [ereignis], 'leitung')


def steuerung(body):
    """Befehle der Wizard-Seite an die Oberfläche. Gibt (status, antwort) zurück."""
    welt, befehl = STATE['welt'], body.get('befehl')
    rid = str(body.get('roboter', ''))
    roboter_ok = rid in ('1', '2', '3', '4', '5', '6')
    if befehl == 'stoerung':
        if not roboter_ok or body.get('art') not in STOERUNGEN + ('standard',):
            return 400, {'fehler': 'Ungültige Störung'}
        r = welt['roboter'].setdefault(rid, {})
        if body['art'] == 'standard':
            r.pop('stoerung', None)
        else:
            r['stoerung'] = body['art']
        eingriff_protokollieren('stoerung', {'roboter': int(rid), 'art': body['art']}, 'szenario')
    elif befehl == 'wetter':
        if body.get('art') not in WETTER:
            return 400, {'fehler': 'Ungültiges Wetter'}
        welt['wetter'] = body['art']
        eingriff_protokollieren('wetter', {'art': body['art']}, 'szenario')
    elif befehl == 'fortschritt':
        werte = body.get('werte')
        if not isinstance(werte, dict):
            return 400, {'fehler': 'Keine Werte'}
        for k, v in werte.items():
            if k in ('1', '2', '3', '4', '5', '6') and isinstance(v, dict):
                p, rest = v.get('fortschritt'), v.get('restMin')
                if isinstance(p, (int, float)) and isinstance(rest, (int, float)):
                    welt['roboter'].setdefault(k, {}).update({'fortschritt': max(0, min(100, round(p))), 'restMin': max(0, round(rest))})
        eingriff_protokollieren('fortschritt', {'minuten': body.get('minuten'), 'roboter': sorted(werte)}, 'szenario')
    elif befehl == 'position':
        if not roboter_ok or body.get('ort') not in ORTE:
            return 400, {'fehler': 'Ungültiger Ort'}
        welt['roboter'].setdefault(rid, {})['ort'] = body['ort']
        eingriff_protokollieren('position', {'roboter': int(rid), 'ort': body['ort']}, 'szenario')
    elif befehl == 'geraet':
        geraet = str(body.get('geraet', ''))[:20]
        if not roboter_ok:
            return 400, {'fehler': 'Ungültiger Roboter'}
        r = welt['roboter'].setdefault(rid, {})
        if geraet == 'standard':
            r.pop('geraet', None)
        else:
            r['geraet'] = geraet
        eingriff_protokollieren('geraet', {'roboter': int(rid), 'geraet': geraet or 'abgebaut'}, 'szenario')
    elif befehl == 'welt-zuruecksetzen':
        eingriff_protokollieren('welt-zuruecksetzen', {}, 'szenario')
        welt_zuruecksetzen()
        return 200, STATE['welt']
    elif befehl == 'hervorheben':
        ziel = str(body.get('ziel', ''))[:60]
        befehl_ipad = {'befehl': 'hervorheben', 'ziel': ziel, 'text': str(body.get('text', ''))[:80],
                       'navigieren': bool(body.get('navigieren')), 'id': uuid.uuid4().hex}
        eingriff_protokollieren('hervorheben', {'ziel': ziel}, 'hilfe')
        broadcast('steuerung', befehl_ipad, 'ipad')
        return 200, {'ok': True}
    elif befehl == 'vorbereiten':
        feld = body.get('feld')
        if not isinstance(feld, int) or not 1 <= feld <= 8:
            return 400, {'fehler': 'Ungültiges Feld'}
        befehl_ipad = {'befehl': 'vorbereiten', 'feld': feld, 'arbeit': str(body.get('arbeit', ''))[:40],
                       'prioritaet': str(body.get('prioritaet', ''))[:20], 'id': uuid.uuid4().hex}
        eingriff_protokollieren('vorbereiten', {'feld': feld, 'arbeit': befehl_ipad['arbeit'], 'prioritaet': befehl_ipad['prioritaet']}, 'hilfe')
        broadcast('steuerung', befehl_ipad, 'ipad')
        return 200, {'ok': True}
    else:
        return 400, {'fehler': 'Unbekannter Befehl'}
    broadcast('welt', welt)
    return 200, welt


def geplant_senden():
    s = STATE['sitzung']
    broadcast('geplant', [dict(g, payload={'text': g['payload'].get('text', ''), 'absender': g['payload'].get('absender', '')})
                          for g in GEPLANT if s and g['sitzung'] == s['id']][-40:], 'leitung')


def reaktion_der_testperson(s, e, ts):
    """Reaktion auf dem iPad: Bedingung „keine Reaktion“ entfällt, Folgeantwort wird geplant oder vorgeschlagen."""
    geaendert = False
    for g in GEPLANT:
        if g['status'] == 'wartet' and g['bedingung'] == 'keineReaktion' and g['erstellt'] <= ts:
            g['status'] = 'entfällt (Reaktion)'
            geaendert = True
    msg = NACHRICHTEN.get(e.get('nachricht') or '')
    i = e.get('option')
    if e['typ'] == 'ki-aktion' and msg and isinstance(i, int) and 0 <= i < len(msg['optionen']):
        opt = msg['optionen'][i]
        if opt.get('folge'):
            label = 'Folge auf „%s“' % opt['label']
            if WIZARD['autoFolge']:
                plane(s, label, ts + WIZARD['verzoegerungMs'], opt['folge'], 'folge')
                geaendert = True
            else:
                LIVE['vorschlag'] = {'id': uuid.uuid4().hex, 'sitzung': s['id'], 'aufgabe': s['index'], 'label': label,
                                     'payload': opt['folge'], 'zeit': ts}
                broadcast('vorschlag', LIVE['vorschlag'], 'leitung')
    if geaendert:
        geplant_senden()


def scheduler():
    """Sendet fällige Meldungen. Läuft im Hintergrund, damit nichts doppelt kommt, auch bei zwei Konsolen."""
    while True:
        time.sleep(0.25)
        try:
            with LOCK:
                geaendert = geplant_aufraeumen()
                jetzt = now_ms()
                for g in list(GEPLANT):
                    if g['status'] == 'wartet' and g['faellig'] <= jetzt:
                        g['status'] = 'gesendet'
                        g['gesendet'] = jetzt
                        ki_senden(dict(g['payload'], _geplant=g), quelle=g['art'])
                        geaendert = True
                if geaendert:
                    geplant_senden()
        except Exception as err:  # Zeitplan darf den Server nie anhalten
            print('Zeitplan-Fehler:', err)


# ---------------------------------------------------------------- Auswertung
SUS_IDS = ['sus%d' % i for i in range(1, 11)]
TLX_IDS = ['tlx_geistig', 'tlx_koerperlich', 'tlx_zeitlich', 'tlx_leistung', 'tlx_anstrengung', 'tlx_frustration']


def sus_score(ans):
    vals = [ans.get(k) for k in SUS_IDS]
    if not all(isinstance(v, int) for v in vals):
        return None
    total = sum((v - 1) if i % 2 == 0 else (5 - v) for i, v in enumerate(vals))
    return total * 2.5


def tlx_score(ans):
    vals = [ans.get(k) for k in TLX_IDS]
    if not all(isinstance(v, (int, float)) for v in vals):
        return None
    return sum(vals) / len(vals)


def final_rating(r):
    if r.get('bewertung'):
        return r['bewertung']
    if r.get('autoErfolg'):
        return 'hilfe' if r.get('autoErfolgMitHilfe') else 'erfolg'
    if r.get('ergebnis') == 'aufgegeben':
        return 'gescheitert'
    return ''


def num(v):
    if v is None or v == '':
        return ''
    if isinstance(v, float):
        return ('%.2f' % v).replace('.', ',')
    return str(v)


def csv_text(header, rows):
    buf = io.StringIO()
    buf.write('﻿')
    w = csv.writer(buf, delimiter=';', lineterminator='\r\n')
    w.writerow(header)
    w.writerows(rows)
    return buf.getvalue()


def seq_skala(r):
    # Ältere Sitzungen ohne gespeicherte Skala wurden mit 1–7 erhoben.
    return r.get('seqSkala') or (7 if r.get('seq') is not None else '')


def export_tasks():
    extra = ['eingriffeSzenario', 'eingriffeHilfe']
    keys = ['taps', 'tapsAktiv', 'tapsOhneWirkung', 'tapsDeaktiviert', 'tapsKarte', 'wischen',
            'ansichtswechsel', 'ansichtenEindeutig', 'ruecksprunge', 'kiAnfragen', 'zugriffVerweigert', 'neuGeladen']
    header = ['sitzung', 'teilnehmer', 'gruppe', 'rolle', 'ausgeschlossen', 'nr', 'aufgabe', 'titel', 'start', 'dauer_s',
              'ergebnis_teilnehmer', 'auto_erfolg', 'auto_erfolg_nach_s', 'bewertung_testleitung', 'erfolg_final',
              'hinweise', 'seq', 'seq_skala', 'seq_kommentar', 'wizard_szenario', 'wizard_hilfen', 'auto_mit_hilfe'] + keys + ['pfad', 'notizen']
    rows = []
    for s in all_sessions():
        for i, r in enumerate(s.get('ergebnisse', [])):
            if not r.get('start'):
                continue
            m = r.get('metriken') or {}
            notes = ' | '.join(n['text'] for n in s.get('notizen', []) if n.get('index') == i)
            rows.append([s['id'], s['teilnehmer'], s.get('gruppe', ''), s.get('rolle', ''), 'ja' if s.get('ausgeschlossen') else 'nein',
                         i + 1, r['id'], r.get('titel', ''), iso(r['start']),
                         num(r['dauerMs'] / 1000) if r.get('dauerMs') is not None else '',
                         r.get('ergebnis') or '', 'ja' if r.get('autoErfolg') else 'nein',
                         num(r['autoErfolgNachMs'] / 1000) if r.get('autoErfolgNachMs') is not None else '',
                         r.get('bewertung') or '', final_rating(r), r.get('hinweise', 0), num(r.get('seq')),
                         seq_skala(r), r.get('seqKommentar') or '',
                         r.get('eingriffeSzenario', 0), r.get('eingriffeHilfe', 0), 'ja' if r.get('autoErfolgMitHilfe') else 'nein']
                        + [num(m.get(k)) for k in keys] + [' > '.join(m.get('pfad', [])), notes])
    return csv_text(header, rows)


def export_questionnaire():
    sessions = [s for s in all_sessions() if s.get('fragebogen')]
    keys = []
    for s in sessions:
        for k in s['fragebogen']['antworten']:
            if k not in keys:
                keys.append(k)
    header = ['sitzung', 'teilnehmer', 'gruppe', 'rolle', 'ausgeschlossen', 'zeit', 'sus_score', 'tlx_roh'] + keys
    rows = []
    for s in sessions:
        ans = s['fragebogen']['antworten']
        rows.append([s['id'], s['teilnehmer'], s.get('gruppe', ''), s.get('rolle', ''), 'ja' if s.get('ausgeschlossen') else 'nein',
                     iso(s['fragebogen']['zeit']), num(sus_score(ans)), num(tlx_score(ans))]
                    + [num(ans.get(k)) if not isinstance(ans.get(k), str) else ans.get(k) for k in keys])
    return csv_text(header, rows)


def export_ki():
    header = ['sitzung', 'teilnehmer', 'rolle', 'zeit', 'aufgabe_nr', 'art', 'quelle', 'vorlage', 'text', 'aktion', 'modus']
    rows = []
    for s in all_sessions():
        for k in s.get('ki', []):
            rows.append([s['id'], s['teilnehmer'], s.get('rolle', ''), iso(k.get('zeit')),
                         (k['index'] + 1) if isinstance(k.get('index'), int) else '', k.get('art', ''),
                         k.get('quelle', ''), k.get('vorlage', ''), k.get('text', ''), k.get('aktion', ''), k.get('modus', '')])
    return csv_text(header, rows)


def export_events(sid=None):
    header = ['sitzung', 'zeit_server', 'zeit_client', 'aufgabe_nr', 'typ', 'ansicht', 'ziel', 'art', 'details']
    rows = []
    files = [DATA / (sid + '.ereignisse.jsonl')] if sid else sorted(DATA.glob('*.ereignisse.jsonl'))
    for p in files:
        if not p.exists():
            continue
        for line in p.read_text(encoding='utf-8').splitlines():
            try:
                e = json.loads(line)
            except ValueError:
                continue
            extra = {k: v for k, v in e.items() if k not in ('sitzung', 'ts', 't', 'aufgabe', 'typ', 'ansicht', 'ziel', 'art')}
            rows.append([e.get('sitzung', ''), iso(e.get('ts')), iso(e.get('t')),
                         (e['aufgabe'] + 1) if isinstance(e.get('aufgabe'), int) else '', e.get('typ', ''),
                         e.get('ansicht', ''), e.get('ziel', ''), e.get('art', ''),
                         json.dumps(extra, ensure_ascii=False) if extra else ''])
    return csv_text(header, rows)


# ---------------------------------------------------------------- HTTP
class Handler(SimpleHTTPRequestHandler):
    server_version = 'ROBOplanStudie/1.0'

    def handle(self):
        try:
            super().handle()
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            pass  # Browser hat die Verbindung beendet, z. B. beim Neuladen

    def log_message(self, fmt, *args):
        if args and ('/api/protokoll' in str(args[0]) or '/api/zustand' in str(args[0])):
            return
        super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_json(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_text(self, text, mime, filename=None):
        data = text.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        if filename:
            self.send_header('Content-Disposition', 'attachment; filename="%s"' % filename)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def read_body(self):
        length = int(self.headers.get('Content-Length') or 0)
        if length > 2_000_000:
            raise ValueError('Anfrage zu groß')
        raw = self.rfile.read(length) if length else b'{}'
        body = json.loads(raw.decode('utf-8') or '{}')
        if not isinstance(body, dict):
            raise ValueError('Ungültige Daten')
        return body

    def redirect(self, target):
        self.send_response(HTTPStatus.FOUND)
        self.send_header('Location', target)
        self.end_headers()

    # ------------------------------------------------------------ GET
    def do_GET(self):
        url = urlparse(self.path)
        path = url.path
        q = parse_qs(url.query)
        if path in ('/ipad', '/ipad/'):
            return self.redirect('/app.html?studie=1')
        if path in ('/testleitung', '/testleitung/'):
            return self.redirect('/studie/testleitung.html')
        if path in ('/wizard', '/wizard/'):
            return self.redirect('/studie/wizard.html')
        if path in ('/auswertung', '/auswertung/'):
            return self.redirect('/studie/auswertung.html')
        if path == '/api/strom':
            return self.stream(q.get('rolle', ['leitung'])[0])
        if path == '/api/status':
            with LOCK:
                return self.send_json(200, {'sitzung': STATE['sitzung'], 'geraete': device_status(), 'wizard': WIZARD,
                                            'zustand': LIVE['zustand'], 'vorschlag': LIVE['vorschlag'], 'welt': STATE['welt']})
        if path == '/api/sitzungen':
            return self.send_json(200, all_sessions())
        if path == '/api/ereignisse':
            sid = q.get('sitzung', [''])[0]
            try:
                session_path(sid)
            except ValueError:
                return self.send_json(400, {'fehler': 'Ungültige Sitzung'})
            p = DATA / (sid + '.ereignisse.jsonl')
            lines = p.read_text(encoding='utf-8').splitlines()[-3000:] if p.exists() else []
            out = []
            for line in lines:
                try:
                    out.append(json.loads(line))
                except ValueError:
                    pass
            return self.send_json(200, out)
        if path == '/api/export/aufgaben.csv':
            return self.send_text(export_tasks(), 'text/csv', 'roboplan-aufgaben.csv')
        if path == '/api/export/fragebogen.csv':
            return self.send_text(export_questionnaire(), 'text/csv', 'roboplan-fragebogen.csv')
        if path == '/api/export/ki.csv':
            return self.send_text(export_ki(), 'text/csv', 'roboplan-ki-assistent.csv')
        if path == '/api/export/ereignisse.csv':
            sid = q.get('sitzung', [None])[0]
            try:
                if sid:
                    session_path(sid)
            except ValueError:
                return self.send_json(400, {'fehler': 'Ungültige Sitzung'})
            return self.send_text(export_events(sid), 'text/csv', 'roboplan-ereignisse%s.csv' % ('-' + sid if sid else ''))
        if path == '/api/export/alles.json':
            return self.send_text(json.dumps(all_sessions(), ensure_ascii=False, indent=1), 'application/json', 'roboplan-sitzungen.json')
        parts = [p for p in path.split('/') if p]
        if parts and (parts[0] in BLOCKED or any(p.startswith('.') for p in parts)):
            return self.send_error(HTTPStatus.FORBIDDEN)
        return super().do_GET()

    def stream(self, rolle):
        rolle = 'ipad' if rolle == 'ipad' else 'leitung'
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Connection', 'keep-alive')
        self.send_header('X-Accel-Buffering', 'no')
        self.end_headers()
        client = {'rolle': rolle, 'q': queue.Queue()}
        with LOCK:
            CLIENTS.append(client)
            first = 'retry: 2000\nevent: sitzung\ndata: %s\n\n' % json.dumps(STATE['sitzung'], ensure_ascii=False)
        broadcast('geraete', device_status(), 'leitung')
        client['q'].put('event: welt\ndata: %s\n\n' % json.dumps(STATE['welt'], ensure_ascii=False))
        try:
            self.wfile.write(first.encode('utf-8'))
            self.wfile.flush()
            if rolle == 'leitung':
                with LOCK:
                    for name, wert in (('geraete', device_status()), ('wizard', WIZARD), ('zustand', LIVE['zustand']),
                                       ('vorschlag', LIVE['vorschlag'])):
                        client['q'].put('event: %s\ndata: %s\n\n' % (name, json.dumps(wert, ensure_ascii=False)))
                geplant_senden()
            while True:
                try:
                    msg = client['q'].get(timeout=15)
                except queue.Empty:
                    msg = ': ping\n\n'
                self.wfile.write(msg.encode('utf-8'))
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with LOCK:
                if client in CLIENTS:
                    CLIENTS.remove(client)
            broadcast('geraete', device_status(), 'leitung')

    # ------------------------------------------------------------ POST
    def do_POST(self):
        path = urlparse(self.path).path
        try:
            body = self.read_body()
        except ValueError as err:
            return self.send_json(400, {'fehler': str(err)})
        with LOCK:
            if path == '/api/sitzung':
                status, payload = apply_action(body)
                return self.send_json(status, payload)
            if path == '/api/protokoll':
                return self.handle_log(body)
            if path == '/api/ki':
                return self.handle_ki(body)
            if path == '/api/wizard':
                if isinstance(body.get('autoFolge'), bool):
                    WIZARD['autoFolge'] = body['autoFolge']
                if isinstance(body.get('vorlesen'), bool):
                    WIZARD['vorlesen'] = body['vorlesen']
                if isinstance(body.get('verzoegerungMs'), int):
                    WIZARD['verzoegerungMs'] = max(0, min(10000, body['verzoegerungMs']))
                broadcast('wizard', WIZARD, 'leitung')
                return self.send_json(200, WIZARD)
            if path == '/api/geplant':
                g = next((x for x in GEPLANT if x['id'] == body.get('id')), None)
                if not g or g['status'] != 'wartet':
                    return self.send_json(409, {'fehler': 'Nicht mehr geplant'})
                if body.get('aktion') == 'jetzt':
                    g['faellig'] = now_ms()
                elif body.get('aktion') == 'abbrechen':
                    g['status'] = 'abgebrochen'
                geplant_senden()
                return self.send_json(200, {'ok': True})
            if path == '/api/vorschlag':
                v = LIVE['vorschlag']
                if not v or v['id'] != body.get('id'):
                    return self.send_json(409, {'fehler': 'Kein Vorschlag'})
                LIVE['vorschlag'] = None
                broadcast('vorschlag', None, 'leitung')
                if body.get('aktion') == 'senden':
                    ki_senden(v['payload'], quelle='folge')
                return self.send_json(200, {'ok': True})
            if path == '/api/steuerung':
                status, payload = steuerung(body)
                return self.send_json(status, payload)
            if path == '/api/zustand':
                if isinstance(body.get('zustand'), dict) and len(json.dumps(body['zustand'])) < 200000:
                    LIVE['zustand'], LIVE['zeit'] = body['zustand'], now_ms()
                    broadcast('zustand', LIVE['zustand'], 'leitung')
                return self.send_json(200, {'ok': True})
            if path == '/api/befehl':
                if body.get('befehl') not in ('neu-laden', 'zuruecksetzen'):
                    return self.send_json(400, {'fehler': 'Unbekannter Befehl'})
                broadcast('befehl', {'befehl': body['befehl'], 'id': uuid.uuid4().hex}, 'ipad')
                return self.send_json(200, {'ok': True})
            if path == '/api/ausschliessen':
                try:
                    s = load_session(str(body.get('id')))
                except (ValueError, OSError):
                    return self.send_json(404, {'fehler': 'Sitzung nicht gefunden'})
                s['ausgeschlossen'] = bool(body.get('ausgeschlossen'))
                if STATE['sitzung'] and STATE['sitzung']['id'] == s['id']:
                    STATE['sitzung']['ausgeschlossen'] = s['ausgeschlossen']
                    s = STATE['sitzung']
                path_ = session_path(s['id'])
                path_.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding='utf-8')
                return self.send_json(200, {'ok': True})
        self.send_json(404, {'fehler': 'Unbekannte Adresse'})

    def handle_log(self, body):
        s = STATE['sitzung']
        events = body.get('ereignisse')
        if not isinstance(events, list):
            return self.send_json(400, {'fehler': 'Keine Ereignisse'})
        sid = body.get('sitzung')
        if not s or sid != s['id']:
            return self.send_json(200, {'ok': False, 'grund': 'Keine passende Sitzung'})
        ts = now_ms()
        clean, ki_entries = [], []
        for e in events[:500]:
            if isinstance(e, dict) and isinstance(e.get('typ'), str):
                e = dict(e, sitzung=sid, ts=ts)
                clean.append(e)
                if e['typ'] in ('ki-start', 'ki-stop', 'ki-aktion'):
                    entry = {'zeit': ts, 'index': e.get('aufgabe'), 'art': e['typ'],
                             'text': e.get('ziel', ''), 'aktion': e.get('aktion', ''), 'modus': e.get('quelle', ''), 'quelle': 'ipad'}
                    s['ki'].append(entry)
                    ki_entries.append(entry)
                if e['typ'] in ('ki-start', 'ki-aktion') and s['phase'] == 'laeuft':
                    reaktion_der_testperson(s, e, ts)
        if clean:
            append_events(sid, clean)
            if ki_entries:
                save_session(s)
            broadcast('live', clean, 'leitung')
            for entry in ki_entries:
                broadcast('ki-protokoll', entry, 'leitung')
        return self.send_json(200, {'ok': True})

    def handle_ki(self, body):
        if body.get('art') not in ('antwort', 'denkt', 'transkript', 'ausblenden'):
            return self.send_json(400, {'fehler': 'Unbekannte Art'})
        body.pop('_geplant', None)
        ki_senden(body)
        return self.send_json(200, {'ok': True})


def lan_addresses():
    addrs = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(('10.255.255.255', 1))
            addrs.add(sock.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addrs.add(info[4][0])
    except OSError:
        pass
    return sorted(a for a in addrs if not a.startswith('127.'))


def main():
    parser = argparse.ArgumentParser(description='ROBOplan-Nutzertest starten')
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    mimetypes.add_type('text/javascript', '.js')
    restore_active()
    threading.Thread(target=scheduler, daemon=True).start()
    ThreadingHTTPServer.daemon_threads = True
    # Standard sind nur 5 wartende Verbindungen; die App lädt 8 Seiten parallel, dazu kommen
    # die Live-Verbindungen von iPad, Testleitung und Wizard. Sonst werden Verbindungen abgewiesen.
    ThreadingHTTPServer.request_queue_size = 128
    httpd = ThreadingHTTPServer(('0.0.0.0', args.port), partial(Handler, directory=str(ROOT)))
    print('ROBOplan-Nutzertest läuft. Beenden mit Ctrl+C.\n')
    for host in lan_addresses() or ['localhost']:
        print('  iPad (Testperson):  http://%s:%d/ipad' % (host, args.port))
    print('  Testleitung:        http://localhost:%d/testleitung' % args.port)
    print('  Wizard (KI):        http://localhost:%d/wizard' % args.port)
    print('  Auswertung:         http://localhost:%d/auswertung' % args.port)
    print('  Daten:              %s\n' % DATA)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nBeendet.')


if __name__ == '__main__':
    main()
