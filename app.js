/* Ett ord om dagen — un mot suédois par jour.
 * JavaScript vanilla, sans dépendance ni étape de build.
 *
 * Toute la logique de date est calculée dans le fuseau Europe/Stockholm
 * (via Intl.DateTimeFormat), jamais avec l'heure locale du navigateur :
 * tout le monde voit le même mot au même moment, et le changement d'heure
 * (DST) est géré par la base de fuseaux horaires du navigateur.
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Constantes                                                          */
  /* ------------------------------------------------------------------ */

  var TZ = 'Europe/Stockholm';
  var START = { y: 2026, m: 12, d: 1 }; // jour 1 = 1er décembre 2026
  var TOTAL_DAYS = 365;
  var DAY_MS = 86400000;
  var CSV_URL = 'data/words.csv';

  /* ------------------------------------------------------------------ */
  /* Parseur CSV (RFC 4180) : guillemets, "" échappés, virgules et        */
  /* sauts de ligne dans les champs, fins de ligne CRLF ou LF, BOM.       */
  /* ------------------------------------------------------------------ */

  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i = 0;
    var n = text.length;

    while (i < n) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') {
        if (field !== '') throw new Error('CSV : guillemet inattendu ligne ' + (rows.length + 1));
        inQuotes = true; i++; continue;
      }
      if (c === ',') { row.push(field); field = ''; i++; continue; }
      if (c === '\r' || c === '\n') {
        row.push(field); field = '';
        rows.push(row); row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
        i++; continue;
      }
      field += c; i++;
    }
    if (inQuotes) throw new Error('CSV : guillemet non fermé');
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    // Ignore les lignes vides (ex. saut de ligne final)
    return rows.filter(function (r) { return !(r.length === 1 && r[0].trim() === ''); });
  }

  function csvToWords(text) {
    var rows = parseCSV(text);
    var header = rows.shift().map(function (h) { return h.trim(); });
    return rows.map(function (r) {
      var o = {};
      header.forEach(function (h, idx) { o[h] = (r[idx] || '').trim(); });
      o.day = parseInt(o.day, 10);
      return o;
    }).filter(function (w) { return w.day >= 1 && w.day <= TOTAL_DAYS && w.swedish; });
  }

  /* ------------------------------------------------------------------ */
  /* Dates « heure de Stockholm »                                        */
  /* ------------------------------------------------------------------ */

  var stockholmFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });

  /** Date et heure murales à Stockholm pour un instant donné (ms epoch). */
  function stockholmParts(ms) {
    var p = {};
    stockholmFmt.formatToParts(new Date(ms)).forEach(function (part) { p[part.type] = part.value; });
    return {
      y: +p.year, m: +p.month, d: +p.day,
      h: (+p.hour) % 24, // certains anciens navigateurs renvoient « 24 » à minuit
      mi: +p.minute, s: +p.second
    };
  }

  /** Décalage de Stockholm par rapport à UTC à cet instant (3600000 en hiver, 7200000 en été). */
  function stockholmOffset(ms) {
    var t = Math.floor(ms / 1000) * 1000;
    var p = stockholmParts(t);
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - t;
  }

  /** Instant UTC (ms) correspondant à une heure murale de Stockholm.
   *  Date.UTC normalise les débordements (ex. 32 décembre = 1er janvier). */
  function stockholmToUtc(y, m, d, h, mi, s) {
    var wall = Date.UTC(y, m - 1, d, h || 0, mi || 0, s || 0);
    var t = wall - stockholmOffset(wall);
    var off = stockholmOffset(t);
    if (wall - off !== t) t = wall - off; // 2e passe : on a franchi un changement d'heure
    return t;
  }

  /** Numéro du jour (1 = 01/12/2026) pour une date murale de Stockholm.
   *  Calcul sur des dates calendaires pures (UTC), donc insensible au DST. */
  function dayNumber(parts) {
    var a = Date.UTC(parts.y, parts.m - 1, parts.d);
    var b = Date.UTC(START.y, START.m - 1, START.d);
    return Math.round((a - b) / DAY_MS) + 1;
  }

  /** Prochain minuit à Stockholm, en ms UTC. */
  function nextStockholmMidnight(parts) {
    return stockholmToUtc(parts.y, parts.m, parts.d + 1, 0, 0, 0);
  }

  function launchInstant() {
    return stockholmToUtc(START.y, START.m, START.d, 0, 0, 0);
  }

  /** Analyse ?date=AAAA-MM-JJ (ou AAAA-MM-JJTHH:MM[:SS]).
   *  Retourne l'instant simulé (ms UTC) ou null si invalide.
   *  Sans heure : on garde l'heure actuelle de Stockholm, l'horloge continue de tourner. */
  function parseTestDate(str, realNowMs) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(str || '').trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
    var h, mi, s;
    if (m[4] !== undefined) {
      h = +m[4]; mi = +m[5]; s = m[6] !== undefined ? +m[6] : 0;
      if (h > 23 || mi > 59 || s > 59) return null;
    } else {
      var now = stockholmParts(realNowMs);
      h = now.h; mi = now.mi; s = now.s;
    }
    return stockholmToUtc(y, mo, d, h, mi, s);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /** 3725000 -> "01:02:05" ; au-delà de 48 h : "12 j 01:02:05". */
  function formatCountdown(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var days = Math.floor(total / 86400);
    var rest = total - days * 86400;
    var h = Math.floor(rest / 3600);
    var mi = Math.floor((rest % 3600) / 60);
    var s = rest % 60;
    if (days >= 2) return days + ' j ' + pad2(h) + ':' + pad2(mi) + ':' + pad2(s);
    return pad2(h + days * 24) + ':' + pad2(mi) + ':' + pad2(s);
  }

  /** Tout ce qu'il faut afficher à un instant donné (fonction pure, testable). */
  function computeView(nowMs, words) {
    var parts = stockholmParts(nowMs);
    var day = dayNumber(parts);
    var byDay = {};
    (words || []).forEach(function (w) { byDay[w.day] = w; });

    var view = { parts: parts, day: day, word: null, history: [], targetMs: null, remainingMs: null };

    if (day < 1) {
      view.phase = 'before';
      view.targetMs = launchInstant();
    } else if (day <= TOTAL_DAYS) {
      view.phase = 'active';
      view.word = byDay[day] || null;
      view.targetMs = nextStockholmMidnight(parts); // le jour 365 : compte à rebours jusqu'à la fin
      // Mots déjà passés uniquement — jamais les mots futurs.
      for (var k = day - 1; k >= 1; k--) if (byDay[k]) view.history.push(byDay[k]);
    } else {
      view.phase = 'after';
      for (var j = 1; j <= TOTAL_DAYS; j++) if (byDay[j]) view.history.push(byDay[j]);
    }
    if (view.targetMs !== null) view.remainingMs = view.targetMs - nowMs;
    return view;
  }

  /** Texte à faire lire par la synthèse vocale : sans les annotations entre parenthèses. */
  function speakableText(s) {
    return String(s).replace(/\s*\([^)]*\)/g, '').trim();
  }

  var Core = {
    TZ: TZ, START: START, TOTAL_DAYS: TOTAL_DAYS,
    parseCSV: parseCSV, csvToWords: csvToWords,
    stockholmParts: stockholmParts, stockholmOffset: stockholmOffset, stockholmToUtc: stockholmToUtc,
    dayNumber: dayNumber, nextStockholmMidnight: nextStockholmMidnight, launchInstant: launchInstant,
    parseTestDate: parseTestDate, formatCountdown: formatCountdown, computeView: computeView,
    speakableText: speakableText
  };
  global.EnkelCore = Core;

  if (typeof document === 'undefined') return; // environnement de test sans DOM

  /* ------------------------------------------------------------------ */
  /* Interface                                                           */
  /* ------------------------------------------------------------------ */

  function $(id) { return document.getElementById(id); }

  var els = {
    status: $('status'), statusText: $('status-text'),
    before: $('before'), launchDate: $('launch-date'),
    card: $('word-card'), type: $('word-type'), dayIndicator: $('day-indicator'),
    progress: $('progress-bar'), todayDate: $('today-date'),
    word: $('word'), translation: $('translation'), pron: $('pronunciation'),
    exSv: $('example-sv'), exFr: $('example-fr'),
    speakWord: $('speak-word'), speakExample: $('speak-example'),
    after: $('after'),
    countdown: $('countdown'), countdownLabel: $('countdown-label'), countdownTime: $('countdown-time'),
    history: $('history'), historyDetails: $('history-details'), historyTitle: $('history-title'),
    historyCount: $('history-count'), historyList: $('history-list'),
    banner: $('test-banner'), bannerText: $('test-banner-text'), bannerReset: $('test-banner-reset')
  };

  var offsetMs = 0; // décalage d'horloge en mode test (?date=)
  function now() { return Date.now() + offsetMs; }

  var frDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function formatFrDate(p) { return frDate.format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12))); }

  /* ---------- Mode test ---------- */
  (function setupTestMode() {
    var params = new URLSearchParams(global.location.search);
    if (!params.has('date')) return;
    var raw = params.get('date');
    var simulated = parseTestDate(raw, Date.now());
    els.banner.hidden = false;
    els.bannerReset.href = global.location.pathname; // même dossier, sans paramètre
    if (simulated === null) {
      els.bannerText.textContent = 'Paramètre ?date= invalide (« ' + raw + ' ») — format attendu : AAAA-MM-JJ. Date réelle utilisée.';
      return;
    }
    offsetMs = simulated - Date.now();
    els.bannerText.textContent = 'Mode test — date simulée (heure de Stockholm) : ';
    var clock = document.createElement('strong');
    clock.id = 'test-clock';
    els.bannerText.appendChild(clock);
  })();

  function updateTestClock(p) {
    var clock = document.getElementById('test-clock');
    if (clock) clock.textContent = p.y + '-' + pad2(p.m) + '-' + pad2(p.d) + ' ' + pad2(p.h) + ':' + pad2(p.mi) + ':' + pad2(p.s);
  }

  /* ---------- Synthèse vocale ---------- */
  var svVoice = null;
  var synth = global.speechSynthesis;

  function pickSwedishVoice() {
    if (!synth || typeof synth.getVoices !== 'function') return;
    var voices = synth.getVoices() || [];
    var sv = voices.filter(function (v) { return /^sv([-_]|$)/i.test(v.lang || ''); });
    svVoice = sv.filter(function (v) { return /^sv[-_]SE$/i.test(v.lang) && v.localService; })[0] ||
              sv.filter(function (v) { return /^sv[-_]SE$/i.test(v.lang); })[0] ||
              sv[0] || null;
    // Pas de voix suédoise : les boutons restent masqués, la transcription écrite suffit.
    document.documentElement.classList.toggle('has-voice', !!svVoice);
  }

  function speak(text, rate) {
    if (!svVoice || !text) return;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(speakableText(text));
    u.voice = svVoice;
    u.lang = 'sv-SE';
    u.rate = rate || 0.9;
    synth.speak(u);
  }

  if (synth) {
    pickSwedishVoice();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', pickSwedishVoice);
    else synth.onvoiceschanged = pickSwedishVoice;
    // Certains navigateurs chargent les voix tardivement sans émettre l'événement.
    setTimeout(pickSwedishVoice, 500);
    setTimeout(pickSwedishVoice, 2000);
  }

  function makeSpeakButton(text, label, rate) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'speak speak-small';
    b.textContent = '🔊';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', function (e) { e.preventDefault(); speak(text, rate); });
    return b;
  }

  els.speakWord.addEventListener('click', function () { speak(els.word.dataset.speak, 0.8); });
  els.speakExample.addEventListener('click', function () { speak(els.exSv.textContent, 0.9); });

  /* ---------- Rendu ---------- */
  var words = [];
  var rendered = { phase: null, day: null };

  function showOnly(section) {
    [els.status, els.before, els.card, els.after].forEach(function (s) { s.hidden = s !== section; });
  }

  function renderWord(view) {
    var w = view.word;
    els.type.textContent = w.type;
    els.dayIndicator.textContent = 'Jour ' + view.day + ' / ' + TOTAL_DAYS;
    els.progress.style.width = (view.day / TOTAL_DAYS * 100).toFixed(2) + '%';
    els.todayDate.textContent = formatFrDate(view.parts);
    els.word.textContent = w.swedish;
    els.word.dataset.speak = w.swedish;
    els.translation.textContent = w.french;
    els.pron.textContent = w.pronunciation;
    els.exSv.textContent = w.example_sv;
    els.exFr.textContent = w.example_fr;
    // petite animation à chaque nouveau mot
    els.card.classList.remove('fresh');
    void els.card.offsetWidth;
    els.card.classList.add('fresh');
  }

  function renderHistory(view) {
    var list = view.history;
    els.history.hidden = list.length === 0;
    if (!list.length) return;
    if (view.phase === 'after') {
      els.historyTitle.textContent = 'Récapitulatif des ' + TOTAL_DAYS + ' mots';
      els.historyDetails.open = true;
    } else {
      els.historyTitle.textContent = 'Mots précédents';
    }
    els.historyCount.textContent = '(' + list.length + ')';

    var frag = document.createDocumentFragment();
    list.forEach(function (w) {
      var li = document.createElement('li');
      var det = document.createElement('details');
      var sum = document.createElement('summary');

      var num = document.createElement('span');
      num.className = 'h-day';
      num.textContent = w.day;
      var sv = document.createElement('span');
      sv.className = 'h-sv';
      sv.lang = 'sv';
      sv.textContent = w.swedish;
      var fr = document.createElement('span');
      fr.className = 'h-fr';
      fr.textContent = w.french;
      sum.appendChild(num); sum.appendChild(sv); sum.appendChild(fr);

      var body = document.createElement('div');
      body.className = 'h-body';
      var pr = document.createElement('p');
      pr.className = 'h-pron';
      pr.appendChild(document.createTextNode(w.pronunciation + ' · ' + w.type + ' '));
      pr.appendChild(makeSpeakButton(w.swedish, 'Écouter « ' + w.swedish + ' »', 0.8));
      var ex = document.createElement('p');
      ex.className = 'h-ex';
      ex.lang = 'sv';
      ex.textContent = w.example_sv + ' ';
      ex.appendChild(makeSpeakButton(w.example_sv, 'Écouter la phrase', 0.9));
      var exfr = document.createElement('p');
      exfr.className = 'h-exfr';
      exfr.textContent = w.example_fr;
      body.appendChild(pr); body.appendChild(ex); body.appendChild(exfr);

      det.appendChild(sum); det.appendChild(body);
      li.appendChild(det);
      frag.appendChild(li);
    });
    els.historyList.textContent = '';
    els.historyList.appendChild(frag);
  }

  function render(view) {
    if (view.phase === 'before') {
      showOnly(els.before);
      els.launchDate.textContent = formatFrDate(START);
      els.countdownLabel.textContent = 'Premier mot dans';
    } else if (view.phase === 'active') {
      if (!view.word) {
        showOnly(els.status);
        els.statusText.textContent = 'Aucun mot trouvé pour le jour ' + view.day + ' dans data/words.csv.';
      } else {
        showOnly(els.card);
        renderWord(view);
      }
      els.countdownLabel.textContent = view.day < TOTAL_DAYS ? 'Prochain mot dans' : 'Dernier mot — fin dans';
    } else {
      showOnly(els.after);
    }
    renderHistory(view);
  }

  function tick() {
    var t = now();
    var view = computeView(t, words);
    if (view.phase !== rendered.phase || view.day !== rendered.day) {
      render(view);
      rendered.phase = view.phase;
      rendered.day = view.day;
    }
    if (view.remainingMs !== null) {
      els.countdown.hidden = false;
      els.countdownTime.textContent = formatCountdown(view.remainingMs);
    } else {
      els.countdown.hidden = true;
    }
    updateTestClock(view.parts);
    // Recalé sur la seconde suivante ; chaque tick repart de l'heure absolue,
    // donc pas de dérive même si l'onglet a été mis en veille.
    setTimeout(tick, 1000 - (t % 1000) + 15);
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && words.length) {
      var view = computeView(now(), words);
      if (view.day !== rendered.day || view.phase !== rendered.phase) { render(view); rendered.phase = view.phase; rendered.day = view.day; }
    }
  });

  /* ---------- Démarrage ---------- */
  fetch(CSV_URL, { cache: 'no-cache' })
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then(function (text) {
      words = csvToWords(text);
      if (!words.length) throw new Error('fichier vide');
      tick();
    })
    .catch(function (err) {
      showOnly(els.status);
      els.statusText.textContent = 'Impossible de charger ' + CSV_URL + ' (' + err.message + '). ' +
        'Si vous avez ouvert le fichier directement, lancez plutôt un petit serveur : python3 -m http.server';
    });
})(typeof window !== 'undefined' ? window : globalThis);
