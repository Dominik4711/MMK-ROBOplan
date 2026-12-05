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
let zustand = null, zustandZeit = 0, vorschlag = null, nummeriert = [], bearbeitet = null;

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
  $('zustand-roboter').innerHTML = zustand.roboter.map(r => `<tr class="${r.warnung}"><td><b>${esc(r.name)}</b></td><td>${esc(r.status)}</td><td>${esc(r.ort)}</td><td class="n">${r.fortschritt == null ? '–' : r.fortschritt + ' %'}</td><td class="n">${r.hubwerk == null ? '–' : r.hubwerk + ' %'}</td></tr>`).join('');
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
  es.addEventListener('live', e => { ereignisse.push(...JSON.parse(e.data)); if (ereignisse.length > 4000) ereignisse = ereignisse.slice(-3000); renderMikro(); });
  es.addEventListener('ki-protokoll', e => { if (sitzung) { sitzung.ki.push(JSON.parse(e.data)); renderVerlauf(); } });
  es.addEventListener('wizard', e => { einstellung = JSON.parse(e.data); renderEinstellung(); });
  es.addEventListener('geplant', e => { geplant = JSON.parse(e.data) || []; renderGeplant(); });
  es.addEventListener('vorschlag', e => { vorschlag = JSON.parse(e.data); renderVorschlag(); });
  es.addEventListener('zustand', e => { zustand = JSON.parse(e.data); zustandZeit = Date.now(); renderZustand(); });
  es.onerror = () => { $('ipad-status').textContent = 'Server nicht erreichbar'; $('ipad-status').className = 'geraet'; };
}
// Countdown und Wartezeit sekündlich aktualisieren
setInterval(() => {
  renderMikro();
  document.querySelectorAll('[data-faellig]').forEach(el => { el.textContent = 'in ' + Math.max(0, Math.ceil((Number(el.dataset.faellig) - Date.now()) / 1000)) + ' s'; });
}, 500);
renderAlles();
verbinden();
