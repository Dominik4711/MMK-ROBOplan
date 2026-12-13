// ROBOplan-Nutzertest: vom Wizard gesteuerte Szenario-Welt und Hilfen auf dem iPad.
// Wird nach app.js und vor teilnehmer.js geladen (nur mit app.html?studie=1).
//
// Welt (vom Server, absolut): {wetter: 'normal'|'unwetter', roboter: {id: {stoerung, fortschritt, restMin, ort, geraet}}}
// Sie wird immer vollständig auf den Ausgangszustand der App angewendet und ist dadurch wiederholbar.
(function () {
  'use strict';
  const K = window.STUDIE_KONFIG;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const warte = ms => new Promise(r => setTimeout(r, ms));
  const tn = () => window.studieTeilnehmer || {protokoll() {}, metrikenAendern() {}};
  // Aktionen, die der Wizard auslöst, nicht als Bedienung der Testperson zählen.
  const fremd = (ms = 900) => { window.studieFremd = Date.now() + ms; };

  // ------------------------------------------------------------ Ausgangszustand
  const basisOps = JSON.parse(JSON.stringify(fleetOperatingStates));
  const basisGeraete = {...fleetMountedImplements};
  const basisAlarm = new Map(data.map(r => [r.id, r.alert ? {...r.alert} : null]));
  // Das aktuelle Frontend speichert die Ausgangswerte direkt im Roboterobjekt.
  // Ältere Wizard-Versionen erwarteten dafür noch eine verschachtelte `basis`-Struktur.
  const basisRoboter = new Map(data.map(r => [r.id, {
    status: r.status, time: r.time, b: r.b, p: r.p, x: r.x, y: r.y,
    area: r.area, atFarm: r.atFarm, hofOrt: r.hofOrt || ''
  }]));
  function restMin(text) {
    const h = /(\d+)\s*h/.exec(text || ''), m = /(\d+)\s*min/.exec(text || '');
    return h || m ? (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0) : null;
  }
  function dauerText(min) {
    if (min == null) return '';
    if (min <= 0) return 'Fertig';
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  }

  const STOERUNGEN = {
    festgefahren: () => ({code: 'F-204', severity: 'error', message: 'Festgefahren', bereich: 'Fahrantrieb', details: 'Kein Vortrieb. Roboter benötigt Unterstützung.', op: 'Festgefahren · Eingriff nötig', action: 'Abschleppdienst anrufen'}),
    hindernis: () => ({code: 'F-311', severity: 'error', message: 'Hindernis erkannt', bereich: 'Umfeldsensorik', details: 'Hindernis im Fahrweg. Der Roboter hat sicher angehalten.', op: 'Hindernis erkannt · angehalten', action: 'Hindernis prüfen und Fahrweg freigeben'}),
    verbindung: () => ({code: 'F-402', severity: 'error', message: 'Keine Verbindung', bereich: 'Funkverbindung', details: 'Seit einigen Minuten keine Daten. Angezeigt wird die letzte bekannte Position.', op: 'Verbindung verloren · letzte Position', action: 'Funkverbindung und Antenne prüfen'}),
    akku: v => ({code: 'W-118', severity: 'warning', message: v.fixed ? 'Akku fast leer' : 'Tank fast leer', bereich: v.fixed ? 'Energieversorgung · Akku' : 'Kraftstoffversorgung', details: v.fixed ? 'Akkustand 9 % · Rückkehr zur Ladestation empfohlen.' : 'Tankfüllstand 9 % · Tanken empfohlen.', energie: 9, action: v.fixed ? 'Roboter zur Ladestation fahren und Akku laden' : 'Tank auffüllen'}),
    saatgut: () => ({code: 'W-302', severity: 'warning', message: 'Saatgut fast leer', bereich: 'Sämaschine · Saatgutbehälter', details: 'Saatgutfüllstand 8 % · 48 kg verbleibend.', action: 'Saatgut vor der nächsten Aufgabe nachfüllen'})
  };
  // Positionen auf dem Hof (Koordinaten der Hofkarte, 1040 × 900).
  const ORTE = {
    hofplatz: {name: 'Hofplatz', xy: id => [id === 5 ? 120 : id === 6 ? 180 : 150, 790]},
    maschinenhalle: {name: 'Maschinenhalle', xy: () => [245, 668]},
    werkstatt: {name: 'Werkstatt', xy: () => [92, 800]},
    hofausfahrt: {name: 'Hofausfahrt', xy: () => [300, 738]}
  };

  // Störungen laufen über den Fehlerspeicher der App (robotMaintenanceRecords): Der Wizard legt
  // einen aktiven Eintrag an bzw. setzt aktive Einträge auf „behoben“. Quittieren und Maßnahmen
  // der Testperson bleiben dabei erhalten; geändert wird nur, wenn der Wizard die Störung ändert.
  const mitFehlerspeicher = typeof robotMaintenanceRecords !== 'undefined' && typeof robotIssueSeed === 'function';
  const angewendet = {};
  const jetztIso = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
  function fehlerspeicher(id) {
    if (!robotMaintenanceRecords[id]) robotMaintenanceRecords[id] = {issues: robotIssueSeed(id), history: []};
    return robotMaintenanceRecords[id];
  }
  function stoerungAnwenden(r, art, v) {
    if ((angewendet[r.id] || '') === (art || '')) return;
    const rec = fehlerspeicher(r.id);
    rec.issues = rec.issues.filter(i => !i.wizard);
    rec.issues.forEach(i => { if (i.wizardUnterdrueckt) { i.status = i.wizardVorher; i.resolved = ''; delete i.wizardUnterdrueckt; delete i.wizardVorher; } });
    if (art === 'keine') {
      rec.issues.forEach(i => { if (robotIssueIsCurrent(i)) { i.wizardUnterdrueckt = true; i.wizardVorher = i.status; i.status = 'resolved'; i.resolved = jetztIso(); } });
    } else if (STOERUNGEN[art]) {
      const m = STOERUNGEN[art](v);
      rec.issues.unshift({id: `${r.id}-wizard-${Date.now()}`, name: m.message, severity: m.severity, code: m.code, component: m.bereich, occurred: jetztIso(),
        resolved: '', acknowledgedAt: '', description: m.details, action: m.action || m.op || 'Meldung prüfen', status: 'active', current: true, wizard: true});
    }
    if (typeof robotMaintenanceState !== 'undefined' && robotMaintenanceState.robotId === r.id) robotMaintenanceState.issues = rec.issues;
    angewendet[r.id] = art || '';
  }

  let welt = {wetter: 'normal', roboter: {}};
  function anwenden(neu) {
    welt = neu && typeof neu === 'object' ? neu : {wetter: 'normal', roboter: {}};
    const szenarioReset = welt.wetter === 'normal' && !Object.keys(welt.roboter || {}).length;
    if (szenarioReset) {
      Object.keys(angewendet).forEach(id => delete angewendet[id]);
      if (typeof globalEmergencyActive !== 'undefined') globalEmergencyActive = false;
      emergencyPreviousActions.clear();
      emergencyPreviousAlerts.clear();
      emergencyReleaseChoices.clear();
      emergencyBlockedRobots.clear();
      robotEmergencyPreviousAlerts.clear();
    }
    Object.keys(fleetOperatingStates).forEach(k => delete fleetOperatingStates[k]);
    Object.assign(fleetOperatingStates, JSON.parse(JSON.stringify(basisOps)));
    Object.keys(fleetMountedImplements).forEach(k => delete fleetMountedImplements[k]);
    Object.assign(fleetMountedImplements, basisGeraete);
    data.forEach(r => {
      const b = basisRoboter.get(r.id) || {}, o = welt.roboter?.[r.id] || {}, v = fleetVehicles.find(x => x.id === r.id);
      Object.assign(r, {status: b.status, time: b.time, b: b.b, p: b.p, x: b.x, y: b.y, area: b.area, atFarm: b.atFarm, hofOrt: b.hofOrt});
      r.alert = basisAlarm.get(r.id) ? {...basisAlarm.get(r.id)} : null;
      if (mitFehlerspeicher && szenarioReset && robotMaintenanceRecords[r.id]) {
        const history = robotMaintenanceRecords[r.id].history || [];
        robotMaintenanceRecords[r.id] = {issues: robotIssueSeed(r.id), history};
      }
      if (mitFehlerspeicher) {
        stoerungAnwenden(r, o.stoerung, v);
        r.alert = robotSystemAlert(r.id);
        const m = STOERUNGEN[o.stoerung]?.(v);
        if (r.alert && m && r.alert.message === m.message) Object.assign(r.alert, {bereich: m.bereich, details: m.details, energie: m.energie});
      } else if (o.stoerung === 'keine') r.alert = null;
      else if (STOERUNGEN[o.stoerung]) r.alert = STOERUNGEN[o.stoerung](v);
      if (o.fortschritt != null && !r.atFarm) {
        r.p = o.fortschritt; r.time = dauerText(o.restMin);
        if (r.p >= 100) { r.status = 'Auftrag erledigt'; r.time = 'Fertig'; }
      }
      if (o.ort && ORTE[o.ort] && r.atFarm) {
        const [x, y] = ORTE[o.ort].xy(r.id);
        r.x = x / 10.4; r.y = y / 9; r.hofOrt = ORTE[o.ort].name;
      }
      if ('geraet' in o && !v.fixed) {
        fleetMountedImplements[r.id] = o.geraet || null;
        if (fleetOperatingStates[r.id]?.kind === 'setup') delete fleetOperatingStates[r.id];
      }
      if (r.alert?.energie != null) r.b = Math.min(r.b, r.alert.energie);
      if (r.alert?.severity === 'error') {
        r.status = r.alert.message; r.time = 'Eingriff nötig';
        fleetOperatingStates[r.id] = {kind: 'error', label: 'Fehler', detail: r.alert.op || r.alert.message + ' · Eingriff nötig'};
      } else if (fleetOperatingStates[r.id]?.kind === 'error') {
        delete fleetOperatingStates[r.id];
      }
    });
    wetterAnwenden(welt.wetter);
    try { roboterkartenAktualisieren(); } catch (err) { console.warn(err); }
  }

  // ------------------------------------------------------------ Wetter
  const wetterPanel = document.querySelector('#home .weather');
  const original = {
    main: wetterPanel?.querySelector('.weather-main')?.innerHTML,
    rows: [...(wetterPanel?.querySelectorAll('.weather-row') || [])].map(r => r.innerHTML),
    current: document.querySelector('.weather-provider-current')?.innerHTML,
    hours: $('weather-view-hours')?.innerHTML
  };
  const UNWETTER = {
    main: '<span class="sun">⛈</span><div><div class="temp">14<small>°C</small></div><p>Unwetterwarnung: Starkregen und Sturmböen</p></div>',
    rows: [['♧ &nbsp; Niederschlag', '18 mm'], ['☂ &nbsp; Regenwahrscheinlichkeit', '90 %'], ['≋ &nbsp; Wind aus W · Böen', '48 km/h'], ['♧ &nbsp; Gefühlte Temperatur', '11 °C']],
    current: '<span class="weather-provider-sun" aria-hidden="true">⛈</span><div><strong>14 °C</strong><span>Gewitter</span></div><dl><div><dt>Wind</dt><dd>48 km/h · W, Böen</dd></div><div><dt>Regenrisiko</dt><dd>90 %</dd></div><div><dt>Niederschlag</dt><dd>18 mm</dd></div></dl>',
    hours: [['Jetzt', '☁', '16°', '60 % · 25 km/h'], ['14 Uhr', '⛈', '14°', '90 % · 48 km/h'], ['15 Uhr', '⛈', '13°', '95 % · 52 km/h'], ['16 Uhr', '🌧', '13°', '80 % · 30 km/h'], ['17 Uhr', '🌧', '14°', '60 % · 20 km/h'], ['18 Uhr', '☁', '15°', '30 % · 14 km/h']]
  };
  function wetterAnwenden(art) {
    const unwetter = art === 'unwetter';
    document.body.classList.toggle('studie-unwetter', unwetter);
    if (wetterPanel && original.main) {
      wetterPanel.querySelector('.weather-main').innerHTML = unwetter ? UNWETTER.main : original.main;
      wetterPanel.querySelectorAll('.weather-row').forEach((row, i) => { row.innerHTML = unwetter ? `<span>${UNWETTER.rows[i][0]}</span><strong>${UNWETTER.rows[i][1]}</strong>` : original.rows[i]; });
      let warnung = wetterPanel.querySelector('.studie-wetterwarnung');
      if (unwetter && !warnung) wetterPanel.querySelector('.weather-top').insertAdjacentHTML('afterend', '<p class="studie-wetterwarnung">⚠ Unwetterwarnung · Starkregen in ca. 30 Minuten</p>');
      if (!unwetter && warnung) warnung.remove();
    }
    const current = document.querySelector('.weather-provider-current');
    if (current && original.current) current.innerHTML = unwetter ? UNWETTER.current : original.current;
    if ($('weather-view-hours') && original.hours) $('weather-view-hours').innerHTML = unwetter ? UNWETTER.hours.map(([t, i, g, d]) => `<div><span>${t}</span><b>${i}</b><strong>${g}</strong><small>${d}</small></div>`).join('') : original.hours;
    if (!$('wetter').hidden) renderOverviewWeather();
  }

  // Die Haupt-App rendert die Übersichts- und Flottenkarten beim Start einmalig.
  // Wizard-Befehle ändern die zugrunde liegenden Daten jedoch später. Deshalb
  // werden die sichtbaren Statuswerte hier gezielt nachgezogen.
  function roboterkartenAktualisieren() {
    data.forEach(r => {
      const position = r.atFarm && r.hofOrt ? {x: r.x, y: r.y} : overviewRobotMapPosition(r);
      const pin = document.querySelector(`[data-map-robot="${r.id}"]`);
      if (pin) {
        pin.style.left = position.x + '%';
        pin.style.top = position.y + '%';
        pin.style.setProperty('--pin', robotStatusColor(r.id));
        pin.setAttribute('aria-label', `Wetter bei ${robotDisplayName(r.id)} anzeigen · ${fleetVehicles.find(v => v.id === r.id)?.type || 'Roboter'} · ${robotStatusLabel(r.id)}`);
      }
      const card = document.querySelector(`[data-overview-robot="${r.id}"]`);
      if (!card) return;
      const severity = r.alert?.severity || 'ok';
      card.classList.remove('robot-alert-error', 'robot-alert-warning');
      if (r.alert) card.classList.add('robot-alert-' + severity);
      const badge = card.querySelector('.statusline .badge');
      if (badge) {
        badge.classList.toggle('robot-status-badge-clickable', Boolean(r.alert));
        if (r.alert) {
          badge.setAttribute('role', 'button');
          badge.setAttribute('tabindex', '0');
          badge.setAttribute('title', r.alert.message + ' öffnen');
          badge.onclick = event => { event.preventDefault(); event.stopPropagation(); openRobotIssueFromFleet(r.id); };
          badge.onkeydown = event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); openRobotIssueFromFleet(r.id); } };
        } else {
          badge.removeAttribute('role');
          badge.removeAttribute('tabindex');
          badge.removeAttribute('title');
          badge.onclick = null;
          badge.onkeydown = null;
        }
      }
      if (badge) badge.textContent = `${severity === 'error' ? '⛔' : r.alert ? '⚠' : '●'}  ${r.alert ? r.alert.message : robotOperationalLabel(r)}`;
      const area = card.querySelector('.statusline .area');
      if (area) area.textContent = 'Einsatzort: ' + r.area;
      const ring = card.querySelector('.ring');
      if (ring) {
        ring.style.setProperty('--p', r.p);
        ring.setAttribute('aria-label', r.p + ' Prozent erledigt');
        const value = ring.querySelector('strong');
        if (value) value.innerHTML = `${r.p}<small>%</small>`;
      }
      const remaining = card.querySelector('.remaining strong');
      if (remaining) remaining.textContent = r.atFarm || window.studieWelt.restMin(r.time) === null ? r.time : r.time + ' verbleibend';
      const tool = card.querySelector(`[data-robot-tool="${r.id}"]`);
      if (tool) tool.textContent = 'Anbaugerät: ' + fleetMountedToolName(fleetVehicles.find(v => v.id === r.id));
      const miniMap = card.querySelector('.robot-static-map');
      if (miniMap) miniMap.innerHTML = robotOverviewMap(r);
    });
    const counts = data.reduce((result, robot) => {
      const alert = robotSystemAlert(robot.id) || robot.alert;
      if (alert?.severity === 'error') result.error++;
      else if (alert?.severity === 'warning') result.warning++;
      else result.ok++;
      return result;
    }, {error: 0, warning: 0, ok: 0});
    const zaehler = [['error', 'Fehler'], ['warning', 'Warnung'], ['ok', 'OK']];
    const header = document.getElementById('header-alerts');
    if (header) header.innerHTML = zaehler.map(([kind, label]) => `<span class="fleet-alert-${kind}" title="${counts[kind]} ${label}${kind === 'warning' && counts[kind] !== 1 ? 'en' : ''}" aria-label="${counts[kind]} ${label}${kind === 'warning' && counts[kind] !== 1 ? 'en' : ''}"><i aria-hidden="true"></i><b aria-hidden="true">${counts[kind]}</b><span class="header-alert-label" aria-hidden="true">${label}${kind === 'warning' && counts[kind] !== 1 ? 'en' : ''}</span></span>`).join('');
    const overviewAlerts = document.getElementById('overview-alerts');
    if (overviewAlerts) overviewAlerts.innerHTML = `<button type="button" class="fleet-alert-error" data-robot-filter="error" aria-pressed="false" onclick="filterOverviewRobots('error')"><i aria-hidden="true"></i>${counts.error} Fehler</button><button type="button" class="fleet-alert-warning" data-robot-filter="warning" aria-pressed="false" onclick="filterOverviewRobots('warning')"><i aria-hidden="true"></i>${counts.warning} Warnung${counts.warning === 1 ? '' : 'en'}</button><button type="button" class="fleet-alert-ok" data-robot-filter="ok" aria-pressed="false" onclick="filterOverviewRobots('ok')"><i aria-hidden="true"></i>${counts.ok} OK</button>`;
    if (!document.getElementById('fehler')?.hidden) renderFaultOverview();
    if (!document.getElementById('roboterdetail')?.hidden && robotProfileId) renderRobotProfile(robotProfileId);
  }
  // Tagesvorschau und Regenradar werden beim Öffnen der Wetterseite neu erzeugt.
  const origWetterSeite = window.renderOverviewWeather;
  window.renderOverviewWeather = function () {
    origWetterSeite();
    if (welt.wetter !== 'unwetter') return;
    const heute = $('weather-view-days')?.firstElementChild;
    if (heute) heute.innerHTML = '<strong>Heute</strong><span>⛈</span><b>15°</b><span>9°</span><small>90 % Regenrisiko</small>';
    const svg = $('weather-radar-map')?.querySelector('svg'), feld = fields.find(f => f.id === 5);
    if (svg && feld) svg.insertAdjacentHTML('beforeend', `<g pointer-events="none" aria-hidden="true"><ellipse cx="${feld.x - 40}" cy="${feld.y}" rx="230" ry="170" fill="#3f6fc2" opacity=".35"/><ellipse cx="${feld.x - 20}" cy="${feld.y + 10}" rx="140" ry="100" fill="#5b3fb0" opacity=".45"/><ellipse cx="${feld.x}" cy="${feld.y + 20}" rx="70" ry="52" fill="#b0306b" opacity=".5"/></g>`);
  };

  // ------------------------------------------------------------ Hilfe: Element hervorheben
  let zeiger = null;
  function sichtbar(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]'); }
  function finde(selektor) {
    const alle = [...document.querySelectorAll(selektor)];
    return alle.find(sichtbar) || alle.find(el => el.closest('details:not([open])') && !el.closest('[hidden]')) || null;
  }
  function zeigerEntfernen(grund) {
    if (!zeiger) return;
    cancelAnimationFrame(zeiger.frame); clearTimeout(zeiger.timer);
    document.removeEventListener('pointerdown', zeiger.tipp, true);
    zeiger.el.remove();
    tn().protokoll('hervorhebung-ende', {ziel: zeiger.id, grund});
    zeiger = null;
  }
  function zeigen(ziel, el, text) {
    zeigerEntfernen('ersetzt');
    const box = document.createElement('div');
    box.className = 'studie-zeiger'; box.setAttribute('data-studie-ui', ''); box.setAttribute('aria-hidden', 'true');
    box.innerHTML = `<span class="studie-zeiger-text">${esc(text || 'Hier tippen')}</span>`;
    (el.closest('dialog[open]') || document.body).append(box);
    const z = {id: ziel.id, el: box, ziel: el};
    const setzen = () => {
      const r = el.getBoundingClientRect(), pad = 6;
      Object.assign(box.style, {left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px'});
      box.classList.toggle('unten', r.top < 70);
      z.frame = requestAnimationFrame(setzen);
    };
    setzen();
    z.tipp = e => { if (el.contains(e.target)) zeigerEntfernen('angetippt'); };
    document.addEventListener('pointerdown', z.tipp, true);
    z.timer = setTimeout(() => zeigerEntfernen('zeit abgelaufen'), 9000);
    zeiger = z;
  }
  async function hervorheben({ziel: id, text, navigieren}) {
    const ziel = K.hervorhebenZiele?.find(z => z.id === id);
    if (!ziel) return tn().protokoll('wizard-ausgefuehrt', {ziel: 'hervorheben:' + id, ok: false, grund: 'unbekanntes Ziel'});
    let el = finde(ziel.selektor);
    if (!el && navigieren && ziel.seite && location.hash !== ziel.seite) {
      fremd(); location.hash = ziel.seite.slice(1); await warte(400);
      el = finde(ziel.selektor);
    }
    if (!el) return tn().protokoll('wizard-ausgefuehrt', {ziel: 'hervorheben:' + id, ok: false, grund: 'auf dieser Seite nicht sichtbar'});
    const zu = el.closest('details:not([open])');
    if (zu && !el.matches('summary')) { zu.open = true; await warte(60); }
    el.scrollIntoView({block: 'center', behavior: 'smooth'});
    zeigen(ziel, el, text);
    tn().protokoll('wizard-ausgefuehrt', {ziel: 'hervorheben:' + id, ok: true});
  }

  // ------------------------------------------------------------ Hilfe: Aufgabenplanung vorausfüllen
  let vorbereitet = null;
  function hinweisEntfernen() { document.querySelector('.studie-vorbereitet')?.remove(); }
  async function vorbereiten({feld, arbeit, prioritaet}) {
    fremd(1500);
    if (location.hash !== '#ackerschlagskarte') { location.hash = 'ackerschlagskarte'; await warte(150); }
    openFieldPlanner(feld);
    const op = $('planner-operation');
    if (arbeit && [...op.options].some(o => o.value === arbeit)) { op.value = arbeit; updatePlannerOperation(); }
    if (prioritaet && [...$('planner-priority').options].some(o => o.value === prioritaet)) $('planner-priority').value = prioritaet;
    hinweisEntfernen();
    $('field-planner').insertAdjacentHTML('afterbegin', '<p class="studie-vorbereitet" role="status"><b>✦ Vom KI-Assistenten vorbereitet.</b> Bitte prüfen und dann in den Aufgabenspeicher übertragen.</p>');
    vorbereitet = {feld};
    tn().protokoll('wizard-ausgefuehrt', {ziel: 'vorbereiten', ok: true, feld, arbeit, prioritaet});
  }
  const origOeffnen = window.openFieldPlanner, origSchliessen = window.closeFieldPlanner, origSpeichern = window.saveFieldTask;
  window.openFieldPlanner = function (...a) { hinweisEntfernen(); if (!window.studieFremd || Date.now() > window.studieFremd) vorbereitet = null; return origOeffnen.apply(this, a); };
  window.closeFieldPlanner = function (...a) { hinweisEntfernen(); vorbereitet = null; return origSchliessen.apply(this, a); };
  window.saveFieldTask = function (...a) {
    const vorher = dispatchTasks.length, ergebnis = origSpeichern.apply(this, a);
    if (vorbereitet && dispatchTasks.length > vorher && plannedFieldId === vorbereitet.feld) {
      tn().protokoll('vorbereitet-gespeichert', {ziel: 'Feld ' + vorbereitet.feld});
      tn().metrikenAendern(m => { m.aktionen.push({name: 'wizard-vorbereitet', args: [vorbereitet.feld]}); });
      const hinweis = document.querySelector('.studie-vorbereitet');
      if (hinweis) hinweis.innerHTML = '<b>✦ Vom KI-Assistenten vorbereitet</b> · übertragen.';
      vorbereitet = null;
    }
    return ergebnis;
  };

  function steuerung(cmd) {
    if (cmd.befehl === 'hervorheben') hervorheben(cmd);
    else if (cmd.befehl === 'vorbereiten') vorbereiten(cmd);
  }

  window.roboplanAktualisieren = roboterkartenAktualisieren;
  window.studieWelt = {anwenden, steuerung, restMin, aktuell: () => welt};
})();
