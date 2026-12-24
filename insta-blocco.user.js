// ==UserScript==
// @name         Insta blocco
// @description  Blocca feed e reel finché ci sono task iniziati e non spuntati
// @version      2.8
// @updateURL    https://raw.githubusercontent.com/Fedro104/insta-blocco/main/insta-blocco.user.js
// @downloadURL  https://raw.githubusercontent.com/Fedro104/insta-blocco/main/insta-blocco.user.js
// @match        https://www.instagram.com/*
// @run-at       document-start
// @noframes
// @grant        GM.xmlHttpRequest
// @grant        GM.getValue
// @grant        GM.setValue
// ==/UserScript==

(function () {
  'use strict';

  // ---- IMPOSTAZIONI ----
  const SCROLL_MAX = 10;    // scroll prima del problema
  // ----------------------

  const CONTATORE = 'ib_scroll';
  let urlStato = '';        // salvato dal pannello in Instagram
  let verificato = false;   // true dopo la prima risposta valida di Google
  let pronto = false;
  let libero = false;
  let mancano = ['Controllo i task...'];
  let ultimaRisposta = 0;
  let reelPermesso = null;
  let ultimoPost = null;
  let maxSchermate = 0;
  let percorsoPrec = '';
  let soluzione = null;

  // ---- Stato da Google ----
  function chiediStato() {
    if (!urlStato || document.hidden) return;
    const errore = () => {
      if (!verificato || Date.now() - ultimaRisposta > 5 * 60000) {
        libero = false;
        mancano = [verificato ? 'Google non risponde' : 'Google non risponde: controlla indirizzo e permesso'];
      }
    };
    GM.xmlHttpRequest({
      method: 'GET',
      url: urlStato,
      timeout: 20000,
      onload: (r) => {
        try {
          const d = JSON.parse(r.responseText);
          if (typeof d.libero !== 'boolean') return errore();
          libero = d.libero;
          mancano = d.mancano || [];
          ultimaRisposta = Date.now();
          if (!verificato) { verificato = true; GM.setValue('verificato', true); }
          aggiorna();
        } catch (e) { errore(); }
      },
      onerror: errore,
      ontimeout: errore
    });
  }

  function usaProva(modo) {
    libero = modo === 'libero';
    mancano = ['Prova'];
    GM.setValue('prova', modo);
  }

  async function avvia() {
    urlStato = await GM.getValue('url', '');
    verificato = await GM.getValue('verificato', false);
    if (!urlStato) usaProva(await GM.getValue('prova', 'occupato'));
    pronto = true;
    chiediStato();
  }

  // ---- Pannello: sparisce per sempre quando Google risponde la prima volta ----
  function pannello(mostra) {
    let p = document.getElementById('ib-pannello');
    if (!mostra) { if (p) p.remove(); return; }
    if (p) return;
    const b = 'font-size:15px;padding:10px 12px;border:0;border-radius:10px;color:#fff;background:';
    p = crea('form', '', 'position:fixed;left:12px;right:12px;bottom:70px;z-index:2147483646;background:#222;padding:12px;border-radius:14px;display:flex;flex-wrap:wrap;gap:8px;font:15px -apple-system,sans-serif');
    p.id = 'ib-pannello';
    const campo = crea('input', '', 'flex:1 1 100%;font-size:16px;padding:10px;border-radius:10px;border:1px solid #666;background:#111;color:#fff;box-sizing:border-box');
    campo.placeholder = 'Incolla qui URL_STATO';
    campo.autocapitalize = 'off';
    campo.autocomplete = 'off';
    const salva = crea('button', 'Salva', b + '#0a84ff');
    p.append(campo, salva);
    if (!urlStato) {
      ['occupato', 'libero'].forEach((modo) => {
        const prova = crea('button', 'Prova ' + modo, b + '#444');
        prova.type = 'button';
        prova.addEventListener('click', () => { usaProva(modo); aggiorna(); });
        p.append(prova);
      });
    }
    p.addEventListener('submit', (e) => {
      e.preventDefault();
      const u = campo.value.trim();
      if (!/^https:\/\/script\.google\.com\/\S+\/exec\?k=[\w-]+$/.test(u)) {
        campo.value = '';
        campo.placeholder = 'Indirizzo non valido, riprova';
        return;
      }
      urlStato = u;
      GM.setValue('url', u);
      libero = false;
      mancano = ['Controllo i task...'];
      p.remove();
      chiediStato();
      aggiorna();
    });
    document.body.append(p);
  }

  // ---- Pagine ----
  const idReel = () => (location.pathname.match(/\/reels?\/([\w-]+)/) || [])[1] || null;
  const editor = (p) => /^\/(create|stories\/create)(\/|$)/.test(p); // qui lo script non tocca niente
  const inChat = () => location.pathname.startsWith('/direct/t/');
  const inHome = () => location.pathname === '/';
  const inEsplora = () => location.pathname.startsWith('/explore');
  const inReel = () => /^\/reels?(\/|$)/.test(location.pathname) || !!idReel() || !!reelAperto();
  const inFeed = () => inHome() || inEsplora() || inReel();

  // ---- Contatore ----
  const leggi = () => Number(localStorage.getItem(CONTATORE)) || 0;
  const scrivi = (n) => localStorage.setItem(CONTATORE, n);

  function contaFeed() {
    if (inHome()) {
      const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      const post = el && el.closest('article');
      if (post && post !== ultimoPost) {
        if (ultimoPost) scrivi(leggi() + 1);
        ultimoPost = post;
      }
    } else if (inEsplora()) {
      const s = Math.floor(scrollY / innerHeight);
      if (s > maxSchermate) {
        scrivi(leggi() + s - maxSchermate);
        maxSchermate = s;
      }
    }
  }

  // ---- Problemi ----
  const caso = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  function nuovoProblema() {
    const tipi = [
      () => { const a = caso(12, 19), b = caso(4, 9), c = caso(11, 45); return [`${a} × ${b} − ${c}`, a * b - c]; },
      () => { const x = caso(3, 15), a = caso(3, 9), b = caso(5, 30); return [`${a}x + ${b} = ${a * x + b}   x = ?`, x]; },
      () => { const p = caso(1, 9) * 5, n = caso(3, 20) * 20; return [`${p}% di ${n}`, p * n / 100]; },
      () => { const b = caso(3, 9), q = caso(12, 25), c = caso(10, 40); return [`${b * q} ÷ ${b} + ${c}`, q + c]; }
    ];
    return tipi[caso(0, tipi.length - 1)]();
  }

  function crea(tag, testo, stile) {
    const e = document.createElement(tag);
    if (testo) e.textContent = testo;
    e.style.cssText = stile || '';
    return e;
  }

  function mostraProblema() {
    if (document.getElementById('ib-quiz')) return;
    const [testo, risultato] = nuovoProblema();
    soluzione = risultato;
    document.querySelectorAll('video').forEach((v) => v.pause());

    const box = crea('form');
    box.id = 'ib-quiz';
    const carta = crea('div');
    carta.className = 'ib-carta';
    const titolo = crea('div', 'Pausa');
    titolo.className = 'ib-titolo';
    const sotto = crea('div', `${SCROLL_MAX} scroll fatti. Risolvi per continuare.`);
    sotto.className = 'ib-sotto';
    const domanda = crea('div', testo);
    domanda.className = 'ib-domanda';
    const campo = crea('input');
    campo.inputMode = 'numeric';
    campo.autocomplete = 'off';
    campo.placeholder = 'Risposta';
    const esito = crea('div');
    esito.className = 'ib-esito';
    const ok = crea('button', 'Continua');
    ok.className = 'ib-primario';
    const chat = crea('a', 'Vai ai messaggi');
    chat.href = '/direct/inbox/';
    carta.append(titolo, sotto, domanda, campo, esito, ok, chat);
    box.append(carta);
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      if (campo.value.trim() !== '' && Number(campo.value) === soluzione) {
        scrivi(0);
        box.remove();
        return;
      }
      const [t, r] = nuovoProblema();
      soluzione = r;
      domanda.textContent = t;
      campo.value = '';
      esito.textContent = 'Sbagliato, prova questo.';
    });
    document.body.append(box);
  }

  // ---- Avviso con i task mancanti ----
  function avviso(mostra) {
    let a = document.getElementById('ib-avviso');
    if (!mostra) { if (a) a.remove(); return; }
    const chiave = JSON.stringify(mancano);
    if (a && a.dataset.chiave === chiave) return;
    if (a) a.remove();
    a = crea('div');
    a.id = 'ib-avviso';
    a.className = 'ib-carta';
    a.dataset.chiave = chiave;
    const titolo = crea('div', 'Prima finisci');
    titolo.className = 'ib-titolo';
    a.append(titolo);
    [...mancano].sort().forEach((t) => {
      const m = t.match(/^(\d{2}:\d{2}) (.*)$/);
      const riga = crea('div');
      riga.className = 'ib-riga';
      riga.append(crea('i'), crea('span', m ? m[2] : t));
      if (m) riga.append(crea('time', m[1]));
      a.append(riga);
    });
    document.body.append(a);
  }

  // ---- Stile: visibility e non display, altrimenti Instagram carica post all'infinito ----
  const stile = document.createElement('style');
  stile.textContent = `
    .ib-via { display: none !important; }
    a, button, [role="button"], img { -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
    a, button, [role="button"] { -webkit-user-select: none; user-select: none; }
    * { scrollbar-width: none !important; }
    *::-webkit-scrollbar { display: none !important; }
    html.ib-chat [role="row"], html.ib-chat [role="row"] * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    html.ib-occupato .ib-reels { display: none !important; }
    html:not(.ib-editor) :is(input, textarea, select, [contenteditable="true"], [role="textbox"]) { font-size: 16px !important; }
    .ib-carta { --carta: rgba(255,255,255,.92); --testo: #111; --tenue: #737373; --linea: rgba(0,0,0,.1);
      background: var(--carta); color: var(--testo); border: 1px solid var(--linea); border-radius: 22px; padding: 20px;
      box-sizing: border-box; font: 16px/1.35 -apple-system, system-ui, sans-serif; box-shadow: 0 10px 40px rgba(0,0,0,.25);
      -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px); }
    html.ib-scuro .ib-carta { --carta: rgba(32,35,40,.92); --testo: #f5f5f5; --tenue: #a0a4aa; --linea: rgba(255,255,255,.1); }
    .ib-titolo { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
    .ib-sotto { color: var(--tenue); }
    #ib-avviso { position: fixed; left: 16px; right: 16px; top: 42%; max-height: 40vh; overflow-y: auto; z-index: 2147483645; }
    .ib-riga { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--linea); }
    .ib-riga i { flex: none; width: 18px; height: 18px; border: 2px solid var(--tenue); border-radius: 50%; box-sizing: border-box; }
    .ib-riga span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .ib-riga time { color: var(--tenue); font-variant-numeric: tabular-nums; }
    #ib-quiz { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.45); display: flex; justify-content: center;
      align-items: flex-start; padding: 14vh 20px 20px; box-sizing: border-box; -webkit-backdrop-filter: blur(28px); backdrop-filter: blur(28px); }
    #ib-quiz .ib-carta { width: 100%; max-width: 360px; display: flex; flex-direction: column; text-align: center; }
    .ib-domanda { font-size: 32px; font-weight: 700; margin: 22px 0 16px; font-variant-numeric: tabular-nums; }
    #ib-quiz input { font-size: 22px !important; text-align: center; padding: 12px; border-radius: 14px; border: 1px solid var(--linea);
      background: rgba(128,128,128,.14); color: inherit; outline: none; width: 100%; box-sizing: border-box; }
    .ib-esito { min-height: 22px; margin: 8px 0; color: #ed4956; font-size: 14px; }
    .ib-primario { font: 600 16px -apple-system, system-ui, sans-serif; padding: 14px; border: 0; border-radius: 14px; background: #0095f6; color: #fff; }
    #ib-quiz a { color: #0095f6; padding: 14px 0 0; text-decoration: none; }
    .ib-nav { background: rgba(255,255,255,.75) !important; -webkit-backdrop-filter: blur(22px) saturate(1.6) !important; backdrop-filter: blur(22px) saturate(1.6) !important; }
    html.ib-scuro .ib-nav { background: rgba(12,16,20,.72) !important; }
    .ib-nav div { background-color: transparent !important; }
    .ib-nav a, .ib-nav [role="button"] { transition: transform .18s cubic-bezier(.2,.9,.3,1.3); }
    .ib-nav a:active, .ib-nav [role="button"]:active { transform: scale(.84); }
    html.ib-occupato a[href="/reels/"] { display: none !important; }
    html.ib-occupato.ib-home article,
    html.ib-occupato.ib-esplora main a[href*="/p/"],
    html.ib-occupato.ib-esplora main a[href*="/reel/"] { visibility: hidden !important; pointer-events: none !important; }
    html.ib-occupato.ib-home article * { visibility: hidden !important; }
    html.ib-occupato.ib-home, html.ib-occupato.ib-home body { overflow: hidden !important; }
  `;

  // ---- Ciclo principale ----
  function aggiorna() {
    const html = document.documentElement;
    if (!html || !document.body) return;
    if (!stile.isConnected) (document.head || html).append(stile);

    if (location.pathname !== percorsoPrec) {
      percorsoPrec = location.pathname;
      ultimoPost = null;
      maxSchermate = 0;
    }

    html.classList.toggle('ib-occupato', !libero);
    html.classList.toggle('ib-home', inHome());
    html.classList.toggle('ib-chat', inChat());
    html.classList.toggle('ib-editor', editor(location.pathname));
    html.classList.toggle('ib-esplora', inEsplora());
    const luce = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    const trasparente = luce.length < 3 || luce[3] === 0;
    html.classList.toggle('ib-scuro', trasparente ? matchMedia('(prefers-color-scheme: dark)').matches : luce[0] + luce[1] + luce[2] < 380);
    avviso(!libero && inHome());
    pannello(pronto && !verificato && inHome());

    const quiz = document.getElementById('ib-quiz');
    if (!libero) {
      if (quiz) quiz.remove();
      if (inHome()) document.querySelectorAll('article video').forEach((v) => v.pause());
      if (/^\/reels\/?$/.test(location.pathname)) { location.replace('/'); return; }
      // Si vede solo il reel aperto: se cambia, torna a quello
      const id = idReel();
      if (!id) reelPermesso = null;
      else if (!reelPermesso) reelPermesso = id;
      else if (id !== reelPermesso) location.replace(`/reel/${reelPermesso}/`);
      return;
    }

    reelPermesso = null;
    if (!inFeed()) { if (quiz) quiz.remove(); return; }
    if (!quiz) contaFeed();
    if (leggi() >= SCROLL_MAX) mostraProblema();
  }

  // ---- Tocchi ----
  let x0 = 0, y0 = 0;
  addEventListener('touchstart', (e) => {
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
  }, { capture: true, passive: true });

  addEventListener('touchmove', (e) => {
    const dx = Math.abs(e.touches[0].clientX - x0);
    const dy = Math.abs(e.touches[0].clientY - y0);
    if (dy <= dx) return;
    if (e.target.closest && e.target.closest('#ib-avviso')) return;
    const inCommenti = e.target.closest && e.target.closest('[role="dialog"] ul, textarea');
    const bloccaReel = !libero && idReel() && !inCommenti;
    if (bloccaReel || (!libero && inHome()) || document.getElementById('ib-quiz')) {
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, { capture: true, passive: false });

  addEventListener('touchend', (e) => {
    const su = y0 - e.changedTouches[0].clientY;
    if (libero && inReel() && su > 60 && !document.getElementById('ib-quiz')) {
      scrivi(leggi() + 1);
      aggiorna();
    }
  }, { capture: true, passive: true });

  // ---- Reel aperto (anche sopra la chat): blocca il passaggio al successivo ----
  let fermo = null, altezza = 0, videoPrec = null;

  function reelAperto() {
    if (location.pathname.startsWith('/stories')) return null;
    const x = innerWidth / 2, y = innerHeight / 2;
    return [...document.querySelectorAll('video')].find((v) => {
      if (inHome() && v.closest('article')) return false; // i video del feed non sono reel aperti
      const r = v.getBoundingClientRect();
      return r.width > innerWidth * 0.62 && r.height > innerHeight * 0.4 &&
        r.left < x && r.right > x && r.top < y && r.bottom > y &&
        getComputedStyle(v).visibility !== 'hidden';
    }) || null;
  }

  // Con la barra "Rispondi a..." Instagram taglia o copre una fascia a destra del reel, pulsanti compresi
  let reelLarghi = [], misuraReel = '', videoReel = null, proveReel = 0;
  const metti = (el, k, val) => el.style.setProperty(k, val, 'important');

  function ripristinaReel() {
    reelLarghi.reverse().forEach(([el, st]) => { if (st === null) el.removeAttribute('style'); else el.setAttribute('style', st); });
    reelLarghi = [];
  }

  const stretto = (el) => {
    const b = el.getBoundingClientRect();
    return b.width > innerWidth * 0.78 && b.width < innerWidth * 0.985 && b.height > innerHeight * 0.6;
  };

  // rettangoli scuri e vuoti appoggiati sul bordo destro del reel
  function fasce(v) {
    const rv = v.getBoundingClientRect();
    return [...document.body.querySelectorAll('div, span, section')].filter((e) => {
      if (e.contains(v) || e.closest('.ib-copia, .ib-carta')) return false;
      const b = e.getBoundingClientRect();
      if (b.width < 6 || b.width > innerWidth * 0.3 || b.right < innerWidth - 3 || b.height < rv.height * 0.6) return false;
      const c = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      const scuro = c.length >= 3 && c[0] + c[1] + c[2] < 90 && (c[3] === undefined || c[3] > 0.8);
      return scuro && !e.textContent.trim() && !e.querySelector('svg, img, button, video, [role="button"]');
    });
  }

  function allargaReel() {
    const v = innerWidth < innerHeight ? reelAperto() : null;
    const ora = innerWidth + 'x' + innerHeight;
    if (ora !== misuraReel || (videoReel && !videoReel.isConnected)) {
      ripristinaReel();
      misuraReel = ora;
      videoReel = null;
    }
    if (!v) return;
    if (v !== videoReel) { videoReel = v; proveReel = 0; }
    if (proveReel > 6) return;
    const catena = [];
    for (let p = v; p && p !== document.body; p = p.parentElement) if (stretto(p)) catena.push([p, p.offsetHeight]);
    const coperture = fasce(v);
    if (!catena.length && !coperture.length) return;
    proveReel += 1;
    const salva = (el) => reelLarghi.push([el, el.getAttribute('style')]);
    coperture.forEach((e) => { salva(e); metti(e, 'visibility', 'hidden'); });
    catena.forEach(([p, h]) => {
      salva(p);
      metti(p, 'width', innerWidth + 'px');
      metti(p, 'min-width', '0');
      metti(p, 'max-width', 'none');
      metti(p, 'height', h + 'px');
      metti(p, 'aspect-ratio', 'auto');
      metti(p, 'flex-shrink', '0');
      metti(p, 'clip-path', 'none');
    });
    if (catena.length) {
      if (!catena.some(([p]) => p === v)) salva(v);
      metti(v, 'object-fit', 'cover');
      const cima = catena[catena.length - 1][0];
      const storto = cima.getBoundingClientRect().left;
      if (Math.abs(storto) > 1) metti(cima, 'translate', `${-storto}px 0px`);
      const b = v.getBoundingClientRect();
      if (b.width > innerWidth + 2 || Math.abs(b.left) > 2) { // il video era gia largo: rimettilo in pari
        metti(v, 'width', innerWidth + 'px');
        const s2 = v.getBoundingClientRect().left;
        if (Math.abs(s2) > 1) metti(v, 'translate', `${-s2}px 0px`);
      }
    }
  }

  // Se la fascia resta, toccandola dice da cosa e fatta
  addEventListener('click', (e) => {
    if (!e.isTrusted || e.clientX < innerWidth * 0.9) return;
    const v = reelAperto();
    if (!v || e.clientY > innerHeight * 0.85 || e.target === v || e.target.closest('button, a, [role="button"]')) return;
    const da = (el) => {
      const b = el.getBoundingClientRect(), c = getComputedStyle(el);
      return `${el.tagName[0]}${Math.round(b.left)}+${Math.round(b.width)}x${Math.round(b.height)}${c.overflowX[0]}${c.clipPath === 'none' ? '' : 'c'}`;
    };
    const su = [];
    for (let p = v; p && p !== document.body && su.length < 12; p = p.parentElement) su.push(da(p));
    let taglia = false;
    for (let p = v.parentElement; p && p !== document.body; p = p.parentElement) if (p.getBoundingClientRect().right < innerWidth - 4) taglia = true;
    if (!taglia && v.getBoundingClientRect().right > innerWidth - 4 && e.target.contains(v)) return;
    messaggio(`tocco ${da(e.target)} ${getComputedStyle(e.target).backgroundColor} | ${su.join(' ')}`);
  }, true);

  function contenitore(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
    }
    return document.scrollingElement;
  }

  setInterval(() => {
    if (document.body && !location.pathname.startsWith('/stories')) allargaReel();
    const v = libero ? null : reelAperto();
    if (!v && fermo) {
      fermo.style.removeProperty('overflow-y');
      fermo.style.removeProperty('touch-action');
      fermo = null;
    }
    if (v && v === videoPrec && !fermo) {
      fermo = contenitore(v);
      altezza = fermo.scrollTop;
    }
    if (fermo) {
      fermo.style.setProperty('overflow-y', 'hidden', 'important');
      fermo.style.setProperty('touch-action', 'none', 'important');
    }
    videoPrec = v;
  }, 150);

  addEventListener('scroll', () => {
    if (fermo && Math.abs(fermo.scrollTop - altezza) > 1) fermo.scrollTop = altezza;
  }, true);

  addEventListener('touchmove', (e) => {
    const v = libero ? null : reelAperto();
    if (!v) return;
    const c = contenitore(e.target);
    if (c !== document.scrollingElement && c !== fermo && !c.contains(v)) return; // commenti
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true, passive: false });

  document.addEventListener('visibilitychange', chiediStato);
  // ---- Aspetto da app: via i banner "Apri" e "Usa l'app" ----
  function togliMeta() {
    document.querySelectorAll('meta[name="apple-itunes-app"]').forEach((m) => m.remove());
  }

  function togliUsaApp() {
    document.querySelectorAll('a, button, [role="button"], span').forEach((el) => {
      const t = el.textContent;
      if (t.length > 20 || !/^\s*(usa l.app|apri l.app|apri app|use the app|open app|open the app)\s*$/i.test(t)) return;
      let barra = null;
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const b = p.getBoundingClientRect();
        if (b.height > 130 || p.querySelector('a[href="/direct/inbox/"], main, article')) break;
        if (b.width > innerWidth * 0.9 && b.height > 0) barra = p;
      }
      if (barra) barra.classList.add('ib-via');
    });
  }

  function togliPopup() {
    document.querySelectorAll('[role="dialog"]').forEach((d) => {
      if (!/usa l.app|apri l.app|apri instagram|use the app|open instagram|open app/i.test(d.textContent)) return;
      const no = [...d.querySelectorAll('button, [role="button"]')].find((b) => /^\s*(non ora|not now)\s*$/i.test(b.textContent));
      if (no) no.click();
    });
  }

  function vestiBarra() {
    // toglie anche lo spazio vuoto lasciato dall'icona dei reel
    document.querySelectorAll('a[href="/reels/"]:not(.ib-visto)').forEach((a) => {
      a.classList.add('ib-visto');
      let p = a;
      while (p.parentElement && p.parentElement !== document.body && !p.parentElement.querySelector('a[href="/direct/inbox/"]')) p = p.parentElement;
      if (p.parentElement && p.parentElement !== document.body) p.classList.add('ib-reels');
    });
    if (location.pathname === '/direct/inbox/') {
      document.querySelectorAll('button[aria-label], [role="button"][aria-label]').forEach((b) => {
        if (/^(avanti|next)$/i.test(b.getAttribute('aria-label'))) b.classList.add('ib-via');
      });
    }
    if (document.querySelector('.ib-nav')) return;
    const chat = [...document.querySelectorAll('a[href="/direct/inbox/"]')].find((a) => a.getBoundingClientRect().top > innerHeight * 0.8);
    let barra = null;
    for (let p = chat; p && p !== document.body; p = p.parentElement) {
      const b = p.getBoundingClientRect();
      if (b.height > 110) break;
      if (b.width > innerWidth * 0.95) barra = p;
    }
    if (barra) barra.classList.add('ib-nav');
  }

  // ---- Transizioni ----
  const mediaDi = (el) => [...el.querySelectorAll('video, img')].find((m) => m.offsetHeight > innerHeight * 0.4 && m.offsetWidth > innerWidth * 0.5) || null;
  const sorgente = (m) => (m ? m.currentSrc || m.src || m.poster || '' : '');
  const caricato = (m) => (m.tagName === 'VIDEO' ? m.readyState >= 2 : m.complete && m.naturalWidth > 0);

  let copia = null; // storia che esce, fotografata al tocco
  let scena = null; // cubo in corso

  // copia ferma della storia visibile, gia a tutta larghezza
  function fotografa() {
    if (!scheda || !scheda.isConnected) return null;
    const c = scheda.cloneNode(true);
    const veri = scheda.querySelectorAll('video'), finti = c.querySelectorAll('video');
    veri.forEach((v, i) => {
      const t = document.createElement('canvas');
      t.width = v.videoWidth || 1;
      t.height = v.videoHeight || 1;
      try { t.getContext('2d').drawImage(v, 0, 0, t.width, t.height); } catch (e) { /* resta nero */ }
      t.className = finti[i].className;
      t.style.cssText = finti[i].style.cssText + ';object-fit:cover;width:100%;height:100%';
      finti[i].replaceWith(t);
    });
    const stili = { position: 'absolute', left: '0', top: '0', margin: '0', width: scheda.offsetWidth + 'px', height: scheda.offsetHeight + 'px',
      transform: `scale(${innerWidth / scheda.offsetWidth})`, 'transform-origin': 'top left' };
    Object.keys(stili).forEach((k) => c.style.setProperty(k, stili[k], 'important'));
    return { nodo: c, src: sorgente(mediaDi(scheda)), quando: Date.now() };
  }

  // Cubo su un palco separato: copre la pagina, cosi non si vedono ne lo scorrimento
  // di Instagram ne lo schermo nero mentre carica la storia nuova.
  function cubo(utente, verso) {
    const prima = copia && Date.now() - copia.quando < 1500 ? copia : fotografa();
    copia = null;
    if (scena) scena.chiudi();
    if (!prima) return;

    const L = innerWidth, A = innerHeight;
    const palco = crea('div', '', `position:fixed;left:0;top:0;width:${L}px;height:${A}px;overflow:hidden;background:#000;z-index:2147483000;pointer-events:none;perspective:${L * 3}px`);
    palco.className = 'ib-copia';
    const giro = crea('div', '', `position:absolute;inset:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transform:translateZ(${-L / 2}px)`);
    const faccia = (gradi) => {
      const f = crea('div', '', `position:absolute;inset:0;overflow:hidden;background:#000;-webkit-backface-visibility:hidden;backface-visibility:hidden;transform:rotateY(${gradi}deg) translateZ(${L / 2}px)`);
      const ombra = crea('div', '', 'position:absolute;inset:0;background:#000;opacity:0;z-index:2147483000');
      f.append(ombra);
      giro.append(f);
      return { f, ombra };
    };
    const esce = faccia(0), entra = faccia(verso * 90);
    esce.f.prepend(prima.nodo);
    const attesa = crea('div', '', 'position:absolute;inset:0;background:linear-gradient(#3a3d44,#17191d)');
    entra.f.prepend(attesa);
    palco.append(giro);
    document.body.append(palco);

    const opz = { duration: 420, easing: 'cubic-bezier(0.35, 0.15, 0.2, 1)', fill: 'forwards' };
    const via = giro.animate([
      { transform: `translateZ(${-L / 2}px) rotateY(0deg)` },
      { transform: `translateZ(${-L / 2}px) rotateY(${-verso * 90}deg)` }
    ], opz);
    esce.ombra.animate([{ opacity: 0 }, { opacity: 0.6 }], opz);
    entra.ombra.animate([{ opacity: 0.6 }, { opacity: 0 }], opz);

    const io = { chiuso: false };
    io.chiudi = () => { io.chiuso = true; palco.remove(); if (scena === io) scena = null; };
    scena = io;
    const inizio = performance.now();
    let girato = false, avatar = false, foto = false;
    via.onfinish = () => { girato = true; };

    const passo = () => {
      if (io.chiuso) return;
      const t = performance.now() - inizio;
      if (utenteStoria(location.pathname) !== utente || t > 2500) { io.chiudi(); return; }
      // finche la foto non c'e: immagine del profilo sfocata
      if (!avatar) {
        const a = [...document.querySelectorAll('img')].find((m) => !m.closest('.ib-copia') && m.offsetWidth < 90 && caricato(m) &&
          ((m.alt || '').includes(utente) || m.closest(`a[href="/${utente}/"]`)));
        if (a) {
          avatar = true;
          const g = crea('img', '', 'position:absolute;left:-15%;top:-15%;width:130%;height:130%;object-fit:cover;filter:blur(36px) brightness(.65)');
          g.src = sorgente(a);
          attesa.append(g);
        }
      }
      const nuova = scheda && scheda.isConnected ? mediaDi(scheda) : null;
      const pronta = nuova && sorgente(nuova) !== prima.src && caricato(nuova) && centrata(scheda);
      if (pronta && !foto) {
        foto = true;
        const n = fotografa();
        if (n) {
          entra.ombra.before(n.nodo);
          n.nodo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: girato ? 160 : 90 });
        }
        io.dal = t;
      }
      if (girato && foto && t - io.dal > 180) {
        const fine = palco.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' });
        fine.onfinish = io.chiudi;
        setTimeout(io.chiudi, 250);
        return;
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  let pagina = location.pathname;
  let indietro = false;
  const utenteStoria = (p) => ((!editor(p) && p.match(/^\/stories\/([^/]+)/)) || [])[1] || null;

  addEventListener('touchend', (e) => {
    const x = e.changedTouches[0].clientX, dx = x - x0;
    indietro = Math.abs(dx) > 40 ? dx > 0 : x < innerWidth / 3;
    copia = utenteStoria(location.pathname) ? fotografa() : null;
    setTimeout(() => { indietro = false; }, 1500);
  }, { capture: true, passive: true });

  function radice() {
    let trovato = null;
    const sotto = document.elementsFromPoint(innerWidth / 2, innerHeight / 2)
      .find((e) => !e.closest('#ib-avviso, #ib-pannello, #ib-quiz, .ib-copia'));
    for (let p = sotto; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const b = p.getBoundingClientRect();
      if (b.width > innerWidth * 0.9 && b.height > innerHeight * 0.6) trovato = p;
    }
    return trovato;
  }

  function transizione(da, a) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.getElementById('ib-quiz')) return;
    if (editor(da) || editor(a)) return;
    const s0 = utenteStoria(da), s1 = utenteStoria(a);
    let inizio, durata = 260;
    if (s0 && s1) {
      if (s0 !== s1) cubo(s1, indietro ? -1 : 1); // stessa persona: cambio immediato, come nell'app
      return;
    } else if (s1) {
      inizio = { transform: 'scale(0.85)', opacity: 0 };
    } else if (/^\/direct\/t\//.test(a) && !/^\/direct\/t\//.test(da)) {
      inizio = { transform: 'translateX(100%)' };
    } else {
      inizio = { opacity: 0.3 };
      durata = 180;
    }
    const el = radice();
    if (!el) return;
    // anima solo cio che serve: azzerare transform sposta gli elementi che Instagram centra cosi
    const fine = {};
    if ('transform' in inizio) fine.transform = 'none';
    if ('opacity' in inizio) fine.opacity = 1;
    el.animate([inizio, fine], { duration: durata, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' });
  }

  // ---- Storie a tutta larghezza: la barra "Invia messaggio" va sopra la foto ----
  let scheda = null, barra = null, ritocchi = [], misura = '', prove = 0, ultimaProva = 0;

  function ritocca(el, stili) {
    ritocchi.push([el, el.getAttribute('style')]);
    Object.keys(stili).forEach((k) => el.style.setProperty(k, stili[k], 'important'));
  }

  function annullaStoria() {
    ritocchi.reverse().forEach(([el, prima]) => { if (prima === null) el.removeAttribute('style'); else el.setAttribute('style', prima); });
    ritocchi = [];
    scheda = null;
    barra = null;
  }

  // la barra sta appena sotto la foto: la trova dalla posizione, non dal testo
  function trovaBarra(sottoY, larghezza) {
    for (const dy of [34, 22, 46]) {
      const y = sottoY + dy;
      if (y >= innerHeight) continue;
      for (const x of [innerWidth * 0.35, innerWidth * 0.5]) {
        let trovata = null;
        for (let p = document.elementFromPoint(x, y); p && p !== document.body; p = p.parentElement) {
          const b = p.getBoundingClientRect();
          if (b.height > 130 || b.top < sottoY - 12) break;
          if (b.width > larghezza * 0.8) trovata = p;
        }
        if (trovata) return trovata;
      }
    }
    return null;
  }

  // Instagram tiene per un attimo sia la storia vecchia sia la nuova: conta quella al centro
  function centrata(el) {
    const b = el.getBoundingClientRect();
    return Math.abs(b.left + b.width / 2 - innerWidth / 2) < innerWidth * 0.12;
  }

  function allargaStoria() {
    if (!utenteStoria(location.pathname) || innerWidth > innerHeight) { if (scheda) annullaStoria(); return; }
    const ora = location.pathname + innerWidth + 'x' + innerHeight;
    if (ora !== misura) { misura = ora; prove = 0; }
    if (scheda) {
      const vivo = scheda.isConnected && scheda.style.transform && centrata(scheda) && (!barra || (barra.isConnected && barra.style.transform));
      const riprova = !barra && prove < 6 && Date.now() - ultimaProva > 500;
      if (vivo && !riprova) return;
      annullaStoria();
    }
    prove += 1;
    ultimaProva = Date.now();
    const media = [...document.querySelectorAll('video, img')].find((m) => {
      if (m.closest('.ib-copia')) return false;
      const b = m.getBoundingClientRect();
      return m.offsetHeight > innerHeight * 0.5 && m.offsetWidth > innerWidth * 0.6 && b.left < innerWidth / 2 && b.right > innerWidth / 2;
    });
    if (!media) return;
    let c = null;
    for (let p = media; p && p !== document.body && p.offsetWidth <= innerWidth * 0.97; p = p.parentElement) c = p;
    if (!c || c.offsetHeight < innerHeight * 0.5) return;
    const scala = innerWidth / c.offsetWidth;
    if (scala < 1.02 || scala > 1.4) return;
    const b = trovaBarra(media.getBoundingClientRect().bottom, c.offsetWidth);
    scheda = c;
    ritocca(c, { transform: `scale(${scala})`, 'transform-origin': 'top center' });
    if (!b) return;
    barra = b;
    const dentro = c.contains(b);
    const su = Math.max(0, b.getBoundingClientRect().bottom - innerHeight + 10) / (dentro ? scala : 1);
    const stili = { transform: `translateY(${-su}px)`, 'z-index': '999',
      'border-image': 'linear-gradient(transparent, rgba(0,0,0,.55) 70%) fill 0 / 0 / 34px 60px 20px 60px' };
    if (getComputedStyle(b).position === 'static') stili.position = 'relative';
    ritocca(b, stili);
    // sfondo nero della barra: trasparente, cosi si vede la foto dietro
    [b, ...b.querySelectorAll('div, form')].forEach((e) => {
      if (/^rgb\(0, 0, 0\)$/.test(getComputedStyle(e).backgroundColor)) ritocca(e, { 'background-color': 'transparent' });
    });
  }

  // ---- Chat: tieni premuto un messaggio per reagire, come nell'app ----
  let pressione = null, saltaClic = 0;

  function passaSopra(el, x, y) {
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y };
    const p = Object.assign({ pointerType: 'mouse', pointerId: 1, isPrimary: true }, o);
    el.dispatchEvent(new PointerEvent('pointerover', p));
    el.dispatchEvent(new MouseEvent('mouseover', o));
    el.dispatchEvent(new PointerEvent('pointermove', p));
    el.dispatchEvent(new MouseEvent('mousemove', o));
  }

  const REAGISCI = /^(reagisci|aggiungi (una )?reazione|react|add reaction)/i;
  const RISPONDI = /^(rispondi|reply)/i;
  const ALTRO = /^(altr[oe]|vedi altr|mostra altr|more|see more)/i;

  function cercaPulsante(el, nome) {
    for (let p = el, n = 0; p && p !== document.body && n < 14; p = p.parentElement, n += 1) {
      if (p.offsetHeight > innerHeight * 0.9) break;
      const e = [...p.querySelectorAll('[aria-label], title')].find((t) =>
        nome.test((t.getAttribute('aria-label') || t.textContent).trim()));
      if (e) return e.closest('button, [role="button"]') || e.parentElement;
    }
    return null;
  }

  const premi = (b) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }));

  function reagisci(el, x, y) {
    passaSopra(el, x, y);
    let n = 0;
    const attesa = setInterval(() => {
      const b = cercaPulsante(el, REAGISCI);
      if (b) premi(b);
      n += 1;
      if (b || n > 12) clearInterval(attesa);
    }, 50);
  }

  const lasciaPressione = () => { clearTimeout(pressione); pressione = null; };

  addEventListener('touchstart', (e) => {
    lasciaPressione();
    saltaClic = 0;
    if (!inChat() || e.touches.length > 1 || reelAperto()) return;
    const el = e.target, t = e.touches[0];
    if (!el.closest || el.closest('textarea, input, [contenteditable="true"], [role="textbox"], header, [role="dialog"]')) return;
    const x = t.clientX, y = t.clientY;
    pressione = setTimeout(() => { saltaClic = Date.now(); reagisci(el, x, y); }, 380);
  }, { capture: true, passive: true });
  addEventListener('touchmove', (e) => {
    if (pressione && Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - y0) > 10) lasciaPressione();
  }, { capture: true, passive: true });
  addEventListener('touchcancel', lasciaPressione, true);

  // ---- Audio: reel, storie e feed libero partono con il volume ----
  // iPhone accetta l'audio solo vicino a un tocco: si prova subito dopo quello che apre
  // il video e, se viene rifiutato, si riprova al tocco successivo.
  let silenzio = false, ultimoTocco = 0, fermoFino = 0, rifiutato = false, accesoAlle = 0;
  const tentativi = new WeakMap();
  const AUDIO_SI = /^(disattiva (l.)?audio$|mute$)|audio (è )?(attiv|in riproduzione)|audio is (on|playing)/i;
  // solo nomi certi del pulsante volume: "Clip audio" e il microfono della chat e non va mai premuto
  const AUDIO_NOME = /^((l.)?audio (è )?((dis)?attiv(o|ato)|in riproduzione|muto)|(attiva|disattiva|riattiva)( ?(\/|o|e) ?disattiva)? (l.)?audio|(toggle|turn (on|off)) audio|audio is (muted|on|off|playing)|(un)?mute( audio| video)?)$/i;

  function videoAudio() {
    if (utenteStoria(location.pathname)) {
      return [...document.querySelectorAll('video')].find((v) => {
        const b = v.getBoundingClientRect();
        return !v.closest('.ib-copia') && b.height > innerHeight * 0.4 && b.left < innerWidth / 2 && b.right > innerWidth / 2;
      }) || null;
    }
    if (inHome()) return libero && !document.getElementById('ib-quiz') ? videoFeed() || reelAperto() : null;
    return editor(location.pathname) ? null : reelAperto();
  }

  // nel feed conta solo il video a meta schermo
  function videoFeed() {
    const y = innerHeight / 2;
    return [...document.querySelectorAll('article video')].find((v) => {
      const b = v.getBoundingClientRect();
      return b.width > innerWidth * 0.4 && b.height > 120 && b.top < y && b.bottom > y && b.left < innerWidth / 2 && b.right > innerWidth / 2 && !v.closest('.ib-copia');
    }) || null;
  }

  const AUDIO_NO = /disattivato|muted|\bmuto\b|audio off|^(ri)?attiva (l.)?audio$|^unmute/i;
  const nomeAudio = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim();

  function pulsanteAudio(v = videoAudio()) {
    const post = v && inHome() ? v.closest('article') : null; // nel feed ogni post ha il suo pulsante
    for (const t of (post || document).querySelectorAll('[aria-label], svg title')) {
      const nome = nomeAudio(t);
      if (t.closest('a, .ib-copia')) continue;
      const el = t.closest('button, [role="button"]') || t.parentElement;
      const b = el.getBoundingClientRect();
      // nelle storie basta un nome simile, ma solo nella testata in alto a destra
      const testata = utenteStoria(location.pathname) && b.top < innerHeight * 0.2 && b.left > innerWidth * 0.5 && b.width < 60 &&
        nome.length < 50 && !el.textContent.trim().replace(nome, '') && /\b(audio|volume|suono|mute|sound)\b/i.test(nome) && !/clip|original|brano|vocale|registra|messagg|chiamata/i.test(nome);
      if (!AUDIO_NOME.test(nome) && !testata) continue;
      if (!b.width || b.width > 90 || b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth + 2) continue;
      // deve essere davvero in primo piano, non nella pagina coperta dal reel
      const sopra = document.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2).find((x) => !x.closest('.ib-carta'));
      if (sopra && (el.contains(sopra) || sopra.contains(el) && sopra.offsetWidth < 90)) return { nome, el };
    }
    return null;
  }

  // Fa accendere l'audio a Instagram stesso: cosi l'icona e giusta e vale anche per i video dopo.
  // Il video e gia sbloccato dal tocco, quindi puo tornare muto per un istante senza fermarsi.
  let allineo = false;
  const disegno = (b) => (b ? b.nome + [...b.el.querySelectorAll('path, line, polygon, polyline')].map((x) => x.getAttribute('d') || x.getAttribute('points') || x.getAttribute('x1')).join() : '');

  const disegniMuti = new Set();   // come appare l'icona quando Instagram e muto
  const disegniAccesi = new Set();
  const allineamenti = new WeakMap();
  const accesiDaMe = new WeakSet(); // video che sento io ma che Instagram crede ancora muti

  function iconaSbagliata(v, b) {
    const d = disegno(b);
    if (AUDIO_SI.test(b.nome) || disegniAccesi.has(d)) { accesiDaMe.delete(v); return false; }
    return AUDIO_NO.test(b.nome) || accesiDaMe.has(v) || disegniMuti.has(d);
  }

  // icona barrata mentre si sente: succede se il pulsante compare dopo il video o se Instagram torna muto da solo
  function controllaIcona() {
    const v = silenzio || allineo || Date.now() < fermoFino ? null : videoAudio();
    if (!v || v.muted || v.paused) return;
    const b = pulsanteAudio(v);
    if (!b) return;
    if (!iconaSbagliata(v, b)) return;
    const a = allineamenti.get(v) || { n: 0, quando: 0 };
    if (a.n >= 4 || Date.now() - a.quando < 900) return;
    allineamenti.set(v, { n: a.n + 1, quando: Date.now() });
    allineaIcona(v);
  }

  function allineaIcona(v) {
    const b = pulsanteAudio(v);
    if (allineo || silenzio || !v.isConnected || (b && !iconaSbagliata(v, b))) return;
    if (!b) return; // puo comparire dopo: ci pensa controllaIcona
    allineo = true;
    const prima = disegno(b);
    disegniMuti.add(prima);
    const finito = (ok) => {
      if (v.isConnected && v.muted && !silenzio && (!inHome() || v === videoAudio())) v.muted = false;
      allineo = false;
      if (!ok) segnalaAudio(`icona ferma: ${b.nome || 'senza nome'}`);
    };
    const prova = (volta) => {
      const ora = pulsanteAudio(v);
      if (!v.isConnected || !ora || silenzio) { finito(true); return; }
      v.muted = true;
      premi(ora.el);
      let n = 0;
      const attesa = setInterval(() => {
        n += 1;
        const cambiata = disegno(pulsanteAudio(v)) !== prima;
        if (!cambiata && n < 10) return;
        clearInterval(attesa);
        if (cambiata) {
          const dopo = pulsanteAudio(v);
          if (dopo) { disegniMuti.delete(disegno(dopo)); disegniAccesi.add(disegno(dopo)); }
          accesiDaMe.delete(v);
          setTimeout(() => finito(true), 60);
        }
        else if (volta < 2) { v.muted = false; prova(volta + 1); } else finito(false);
      }, 30);
    };
    prova(1);
  }

  const iconeTestata = () => [...((inHome() && videoFeed() && videoFeed().closest('article')) || document).querySelectorAll('button, [role="button"]')].filter((x) => {
    const b = x.getBoundingClientRect();
    if (inHome()) { // nel feed il pulsante sta nell'angolo del video
      const v = videoFeed(), r = v && v.getBoundingClientRect();
      return r && b.width > 0 && b.width < 90 && b.left > innerWidth * 0.55 && b.top > r.top && b.bottom < r.bottom + 4;
    }
    return b.width > 0 && b.width < 90 && b.left > innerWidth * 0.55 && b.top >= 0 && b.bottom < innerHeight * 0.25 && !x.closest('.ib-copia');
  }).map((x) => x.getAttribute('aria-label') || (x.querySelector('[aria-label]') || x).getAttribute('aria-label') || (x.querySelector('title') || {}).textContent || '?');

  // una volta sola: dice cosa non ha riconosciuto, per poterlo correggere
  function segnalaAudio(testo) {
    if (!videoAudio()) return;
    try {
      if (localStorage.getItem('ib_audio4')) return;
      localStorage.setItem('ib_audio4', '1');
    } catch (e) { return; }
    messaggio(`Audio: ${testo} [${iconeTestata().join(', ')}]`);
  }

  function accendi(nelTocco) {
    const v = silenzio || Date.now() < fermoFino ? null : videoAudio();
    if (!v || !v.muted || allineo) return;
    if (!nelTocco && inHome() && rifiutato) return; // gia rifiutato: aspetta un tocco vero, senza far scattare ogni video
    const icona = pulsanteAudio(v);
    if (icona && !AUDIO_SI.test(icona.nome) && !disegniAccesi.has(disegno(icona))) disegniMuti.add(disegno(icona));
    accesiDaMe.add(v);
    if (nelTocco) { // dentro il gesto e sempre permesso
      v.muted = false;
      accesoAlle = Date.now();
      setTimeout(() => { if (v.isConnected && !v.muted) allineaIcona(v); }, 150);
      return;
    }
    const n = tentativi.get(v) || 0;
    if (n >= 2 || v.paused || v.readyState < 2) return;
    tentativi.set(v, n + 1);
    v.muted = false;
    setTimeout(() => {
      if (!v.isConnected) return;
      if (v.paused && Date.now() - ultimoTocco > 130) { // rifiutato: riparte muto, si riprova al prossimo tocco
        rifiutato = true;
        v.muted = true;
        const p = v.play();
        if (p) p.catch(() => {});
      } else if (!v.muted && !v.paused) allineaIcona(v);
    }, 130);
  }

  // un tocco vero sblocca l'audio di tutti i video gia in pagina, cosi scorrendo partono da soli
  function sblocca() {
    document.querySelectorAll('video').forEach((v) => {
      if (!v.muted || v.closest('.ib-copia')) return;
      v.muted = false;
      v.muted = true;
    });
  }

  function dopoTocco(e) {
    if (!e.isTrusted) return;
    const t = e.type === 'touchend' && e.changedTouches[0];
    if (t && Math.hypot(t.clientX - x0, t.clientY - y0) > 10) { // scorrimento: per iPhone non vale come tocco
      ultimoTocco = 0;
      return;
    }
    ultimoTocco = Date.now();
    rifiutato = false;
    if (inHome() && libero && !silenzio) sblocca();
    const b = pulsanteAudio();
    if (b && b.el.contains(e.target)) { // lo hai toccato tu: vale la tua scelta fino al prossimo caricamento
      fermoFino = Date.now() + 700;
      const v = videoAudio();
      if (v && e.type === 'click') setTimeout(() => { silenzio = v.muted; }, 150);
      return;
    }
    if (e.type === 'touchend') accendi(true);
    else {
      // toccando il video Instagram puo cambiare l'audio: se lo hai spento o riacceso cosi, vale la tua scelta
      const v = videoAudio();
      if (v && v.contains(document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.tagName === 'VIDEO') || null) && Date.now() - accesoAlle > 600) {
        const muto = v.muted;
        fermoFino = Date.now() + 500;
        setTimeout(() => { if (v.isConnected && v.muted !== muto) silenzio = v.muted; }, 250);
      }
    }
    for (let ms = 100; ms <= 1000; ms += 150) setTimeout(() => accendi(false), ms); // entro 1 s il tocco vale ancora
  }
  addEventListener('touchend', dopoTocco, { capture: true, passive: true });
  addEventListener('click', dopoTocco, true);
  let senzaPulsante = 0, feedPrima = null;
  setInterval(() => {
    if (!document.body) return;
    if (inHome()) { // uscito dal centro: non deve suonare insieme al successivo
      const ora = videoAudio();
      if (feedPrima && feedPrima !== ora && feedPrima.isConnected && accesiDaMe.has(feedPrima)) feedPrima.muted = true;
      feedPrima = ora;
    }
    if (Date.now() - ultimoTocco > 1100) accendi(false);
    controllaIcona();
    // si sente, ma nella testata c'e un pulsante che non riconosco: lo segnala una volta sola
    const v = videoAudio();
    if (!v || v.muted || v.paused || pulsanteAudio()) { senzaPulsante = 0; return; }
    senzaPulsante += 1;
    if (senzaPulsante === 10 && iconeTestata().some((n) => !/^(chiudi|close|menu|altr[oei].*|more.*|pausa|pause|riproduci|play|metti in pausa|informazioni sulla conversazione|indietro|back)$/i.test(n))) segnalaAudio('pulsante non riconosciuto');
  }, 250);

  // ---- Note: tocca foto o nome per aprire il profilo ----
  // Il foglio della nota non dice il nome utente: lo ricava da cio che la pagina ha gia mostrato.
  const perFoto = new Map(), perNome = new Map();
  const ANONIMO = '44884218_345707102882519';
  const UTENTE = /^[\w.]{1,30}$/;
  const fileFoto = (u) => ((u || '').split('?')[0].match(/([^/]+)\.(jpe?g|png|webp|heic)$/i) || [])[1] || '';
  const pulito = (t) => (t || '').normalize('NFKC').replace(/\s+/g, ' ').trim();

  function segna(mappa, chiave, utente) {
    if (!chiave || !UTENTE.test(utente || '')) return;
    if (!mappa.has(chiave)) mappa.set(chiave, utente);
    else if (mappa.get(chiave) !== utente) mappa.set(chiave, null); // due persone: non indovinare
  }

  function impara(utente, foto, nome) {
    const f = fileFoto(foto);
    if (!f.startsWith(ANONIMO)) segna(perFoto, f, utente);
    segna(perNome, pulito(nome), utente);
  }

  const utenteDaAlt = (alt) => {
    const m = (alt || '').match(/(?:profilo di|picture of|photo of)\s+@?([\w.]+)\s*$/i) || (alt || '').match(/^([\w.]+)['\u2019]s profile/i);
    return m ? m[1] : null;
  };

  function utenteDaLink(a) {
    const m = a && (a.getAttribute('href') || '').match(/^\/([\w.]+)\/?$/);
    return m && !/^(direct|explore|reels|reel|stories|accounts|create|p|about|legal)$/.test(m[1]) ? m[1] : null;
  }

  function imparaImmagini() {
    document.querySelectorAll('img:not([data-ib-visto])').forEach((m) => {
      const src = sorgente(m);
      if (!src || m.closest('.ib-copia')) return;
      m.setAttribute('data-ib-visto', '');
      if (m.offsetWidth > 160) return; // solo foto profilo, non i post
      impara(utenteDaAlt(m.alt) || utenteDaLink(m.closest('a')), src);
    });
  }

  function imparaDati() {
    const visita = (o, n) => {
      if (!o || typeof o !== 'object' || n > 60) return;
      if (typeof o.username === 'string') impara(o.username, o.profile_pic_url, o.full_name);
      Object.keys(o).forEach((k) => visita(o[k], n + 1));
    };
    document.querySelectorAll('script[type="application/json"]:not([data-ib-visto])').forEach((x) => {
      x.setAttribute('data-ib-visto', '');
      if (!x.textContent.includes('"username"')) return;
      try { visita(JSON.parse(x.textContent), 0); } catch (e) { /* non e JSON valido */ }
    });
  }

  function messaggio(testo) {
    const m = crea('div', testo, 'position:fixed;left:16px;right:16px;top:16px;z-index:2147483647;text-align:center;overflow-wrap:anywhere');
    m.className = 'ib-carta';
    document.body.append(m);
    setTimeout(() => m.remove(), 6000);
  }

  addEventListener('click', (e) => {
    if (!e.isTrusted || !location.pathname.startsWith('/direct') || !e.target.closest || e.target.closest('a[href], textarea, input, [role="textbox"]')) return;
    const NOTA = /^(.*?)\s*(ha condiviso un|shared a)/i;
    let foglio = null;
    for (let p = e.target; p && p !== document.body; p = p.parentElement) {
      if (p.offsetHeight > innerHeight * 0.75) break;
      if (NOTA.test(pulito(p.textContent)) && p.querySelector('textarea, input, [role="textbox"], [contenteditable="true"]')) { foglio = p; break; }
    }
    if (!foglio) return;
    const dentro = (el) => {
      const b = el.getBoundingClientRect();
      return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
    };
    const foto = [...foglio.querySelectorAll('img')].find((m) => m.offsetWidth >= 36 && m.offsetWidth <= 130);
    const riga = [...foglio.querySelectorAll('*')].filter((x) => x.offsetHeight && x.offsetHeight < 60 && NOTA.test(pulito(x.textContent))).pop();
    if (!(foto && dentro(foto)) && !(riga && dentro(riga))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    imparaDati();
    imparaImmagini();
    const nome = riga ? pulito(riga.textContent).match(NOTA)[1].trim() : '';
    const utente = [...foglio.querySelectorAll('a[href]')].map(utenteDaLink).find(Boolean) ||
      (foto && (utenteDaAlt(foto.alt) || perFoto.get(fileFoto(sorgente(foto))))) || perNome.get(nome);
    if (utente) location.assign(`/${utente}/`);
    else messaggio(`Non trovo il nome utente di ${nome || 'questa persona'}. [${foto ? foto.alt || 'senza testo' : 'senza foto'}]`);
  }, true);

  // ---- Chat: trascina un messaggio a destra per rispondere, come nell'app ----
  const SOGLIA = 56;
  let trascino = null;

  function rigaDi(el) {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      if (p.scrollWidth > p.clientWidth + 5 && /auto|scroll/.test(getComputedStyle(p).overflowX)) return null; // caroselli
      if (p.offsetWidth > innerWidth * 0.85) {
        return p.querySelector('textarea, input, [contenteditable="true"], [role="textbox"], a[href="/direct/inbox/"]') ? null : p;
      }
    }
    return null;
  }

  function creaFreccia(riga) {
    const b = riga.getBoundingClientRect();
    const y = Math.min(Math.max((Math.max(b.top, 0) + Math.min(b.bottom, innerHeight)) / 2, 90), innerHeight - 90);
    const f = crea('div', '', `position:fixed;left:14px;top:${y - 16}px;width:32px;height:32px;border-radius:50%;background:rgba(128,128,128,.35);z-index:2147482000;pointer-events:none;display:flex;align-items:center;justify-content:center;opacity:0;transform:scale(.5)`);
    f.id = 'ib-freccia';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    const t = document.createElementNS(ns, 'path');
    t.setAttribute('d', 'M9 5 3 11l6 6M3 11h10a8 8 0 0 1 8 8');
    t.setAttribute('fill', 'none');
    t.setAttribute('stroke', document.documentElement.classList.contains('ib-scuro') ? '#fff' : '#111');
    t.setAttribute('stroke-width', '2.4');
    t.setAttribute('stroke-linecap', 'round');
    t.setAttribute('stroke-linejoin', 'round');
    svg.append(t);
    f.append(svg);
    document.body.append(f);
    return f;
  }

  function rispondi(el, x, y) {
    const esci = () => {
      const o = { bubbles: true, composed: true, clientX: 0, clientY: 0, relatedTarget: document.body };
      el.dispatchEvent(new PointerEvent('pointerout', Object.assign({ pointerType: 'mouse', pointerId: 1, isPrimary: true }, o)));
      el.dispatchEvent(new MouseEvent('mouseout', o));
    };
    const subito = cercaPulsante(el, RISPONDI); // nel gesto stesso, cosi la tastiera puo aprirsi
    if (subito) { premi(subito); esci(); return; }
    passaSopra(el, x, y);
    let n = 0, menu = false;
    const attesa = setInterval(() => {
      n += 1;
      let b = cercaPulsante(el, RISPONDI);
      if (!b && menu) {
        b = [...document.querySelectorAll('[role="menuitem"], [role="menu"] [role="button"], [role="dialog"] button, [role="dialog"] [role="button"]')]
          .find((v) => /^(rispondi|reply)$/i.test(v.textContent.trim()));
      }
      if (b) { premi(b); esci(); clearInterval(attesa); return; }
      if (!menu && n === 8) { // a volte Rispondi sta dentro i tre puntini
        const altro = cercaPulsante(el, ALTRO);
        if (altro) { premi(altro); menu = true; }
      }
      if (n > 24) { esci(); clearInterval(attesa); }
    }, 50);
  }

  function fineTrascino(annulla) {
    const t = trascino;
    trascino = null;
    if (!t || !t.preso) return false;
    t.riga.style.transition = 'translate .22s cubic-bezier(.2,.8,.3,1)';
    t.riga.style.translate = '0px 0px';
    t.freccia.style.transition = 'opacity .18s, transform .18s';
    t.freccia.style.opacity = '0';
    setTimeout(() => {
      t.riga.style.removeProperty('transition');
      t.riga.style.removeProperty('translate');
      t.freccia.remove();
    }, 240);
    if (!annulla && t.dx >= SOGLIA) rispondi(t.el, t.x, t.y);
    return true;
  }

  addEventListener('touchstart', (e) => {
    fineTrascino(true);
    if (!inChat() || e.touches.length > 1 || reelAperto()) return;
    const el = e.target, t = e.touches[0];
    if (t.clientX < 28 || !el.closest || el.closest('header, [role="dialog"], .ib-carta')) return; // il bordo resta al gesto "indietro" di Safari
    trascino = { el, x: t.clientX, y: t.clientY, dx: 0, preso: false };
  }, { capture: true, passive: true });

  addEventListener('touchmove', (e) => {
    const t = trascino;
    if (!t) return;
    if (e.touches.length > 1 || saltaClic) { fineTrascino(true); return; }
    const dx = e.touches[0].clientX - t.x, dy = Math.abs(e.touches[0].clientY - t.y);
    if (!t.preso) {
      if (dy > 10 || dx < -10) { trascino = null; return; }
      if (dx < 8 || dx < dy * 1.4) return;
      t.riga = e.cancelable ? rigaDi(t.el) : null;
      if (!t.riga) { trascino = null; return; }
      t.preso = true;
      lasciaPressione();
      t.freccia = creaFreccia(t.riga);
      passaSopra(t.el, t.x, t.y);
    }
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    t.dx = Math.max(0, dx);
    const spinta = t.dx < 70 ? t.dx : 70 + (t.dx - 70) * 0.18;
    const quota = Math.min(t.dx / SOGLIA, 1);
    t.riga.style.translate = `${spinta}px 0px`;
    t.freccia.style.opacity = String(quota);
    t.freccia.style.transform = `scale(${quota < 1 ? 0.5 + quota * 0.4 : 1.1})`;
  }, { capture: true, passive: false });

  addEventListener('touchcancel', () => fineTrascino(true), true);
  addEventListener('touchend', (e) => {
    if (fineTrascino(false) && e.cancelable) e.preventDefault();
  }, { capture: true, passive: false });

  addEventListener('touchend', (e) => {
    lasciaPressione();
    if (saltaClic && e.cancelable) e.preventDefault(); // non aprire il reel dopo la pressione lunga
  }, { capture: true, passive: false });
  addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    if (saltaClic && Date.now() - saltaClic < 5000) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    saltaClic = 0;
  }, true);

  new MutationObserver(() => {
    togliMeta();
    if (location.pathname !== pagina) {
      const da = pagina;
      pagina = location.pathname;
      transizione(da, pagina);
    }
    allargaStoria();
  }).observe(document, { childList: true, subtree: true });

  togliMeta();
  setInterval(() => { if (document.body && !editor(location.pathname)) { togliUsaApp(); togliPopup(); vestiBarra(); imparaDati(); imparaImmagini(); } }, 700);
  setInterval(() => { if (document.body) allargaStoria(); }, 200);

  avvia();
  setInterval(chiediStato, 60000);
  setInterval(aggiorna, 300);
})();
