// ROBOplan-Nutzertest: Wizard-Seite für den simulierten KI-Assistenten.
// Eigenes Fenster (z. B. zweiter Laptop) oder eingebettet in der Testleitung (?eingebettet=1).
'use strict';
const K = window.STUDIE_KONFIG;
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const uhr = ms => ms ? new Date(ms).toLocaleTimeString('de-DE') : '';
const TASTEN = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

if (new URLSearchParams(location.search).has('eingebettet')) document.body.classList.add('eingebettet');

let sitzung = null, ereignisse = [], geplant = [], einstellung = {autoFolge: true, verzoegerungMs: 1500, vorlesen: true};
let zustand = null, zustandZeit = 0, vorschlag = null, nummeriert = [], bearbeitet = null, welt = {wetter: 'normal', roboter: {}};

async function post(url, body) {
  try {
    const res = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

// ------------------------------------------------------------ Aktuelle Aufgabe
function aktuelleAufgabe() {
  if (!sitzung || !Number.isInteger(sitzung.index) || !['intro', 'laeuft', 'seq'].includes(sitzung.phase)) return null;
  const id = sitzung.aufgaben[sitzung.index]?.id;
  return K.aufgaben.find(a => a.id === id) || null;
}
function renderKopf() {
  const s = sitzung, aktiv = s && s.phase !== 'beendet', a = aktuelleAufgabe();
  $('sitzung-info').textContent = aktiv ? `${s.teilnehmer} · ${K.rollen[s.rolle]?.label || s.rolle}` : 'Keine aktive Sitzung';
  $('aufgabe-info').textContent = a ? `${a.titel}${s.phase === 'laeuft' ? ' · läuft' : s.phase === 'intro' ? ' · liest Aufgabe' : ' · Bewertung'}` : aktiv ? s.phase : '';
}

// ------------------------------------------------------------ Vorlagen
function vorlageMeta(v) {
  const teile = [];
  if (v.meldung || v.absender) teile.push(`<small class="${v.meldung ? 'meldung' : ''}">${v.meldung ? '🔔 Meldung · ' : ''}${esc(v.absender || 'KI-Assistent')}</small>`);
  if (v.optionen) teile.push(`<small>Buttons: ${v.optionen.map(o => esc(o.label) + (o.folge ? ' → ' + esc(o.folge) : '')).join(' · ')}</small>`);
  if (v.aktion) teile.push(`<small>${esc(K.kiAktionen.find(a => a.id === v.aktion)?.label || v.aktion)} · ${v.modus === 'direkt' ? 'direkt' : 'als Button'}</small>`);
  return teile.join('');
}
function vorlageKarte(v, taste) {
  return `<div class="vkarte"><button type="button" class="senden" data-senden="${esc(v.id)}">${taste ? `<kbd class="nr">${taste}</kbd>` : ''}<span class="inhalt">${esc(v.text)}${vorlageMeta(v)}</span></button><button type="button" class="bearbeiten" data-bearbeiten="${esc(v.id)}" title="Zum Bearbeiten übernehmen">✎</button></div>`;
}
function renderVorlagen() {
  const a = aktuelleAufgabe();
  const fuerAufgabe = a ? K.kiVorlagen.filter(v => v.aufgaben?.includes(a.id)) : [];
  const allgemein = K.kiVorlagen.filter(v => !v.aufgaben);
  nummeriert = [...fuerAufgabe, ...allgemein].slice(0, TASTEN.length);
  const taste = v => { const i = nummeriert.indexOf(v); return i >= 0 ? TASTEN[i] : ''; };
  $('vorlagen-aufgabe').innerHTML = fuerAufgabe.length ? `<div class="vgruppe aktuell"><h3>Für diese Aufgabe · ${esc(a.titel)}</h3>${fuerAufgabe.map(v => vorlageKarte(v, taste(v))).join('')}</div>` : '';
  $('vorlagen-allgemein').innerHTML = `<div class="vgruppe"><h3>Allgemein</h3>${allgemein.map(v => vorlageKarte(v, taste(v))).join('')}</div>`;
  const rest = K.kiVorlagen.filter(v => v.aufgaben && !fuerAufgabe.includes(v));
  const gruppen = [...new Set(rest.map(v => v.gruppe))];
  $('vorlagen-weitere').innerHTML = gruppen.map(g => `<div class="vgruppe"><h3>${esc(g)}</h3>${rest.filter(v => v.gruppe === g).map(v => vorlageKarte(v, '')).join('')}</div>`).join('');
}
document.addEventListener('click', e => {
  const s = e.target.closest('[data-senden]'), b = e.target.closest('[data-bearbeiten]');
  if (s) vorlageSenden(s.dataset.senden, s);
  if (b) vorlageBearbeiten(b.dataset.bearbeiten);
});
async function vorlageSenden(id, knopf) {
  const p = K.vorlagePayload(id);
  if (!p) return;
  const ok = await post('/api/ki', p);
  const ziel = knopf || document.querySelector(`[data-senden="${CSS.escape(id)}"]`);
  if (ok && ziel) { ziel.classList.add('gesendet'); setTimeout(() => ziel.classList.remove('gesendet'), 900); }
}
function vorlageBearbeiten(id) {
  const v = K.kiVorlagen.find(x => x.id === id);
  if (!v) return;
  bearbeitet = v;
  $('antwort').value = v.text; $('ki-aktion').value = v.aktion || ''; $('ki-modus').value = v.modus || 'vorschlag';
  $('vorlage-hinweis').hidden = !(v.optionen || v.absender || v.meldung);
  $('vorlage-hinweis').textContent = `Übernimmt aus der Vorlage: ${[v.absender ? 'Absender ' + v.absender : '', v.meldung ? 'Meldung mit Signalton' : '', v.optionen ? 'Buttons ' + v.optionen.map(o => o.label).join(' / ') : ''].filter(Boolean).join(' · ')}`;
  $('antwort').focus();
}
async function eigeneAntwortSenden() {
  const text = $('antwort').value.trim(), aktion = $('ki-aktion').value;
  if (!text && !aktion) return;
  const basis = bearbeitet ? K.vorlagePayload(bearbeitet) : {art: 'antwort', optionen: []};
  const def = K.kiAktionen.find(a => a.id === aktion);
  const ok = await post('/api/ki', {...basis, text, aktion, modus: aktion ? $('ki-modus').value : '',
    aktionLabel: aktion && bearbeitet?.aktion === aktion ? basis.aktionLabel : def ? def.label.replace(/^[^:]+: /, '') : ''});
  if (ok) { $('antwort').value = ''; $('ki-aktion').value = ''; bearbeitet = null; $('vorlage-hinweis').hidden = true; }
}
$('btn-senden').onclick = eigeneAntwortSenden;
$('antwort').addEventListener('input', () => { if (!$('antwort').value.trim()) { bearbeitet = null; $('vorlage-hinweis').hidden = true; } });
$('btn-denkt').onclick = () => post('/api/ki', {art: 'denkt'});
$('btn-ausblenden').onclick = () => post('/api/ki', {art: 'ausblenden'});
$('transkript-form').onsubmit = e => { e.preventDefault(); const t = $('transkript').value.trim(); if (t) post('/api/ki', {art: 'transkript', text: t}).then(() => { $('transkript').value = ''; }); };
$('ki-aktion').innerHTML += K.kiAktionen.map(a => `<option value="${esc(a.id)}">${esc(a.label)}</option>`).join('');

// ------------------------------------------------------------ Tastenkürzel
document.addEventListener('keydown', e => {
  const feld = e.target.closest?.('input, textarea, select');
  if (feld) {
    if (e.key === 'Escape') { feld.blur(); e.preventDefault(); }
    if (feld.id === 'antwort' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); eigeneAntwortSenden(); }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || $('hilfe').open) return;
  const i = TASTEN.indexOf(e.key);
  if (i >= 0 && nummeriert[i]) { e.preventDefault(); vorlageSenden(nummeriert[i].id); return; }
  if (e.key === ' ') { e.preventDefault(); $('btn-denkt').click(); }
  else if (e.key === 'Escape') { e.preventDefault(); $('btn-ausblenden').click(); }
  else if (e.key === 'Enter' && vorschlag) { e.preventDefault(); vorschlagEntscheiden('senden'); }
  else if (e.key.toLowerCase() === 't') { e.preventDefault(); $('transkript').focus(); }
  else if (e.key.toLowerCase() === 'a') { e.preventDefault(); $('antwort').focus(); }
});
$('btn-hilfe').onclick = () => $('hilfe').showModal();

// ------------------------------------------------------------ Mikrofonstatus
function mikroStatus() {
  const letzte = [...ereignisse].reverse().find(e => ['ki-start', 'ki-stop', 'ki-antwort', 'ki-geschlossen'].includes(e.typ));
  if (!letzte || sitzung?.phase !== 'laeuft') return {art: 'aus'};
  if (letzte.typ === 'ki-start') return {art: 'spricht', seit: letzte.ts};
  if (letzte.typ === 'ki-stop' && letzte.quelle === 'teilnehmer') return {art: 'wartet', seit: letzte.ts};
  return {art: 'aus'};
}
function renderMikro() {
  const m = mikroStatus();
  $('mikro').className = 'karte mikro ' + (m.art === 'aus' ? '' : m.art);
  $('mikro-text').textContent = m.art === 'spricht' ? 'Testperson spricht …' : m.art === 'wartet' ? 'Testperson wartet auf Antwort' : 'Assistent inaktiv';
  $('mikro-zeit').textContent = m.seit ? Math.max(0, Math.round((Date.now() - m.seit) / 1000)) + ' s' : '';
}

// ------------------------------------------------------------ Folgeantwort-Vorschlag
function renderVorschlag() {
  $('vorschlag').hidden = !vorschlag;
  if (!vorschlag) return;
  $('vorschlag-titel').textContent = vorschlag.label + ' · vorgeschlagene Antwort';
  $('vorschlag-text').textContent = (vorschlag.payload.absender ? vorschlag.payload.absender + ': ' : '') + vorschlag.payload.text;
}
function vorschlagEntscheiden(aktion) { if (vorschlag) post('/api/vorschlag', {id: vorschlag.id, aktion}); }
$('vorschlag-senden').onclick = () => vorschlagEntscheiden('senden');
$('vorschlag-weg').onclick = () => vorschlagEntscheiden('verwerfen');

// ------------------------------------------------------------ Automatischer Ablauf
function renderEinstellung() {
  $('auto-folge').checked = einstellung.autoFolge;
  $('verzoegerung').value = String(einstellung.verzoegerungMs);
  if (![...$('verzoegerung').options].some(o => o.value === String(einstellung.verzoegerungMs))) $('verzoegerung').value = '1500';
  $('vorlesen').checked = einstellung.vorlesen;
}
$('auto-folge').onchange = e => post('/api/wizard', {autoFolge: e.target.checked});
$('verzoegerung').onchange = e => post('/api/wizard', {verzoegerungMs: Number(e.target.value)});
$('vorlesen').onchange = e => post('/api/wizard', {vorlesen: e.target.checked});

const STATUS = {wartet: 'geplant', gesendet: 'gesendet', 'manuell gesendet': 'schon manuell gesendet', abgebrochen: 'abgebrochen', verfallen: 'verfallen', ersetzt: 'ersetzt', 'entfällt (Reaktion)': 'entfällt – Testperson hat reagiert'};
function renderGeplant() {
  const s = sitzung, a = aktuelleAufgabe();
  const liste = s && Number.isInteger(s.index) ? geplant.filter(g => g.aufgabe === s.index) : [];
  // Vor dem Start: geplanten Zeitplan der Aufgabe als Vorschau zeigen
  const vorschau = !liste.length && a?.zeitplan && s.phase === 'intro' ? a.zeitplan.map(z => `<li><span>${esc(K.kiVorlagen.find(v => v.id === z.vorlage)?.text.slice(0, 70) || z.vorlage)} …</span><span class="status">${z.nachVorlage ? `${z.nach} s nach „${esc(z.nachVorlage)}“` : `${z.nach} s nach Start`}${z.wennKeineReaktion ? ', nur ohne Reaktion' : ''}</span></li>`).join('') : '';
  $('geplant').innerHTML = vorschau || liste.slice().reverse().map(g => {
    const rest = Math.max(0, Math.ceil((g.faellig - Date.now()) / 1000));
    return `<li class="${g.status === 'wartet' ? 'wartet' : ''}"><span><b>${g.art === 'folge' ? '↪ ' : '⏱ '}${esc(g.label)}</b></span>
      ${g.status === 'wartet' ? `<span class="knoepfe"><span class="zeit" data-faellig="${g.faellig}">in ${rest} s</span><button type="button" data-jetzt="${g.id}">Jetzt</button><button type="button" data-abbrechen="${g.id}">Abbrechen</button></span>` : `<span class="status">${esc(STATUS[g.status] || g.status)}${g.gesendet ? ' · ' + uhr(g.gesendet) : ''}</span>`}
      <span class="text">${g.bedingung === 'keineReaktion' ? 'nur ohne Reaktion · ' : ''}${esc(g.payload.absender ? g.payload.absender + ': ' : '')}${esc(g.payload.text.slice(0, 110))}</span></li>`;
  }).join('');
  $('geplant-leer').hidden = !!(vorschau || liste.length);
}
$('geplant').addEventListener('click', e => {
  const j = e.target.closest('[data-jetzt]'), a = e.target.closest('[data-abbrechen]');
  if (j) post('/api/geplant', {id: j.dataset.jetzt, aktion: 'jetzt'});
  if (a) post('/api/geplant', {id: a.dataset.abbrechen, aktion: 'abbrechen'});
});

// ------------------------------------------------------------ Live-Zustand
function renderZustand() {
  if (!zustand) { $('zustand-roboter').innerHTML = '<tr><td colspan="5">Noch keine Daten vom iPad.</td></tr>'; return; }
  $('zustand-ansicht').textContent = 'Ansicht: ' + (zustand.ansicht || '–');
  $('zustand-zeit').textContent = zustandZeit ? '· Stand ' + uhr(zustandZeit) : '';
  $('zustand-roboter').innerHTML = zustand.roboter.map(r => `<tr class="${r.warnung}"><td><b>${esc(r.name)}</b>${r.traeger ? `<br><small>${esc(r.geraet)}</small>` : ''}</td><td>${esc(r.status)}${r.restMin != null && r.fortschritt < 100 ? `<br><small>noch ${r.restMin} min</small>` : ''}</td><td>${esc(r.ort)}</td><td class="n">${r.fortschritt == null ? '–' : r.fortschritt + ' %'}</td><td class="n">${r.hubwerk == null ? '–' : r.hubwerk + ' %'}</td></tr>`).join('');
  $('zustand-plan').innerHTML = `Einsatzplan: <b>${zustand.plan.uebernommen ? 'übernommen' : 'Entwurf'}</b>${zustand.plan.vorschlagAktiv ? ' · KI-Vorschlag aktiv' : ''}`;
  const wichtig = zustand.auftraege.filter(t => !t.fahrzeug || t.neu);
  $('zustand-auftraege').innerHTML = wichtig.map(t => `<li>${t.neu ? '<span class="neu">neu</span> ' : ''}${esc(t.arbeit)} · ${esc(t.feld)} · ${esc(t.prioritaet)} · ${t.fahrzeug ? esc(t.fahrzeug) : '<i>nicht zugeteilt</i>'}</li>`).join('') || '<li>Alle Aufträge zugeteilt.</li>';
}

// ------------------------------------------------------------ Verlauf
function renderVerlauf() {
  const wer = k => k.art.startsWith('testleitung-') ? (k.art === 'testleitung-transkript' ? 'Gesagt' : k.quelle === 'zeitplan' ? 'Zeitplan' : k.quelle === 'folge' ? 'Folgeantwort' : 'Assistent') : 'Testperson';
  const was = k => ({'ki-start': 'startet Spracheingabe', 'ki-stop': 'beendet Spracheingabe', 'ki-aktion': 'tippt „' + (k.text || k.aktion) + '“', 'testleitung-denkt': '„Einen Moment …“', 'testleitung-ausblenden': 'ausgeblendet'}[k.art] || k.text);
  $('ki-verlauf').innerHTML = (sitzung?.ki || []).slice(-60).reverse().map(k => `<li><time>${uhr(k.zeit)}</time><span class="wer">${wer(k)}:</span>${esc(was(k))}</li>`).join('');
}

// ------------------------------------------------------------ Oberfläche steuern (Szenario und Hilfen)
const ROBOTER = Object.entries(K.roboterNamen || {}).map(([id, name]) => ({id: Number(id), name}));
const STOERUNG_TEXT = {festgefahren: 'festgefahren', hindernis: 'Hindernis', verbindung: 'keine Verbindung', akku: 'Akku/Tank fast leer', saatgut: 'Saatgut fast leer', keine: 'Störung behoben'};
const ORT_TEXT = {hofplatz: 'Hofplatz', maschinenhalle: 'Maschinenhalle', werkstatt: 'Werkstatt', hofausfahrt: 'Hofausfahrt'};
const optionen = (liste, wert = x => x.id, text = x => x.name) => liste.map(x => `<option value="${esc(wert(x))}">${esc(text(x))}</option>`).join('');
async function steuern(befehl, daten = {}) {
  const res = await fetch('/api/steuerung', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({befehl, ...daten})});
  if (!res.ok) { const f = await res.json().catch(() => ({})); $('hilfe-status').textContent = 'Nicht ausgeführt: ' + (f.fehler || res.status); }
  return res.ok;
}
function steuerungAuswahlFuellen() {
  $('st-roboter').innerHTML = optionen(ROBOTER);
  $('vb-feld').innerHTML = optionen(Object.entries(K.felder || {}).map(([id, name]) => ({id, name})));
  const gruppen = [...new Set((K.hervorhebenZiele || []).map(z => z.gruppe))];
  $('hv-ziel').innerHTML = gruppen.map(g => `<optgroup label="${esc(g)}">${optionen(K.hervorhebenZiele.filter(z => z.gruppe === g), z => z.id, z => z.label)}</optgroup>`).join('');
  steuerungZustandFuellen();
}
// Auswahllisten, die vom Live-Zustand abhängen (Fahrzeuge auf dem Hof, laufende Aufträge, Geräte).
function steuerungZustandFuellen() {
  const merken = id => $(id).value, setzen = (id, wert) => { if ([...$(id).options].some(o => o.value === wert)) $(id).value = wert; };
  const rob = zustand?.roboter || [];
  const hof = rob.length ? rob.filter(r => r.fortschritt == null) : ROBOTER.filter(r => [5, 6].includes(r.id));
  const laufend = rob.filter(r => r.fortschritt != null && r.fortschritt < 100);
  const traeger = rob.length ? rob.filter(r => r.traeger) : ROBOTER.filter(r => [1, 4, 5, 6].includes(r.id));
  const a = merken('st-hof-roboter'), b = merken('st-fertig-roboter'), c = merken('st-geraet-roboter'), d = merken('st-geraet');
  $('st-hof-roboter').innerHTML = optionen(hof);
  $('st-fertig-roboter').innerHTML = optionen(laufend, r => r.id, r => `${r.name} (${r.fortschritt} %)`);
  $('st-geraet-roboter').innerHTML = optionen(traeger);
  $('st-geraet').innerHTML = '<option value="">Gerät abbauen</option>' + optionen(zustand?.geraete || [], g => g.id, g => g.name + (g.traeger ? ` (an ${K.roboterNamen[g.traeger]})` : '')) + '<option value="standard">Ausgangszustand</option>';
  setzen('st-hof-roboter', a); setzen('st-fertig-roboter', b); setzen('st-geraet-roboter', c); setzen('st-geraet', d);
}
function renderWelt() {
  document.querySelectorAll('[data-wetter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.wetter === (welt.wetter || 'normal'))));
  const teile = [];
  if (welt.wetter === 'unwetter') teile.push('Unwetterwarnung');
  Object.entries(welt.roboter || {}).forEach(([id, o]) => {
    const n = K.roboterNamen[id] || 'Roboter ' + id, t = [];
    if (o.stoerung) t.push(STOERUNG_TEXT[o.stoerung] || o.stoerung);
    if (o.fortschritt != null) t.push(o.fortschritt + ' %');
    if (o.ort) t.push(ORT_TEXT[o.ort] || o.ort);
    if ('geraet' in o) t.push(o.geraet ? (zustand?.geraete?.find(g => g.id === o.geraet)?.name || o.geraet) : 'Gerät abgebaut');
    if (t.length) teile.push(`${n}: ${t.join(', ')}`);
  });
  $('st-welt').textContent = teile.length ? teile.join(' · ') : 'Ausgangszustand';
}
// Zeit vorspulen: Fortschritt laufender, nicht gestörter Aufträge aus Restzeit und Fortschritt hochrechnen.
function vorspulen(minuten) {
  const werte = {};
  (zustand?.roboter || []).forEach(r => {
    if (r.fortschritt == null || r.fortschritt >= 100 || r.restMin == null || r.warnung === 'fehler' || ['Pause · Manuell', 'Gestoppt'].includes(r.status)) return;
    const proProzent = r.restMin / Math.max(1, 100 - r.fortschritt), rest = Math.max(0, r.restMin - minuten);
    werte[r.id] = {fortschritt: rest === 0 ? 100 : Math.round(100 - rest / proProzent), restMin: rest};
  });
  if (!Object.keys(werte).length) { $('hilfe-status').textContent = 'Kein laufender Auftrag, der vorankommen kann.'; return; }
  steuern('fortschritt', {werte, minuten});
}
$('st-ausloesen').onclick = () => steuern('stoerung', {roboter: Number($('st-roboter').value), art: $('st-art').value});
document.querySelectorAll('[data-wetter]').forEach(b => { b.onclick = () => steuern('wetter', {art: b.dataset.wetter}); });
document.querySelectorAll('[data-vorspulen]').forEach(b => { b.onclick = () => vorspulen(Number(b.dataset.vorspulen)); });
$('st-fertig').onclick = () => { const id = $('st-fertig-roboter').value; if (id) steuern('fortschritt', {werte: {[id]: {fortschritt: 100, restMin: 0}}, minuten: 'fertig'}); };
$('st-fahren').onclick = () => { if ($('st-hof-roboter').value) steuern('position', {roboter: Number($('st-hof-roboter').value), ort: $('st-ort').value}); };
$('st-anbauen').onclick = () => steuern('geraet', {roboter: Number($('st-geraet-roboter').value), geraet: $('st-geraet').value});
$('st-zuruecksetzen').onclick = async () => {
  if (!confirm('Szenario auf den Ausgangszustand zurücksetzen?')) return;
  const ok = await steuern('welt-zuruecksetzen');
  if (ok) {
    $('st-welt').textContent = 'Ausgangszustand';
    $('hilfe-status').textContent = 'Szenario wurde auf den Ausgangszustand zurückgesetzt.';
  }
};
$('hv-zeigen').onclick = () => {
  if (sitzung?.phase !== 'laeuft') { $('hilfe-status').textContent = 'Hilfen wirken nur während einer laufenden Aufgabe.'; return; }
  steuern('hervorheben', {ziel: $('hv-ziel').value, text: $('hv-text').value.trim(), navigieren: $('hv-navigieren').checked}).then(ok => { if (ok) $('hilfe-status').textContent = 'Hervorhebung gesendet …'; });
};
$('vb-los').onclick = async () => {
  if (sitzung?.phase !== 'laeuft') { $('hilfe-status').textContent = 'Hilfen wirken nur während einer laufenden Aufgabe.'; return; }
  const feld = Number($('vb-feld').value);
  const ok = await steuern('vorbereiten', {feld, arbeit: $('vb-arbeit').value, prioritaet: $('vb-prio').value});
  if (ok && $('vb-ansage').checked) post('/api/ki', {art: 'antwort', text: `Ich habe den Auftrag für „${K.felder[feld]}“ vorbereitet. Bitte prüfe ihn und übertrage ihn in den Aufgabenspeicher.`});
  if (ok) $('hilfe-status').textContent = 'Planung für ' + K.felder[feld] + ' vorausgefüllt.';
};
$('hilfe-ki-vorschlag').onclick = async () => {
  if (sitzung?.phase !== 'laeuft') { $('hilfe-status').textContent = 'Hilfen wirken nur während einer laufenden Aufgabe.'; return; }
  const ok = await post('/api/ki', {
    art: 'antwort',
    text: 'Ich erstelle jetzt einen KI-Vorschlag für die Aufträge und öffne ihn in der Disposition.',
    aktion: 'ki-vorschlag',
    modus: 'direkt',
    aktionLabel: 'KI-Vorschlag in Disposition ausführen'
  });
  if (ok) $('hilfe-status').textContent = 'KI-Vorschlag in der Disposition ausgeführt.';
};
// Rückmeldung des iPads zu Hilfen
function hilfeRueckmeldung(e) {
  if (e.typ === 'wizard-ausgefuehrt') $('hilfe-status').textContent = e.ok ? `Auf dem iPad ausgeführt (${e.ziel}).` : `Nicht ausgeführt: ${e.grund} (${e.ziel}).`;
  if (e.typ === 'hervorhebung-ende') $('hilfe-status').textContent = `Hervorhebung beendet: ${e.grund}.`;
  if (e.typ === 'vorbereitet-gespeichert') $('hilfe-status').textContent = 'Testperson hat die vorbereitete Planung übertragen.';
}

function renderAlles() { renderKopf(); renderVorlagen(); renderMikro(); renderVorschlag(); renderGeplant(); renderZustand(); renderVerlauf(); renderEinstellung(); }

// ------------------------------------------------------------ Verbindung
async function ladeEreignisse() {
  if (!sitzung) { ereignisse = []; return; }
  try { ereignisse = await (await fetch('/api/ereignisse?sitzung=' + encodeURIComponent(sitzung.id))).json(); } catch { ereignisse = []; }
  renderMikro();
}
function verbinden() {
  const es = new EventSource('/api/strom?rolle=leitung');
  es.addEventListener('sitzung', e => {
    const neu = JSON.parse(e.data), wechsel = neu?.id !== sitzung?.id, aufgabeAlt = sitzung?.index, phaseAlt = sitzung?.phase;
    sitzung = neu;
    if (wechsel) { ladeEreignisse(); zustand = null; }
    renderKopf(); renderVerlauf(); renderGeplant(); renderMikro();
    if (wechsel || aufgabeAlt !== sitzung?.index || phaseAlt !== sitzung?.phase) renderVorlagen();
  });
  es.addEventListener('geraete', e => {
    const g = JSON.parse(e.data);
    $('ipad-status').textContent = g.ipad ? 'iPad verbunden' : 'iPad nicht verbunden';
    $('ipad-status').className = 'geraet' + (g.ipad ? ' ok' : '');
  });
  es.addEventListener('live', e => { const neu = JSON.parse(e.data); ereignisse.push(...neu); neu.forEach(hilfeRueckmeldung); if (ereignisse.length > 4000) ereignisse = ereignisse.slice(-3000); renderMikro(); });
  es.addEventListener('welt', e => { welt = JSON.parse(e.data) || {wetter: 'normal', roboter: {}}; renderWelt(); });
  es.addEventListener('ki-protokoll', e => { if (sitzung) { sitzung.ki.push(JSON.parse(e.data)); renderVerlauf(); } });
  es.addEventListener('wizard', e => { einstellung = JSON.parse(e.data); renderEinstellung(); });
  es.addEventListener('geplant', e => { geplant = JSON.parse(e.data) || []; renderGeplant(); });
  es.addEventListener('vorschlag', e => { vorschlag = JSON.parse(e.data); renderVorschlag(); });
  es.addEventListener('zustand', e => { zustand = JSON.parse(e.data); zustandZeit = Date.now(); renderZustand(); steuerungZustandFuellen(); renderWelt(); });
  es.onerror = () => { $('ipad-status').textContent = 'Server nicht erreichbar'; $('ipad-status').className = 'geraet'; };
}
// Countdown und Wartezeit sekündlich aktualisieren
setInterval(() => {
  renderMikro();
  document.querySelectorAll('[data-faellig]').forEach(el => { el.textContent = 'in ' + Math.max(0, Math.ceil((Number(el.dataset.faellig) - Date.now()) / 1000)) + ' s'; });
}, 500);
steuerungAuswahlFuellen();
renderAlles();
renderWelt();
verbinden();
