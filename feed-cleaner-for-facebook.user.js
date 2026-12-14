// ==UserScript==
// @name         Feed Cleaner for Facebook – hide Sponsored & Suggested posts
// @namespace    feed-cleaner-for-facebook
// @version      1.3.2
// @description  Hides Sponsored posts, "Suggested for you", Reels trays, "People you may know", follow/join suggestions and sidebar ads on Facebook. Reads what is actually drawn on screen, so Facebook's scrambled "Sponsored" labels are still caught.
// @match        https://www.facebook.com/*
// @match        https://web.facebook.com/*
// @match        https://m.facebook.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-idle
// @noframes
// @license      MIT
// @homepageURL  https://github.com/eXplague/feed-cleaner-for-facebook
// @supportURL   https://github.com/eXplague/feed-cleaner-for-facebook/issues
// @downloadURL https://update.greasyfork.org/scripts/608163/Feed%20Cleaner%20for%20Facebook%20%E2%80%93%20hide%20Sponsored%20%20Suggested%20posts.user.js
// @updateURL https://update.greasyfork.org/scripts/608163/Feed%20Cleaner%20for%20Facebook%20%E2%80%93%20hide%20Sponsored%20%20Suggested%20posts.meta.js
// ==/UserScript==

(function () {
  'use strict';

  /* ---------- settings (Tampermonkey menu) ---------- */
  const DEFAULTS = {
    sponsored: true,     // Sponsored / Paid partnership posts
    suggested: true,     // "Suggested for you", suggested groups/pages
    reels: true,         // Reels and short videos trays
    pymk: true,          // People you may know
    follow: true,        // posts with a Follow / Join button (pages and groups you don't follow)
    sidebar: true,       // Sponsored block in the right column
    placeholders: false, // show a thin "hidden" bar instead of removing (to check what was hidden)
    badge: true,         // small counter bottom-left
    outline: false,      // debug: outline every post the script found
    report: false,       // debug: Alt+click a missed ad to save its layout for a fix
  };
  const get = (k) => (typeof GM_getValue === 'function' ? GM_getValue(k, DEFAULTS[k]) : DEFAULTS[k]);
  const set = (k, v) => typeof GM_setValue === 'function' && GM_setValue(k, v);
  const S = {};
  for (const k of Object.keys(DEFAULTS)) S[k] = get(k);

  const LABELS = {
    sponsored: 'Sponsored posts', suggested: '"Suggested for you"', reels: 'Reels trays',
    pymk: '"People you may know"', follow: 'Follow / Join suggestions', sidebar: 'Sidebar ads',
    placeholders: 'Show a bar where posts were hidden', badge: 'Counter (bottom-left)', outline: 'Debug: outline posts', report: 'Debug: Alt+click a missed ad to save a report',
  };
  if (typeof GM_registerMenuCommand === 'function') {
    for (const k of Object.keys(DEFAULTS)) {
      GM_registerMenuCommand(`${S[k] ? '✅' : '⬜'} ${LABELS[k]}`, () => { set(k, !S[k]); location.reload(); });
    }
  }

  /* ---------- words (letters only, lower case) ---------- */
  const letters = (s) => (s || '').normalize('NFKC').replace(/[^\p{L}]/gu, '').toLowerCase();
  const SPONSORED = new Set([
    'sponsored', 'ad', 'paidpartnership', 'sponsorisé', 'sponsorisée', 'gesponsert', 'patrocinado', 'patrocinada',
    'publicidad', 'sponsorizzato', 'sponsorizzata', 'gesponsord', 'sponsrad', 'sponsoreret', 'sponset',
    'sponsoroitu', 'sponsorowane', 'sponzorováno', 'sponzorované', 'hirdetés', 'χορηγούμενη', 'sponsorlu',
    'реклама', 'спонсировано', 'sponsorizat', 'bersponsor', 'ditaja', 'đượctàitrợ', 'ได้รับการสนับสนุน',
    '広告', '赞助内容', '贊助', '광고', 'ممول', 'مُموَّل', 'ממומן', 'प्रायोजित',
  ].map(letters));
  const SUGGESTED = new Set(['suggestedforyou', 'suggestedgroups', 'suggestedpages', 'suggestedforyoureels',
    'vorgeschlagenfürdich', 'suggérépourvous', 'sugeridoparati', 'sugeridoparavocê', 'suggeritoperte'].map(letters));
  const REELS = new Set(['reels', 'reelsandshortvideos', 'reelsandshortvideo', 'shortvideos'].map(letters));
  const PYMK = new Set(['peopleyoumayknow', 'personendiedukennenkönntest', 'personasquequizáconozcas',
    'vouspourriezconnaître', 'pessoasquevocêtalvezconheça'].map(letters));
  const FOLLOW = new Set(['follow', 'join', 'joingroup', 'abonnieren', 'folgen', 'sabonner', 'seguir', 'unirse', 'participer'].map(letters));

  /* ---------- styles ---------- */
  const css = document.createElement('style');
  css.textContent = `
    .ffc-hidden { display: none !important; }
    .ffc-ph { font: 12px/1.4 system-ui, sans-serif; color: #8a8d91; background: rgba(138,141,145,.12);
      border-radius: 6px; padding: 4px 10px; margin: 6px 0; cursor: pointer; user-select: none; }
    .ffc-ph:hover { color: #e4e6eb; }
    .ffc-badge { position: fixed; left: 10px; bottom: 10px; z-index: 2147483647; font: 12px/1 system-ui, sans-serif;
      color: #fff; background: rgba(24,119,242,.85); padding: 6px 9px; border-radius: 14px; cursor: pointer;
      box-shadow: 0 1px 4px rgba(0,0,0,.3); user-select: none; }
    .ffc-outline { outline: 2px dashed rgba(24,119,242,.7) !important; outline-offset: -2px; }`;
  (document.head || document.documentElement).appendChild(css);

  /* ---------- reading what is really on screen ---------- */
  const HIDDEN_CLIP = /inset\(\s*50%|circle\(\s*0|rect\(\s*0(px)?,?\s*0(px)?,?\s*0(px)?,?\s*0(px)?\s*\)/;
  function shown(el, stop) {
    for (let e = el; e && e !== stop; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse') return false;
      if (parseFloat(s.opacity) === 0 || parseFloat(s.fontSize) === 0) return false;
      if ((s.clipPath && s.clipPath !== 'none' && HIDDEN_CLIP.test(s.clipPath)) || (s.clip && HIDDEN_CLIP.test(s.clip))) return false;
    }
    return true;
  }
  const overlaps = (r, b) => r.width >= 1 && r.height >= 1 &&
    r.right > b.left - 1 && r.left < b.right + 1 && r.bottom > b.top - 1 && r.top < b.bottom + 1;

  function pseudoText(el, which) {
    const c = getComputedStyle(el, which).content;
    if (!c || c === 'none' || c === 'normal') return '';
    const m = c.match(/^"(.*)"$/s);
    return m ? m[1] : '';
  }

  // Rebuild the text the way it is drawn: drop hidden or off-box letters, then order by position.
  function visualText(root) {
    const box = root.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return '';
    const parts = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n; (n = tw.nextNode());) {
      if (!n.nodeValue.trim() || !shown(n.parentElement, root.parentElement)) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (overlaps(r, box)) { parts.push({ x: r.left, y: r.top, t: n.nodeValue }); break; }
    }
    for (const el of [root, ...root.querySelectorAll('*')]) {
      for (const which of ['::before', '::after']) {
        const t = pseudoText(el, which);
        if (!t.trim() || !shown(el, root.parentElement)) continue;
        const r = el.getBoundingClientRect();
        if (!overlaps(r, box)) continue;
        parts.push({ x: which === '::before' ? r.left - 0.1 : r.right + 0.1, y: r.top, t });
      }
    }
    parts.sort((a, b) => (Math.abs(a.y - b.y) > 6 ? a.y - b.y : a.x - b.x));
    return parts.map((p) => p.t).join('');
  }

  function svgText(el) {
    let out = '';
    for (const u of el.querySelectorAll('use')) {
      const ref = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
      if (ref.startsWith('#')) { const t = document.getElementById(ref.slice(1)); if (t) out += t.textContent; }
    }
    for (const t of el.querySelectorAll('svg text')) out += t.textContent;
    return out;
  }

  /* ---------- finding posts ---------- */
  const UNIT_SEL = '[role="feed"] > div, div[aria-posinset], div[data-pagelet^="FeedUnit"], div[data-pagelet^="TimelineFeedUnit"]';
  function units() {
    const set = new Set(document.querySelectorAll(UNIT_SEL));
    // newer layouts without role=feed: post containers carry aria-describedby + aria-labelledby
    for (const p of document.querySelectorAll('[role="main"] div[aria-describedby][aria-labelledby]')) {
      const u = p.closest(UNIT_SEL) || p;
      set.add(u);
    }
    // fallback: posts the selectors above don't cover, found from ad signals and climbed to the post box
    for (const main of document.querySelectorAll('[role="main"]')) {
      if (main.querySelector(UNIT_SEL)) continue; // real post boxes exist here: never guess on top of them
      for (const a of main.querySelectorAll('a[href="#"], a[href^="?"], a[href*="/ads/"], a canvas, a svg use, [aria-labelledby]')) {
        if ([...set].some((u) => u.contains(a))) continue;
        const u = climb(a, main);
        if (u && !u.querySelector(UNIT_SEL)) set.add(u);
      }
    }
    // keep only the outermost
    return [...set].filter((u) => ![...set].some((o) => o !== u && o.contains(u)));
  }

  function climb(el, stop) {
    for (let e = el; e && e.parentElement && e.parentElement !== stop; e = e.parentElement) {
      const par = e.parentElement;
      if (par.matches('[role="feed"], [role="main"]')) return e;
      if (par.childElementCount >= 3 && e.getBoundingClientRect().height >= 80) {
        const h = e.getBoundingClientRect().height;
        // a post box holds one post: at most one "Actions for this post" menu
        const menus = e.querySelectorAll('[aria-label^="Actions for"]').length;
        return h < 2500 && menus <= 1 ? e : null;
      }
    }
    return null;
  }

  const HEADER_ZONE = 150; // px from the top of a post where its header lives
  function inHeader(el, unitBox) {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top - unitBox.top < HEADER_ZONE;
  }

  function classify(unit) {
    const ub = unit.getBoundingClientRect();
    if (ub.height < 20) return null;

    if (S.sponsored) {
      if (unit.querySelector('a[href*="/ads/about"], a[href^="/ads/"], a[href*="facebook.com/ads/"]')) return 'Sponsored';
      for (const e of unit.querySelectorAll('[aria-label]')) {
        if (SPONSORED.has(letters(e.getAttribute('aria-label'))) && inHeader(e, ub)) return 'Sponsored';
      }
      for (const e of unit.querySelectorAll('[aria-labelledby]')) {
        for (const id of e.getAttribute('aria-labelledby').split(/\s+/)) {
          const t = id && document.getElementById(id);
          if (t && SPONSORED.has(letters(t.textContent)) && inHeader(e, ub)) return 'Sponsored';
        }
      }
      if (SPONSORED.has(letters(svgText(unit)))) return 'Sponsored';
      // Nov 2026 layout: the label under the name is an image-only link (svg <use>, text just an
      // invisible joiner) whose href is only a tracking query ("?__cft__..."), never a post permalink
      for (const a of unit.querySelectorAll('a[href^="?"]')) {
        if (!inHeader(a, ub)) continue;
        const r = a.getBoundingClientRect();
        // only the line under the name: 20-70 px down, starting near the left edge
        if (r.height > 40 || r.width > 250 || r.top - ub.top < 20 || r.top - ub.top > 70 || r.left - ub.left > 120) continue;
        const txt = (a.textContent || '').replace(/[\s\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/g, '');
        const use = a.querySelector('svg use');
        if (txt || !use || a.querySelector('img, image')) continue;
        // 1.3.2: do not trust the <use> box width — Chrome can report the whole sprite (e.g. 125 px)
        // instead of the ~16 px icon. Identify the Sponsored picture by its content instead:
        // a picture-only link that carries the invisible word joiner (U+2060) Facebook puts in the
        // Sponsored label. Inside a single group the post TIME is also drawn as a picture, but that
        // link is empty (no joiner).
        if (/[\u2060]/.test(a.textContent || '')) return 'Sponsored (picture label)';
      }
      // label drawn on a canvas inside the header link (no text to read at all)
      for (const c of unit.querySelectorAll('a canvas')) if (inHeader(c, ub)) return 'Sponsored';
      // header links and short spans: rebuild what is drawn
      const cands = unit.querySelectorAll('a, span[aria-labelledby], span[dir="auto"] > span, span[id]');
      let checked = 0;
      for (const e of cands) {
        if (checked > 40) break;
        const raw = e.textContent || '';
        if (raw.length > 120 || (!raw.trim() && !e.childElementCount) || !inHeader(e, ub)) continue;
        checked++;
        if (!e.childElementCount && SPONSORED.has(letters(raw))) return 'Sponsored';
        if (e.childElementCount) {
          if (SPONSORED.has(letters(visualText(e)))) return 'Sponsored';
          if (SPONSORED.has(letters(svgText(e)))) return 'Sponsored';
        }
      }
    }

    // plain-text headers: "Suggested for you", "Reels", "People you may know", Follow/Join buttons
    if (S.suggested || S.reels || S.pymk || S.follow) {
      for (const e of unit.querySelectorAll('span, h2, h3, h4, [role="button"], a')) {
        const raw = e.textContent;
        if (!raw || raw.length > 40) continue;
        if (e.childElementCount && e.tagName === 'SPAN' && e.querySelector('span, div')) continue; // leaf-ish only
        if (!inHeader(e, ub)) continue;
        const w = letters(raw);
        if (S.suggested && SUGGESTED.has(w)) return 'Suggested for you';
        if (S.pymk && PYMK.has(w)) return 'People you may know';
        if (S.reels && REELS.has(w)) return 'Reels';
        if (S.follow && FOLLOW.has(w) && (e.closest('[role="button"]') || e.tagName === 'A')) return 'Follow/Join suggestion';
      }
    }
    return null;
  }

  /* ---------- sidebar ---------- */
  function sidebar() {
    if (!S.sidebar) return;
    for (const rail of document.querySelectorAll('[role="complementary"]')) {
      for (const h of rail.querySelectorAll('h3, h2, span')) {
        if (h.closest('.ffc-hidden') || h.textContent.length > 40) continue;
        if (!SPONSORED.has(letters(h.textContent)) && !SPONSORED.has(letters(visualText(h)))) continue;
        let el = h;
        while (el.parentElement && el.parentElement !== rail &&
               !el.querySelector('a[target="_blank"], a[href*="l.facebook.com"], a[rel*="nofollow"]')) el = el.parentElement;
        if (el !== rail && !el.contains(rail.querySelector('[role="navigation"]'))) hide(el, 'Sidebar ad', false);
      }
    }
  }

  /* ---------- hiding + counter ---------- */
  const done = new WeakSet();
  const counts = {};
  let total = 0;
  let badge = null;

  function hide(el, why, isPost = true) {
    if (done.has(el)) return;
    done.add(el);
    total++; counts[why] = (counts[why] || 0) + 1;
    el.classList.add('ffc-hidden');
    if (S.placeholders && isPost) {
      const ph = document.createElement('div');
      ph.className = 'ffc-ph';
      const where = el.getAttribute('aria-posinset') ? `post #${el.getAttribute('aria-posinset')}` : el.matches(UNIT_SEL) ? 'post' : 'guessed box';
      why = `${why} (${where})`;
      ph.textContent = `Feed Cleaner hid: ${why} – click to show`;
      ph.addEventListener('click', () => {
        const nowHidden = el.classList.toggle('ffc-hidden');
        ph.textContent = `Feed Cleaner hid: ${why} – click to ${nowHidden ? 'show' : 'hide'}`;
      });
      el.parentElement && el.parentElement.insertBefore(ph, el);
    }
    drawBadge();
  }

  function drawBadge() {
    if (!S.badge || !document.body) return;
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'ffc-badge';
      badge.title = 'Feed Cleaner – click to toggle the "hidden" bars';
      badge.addEventListener('click', () => { set('placeholders', !S.placeholders); location.reload(); });
      document.body.appendChild(badge);
    }
    badge.textContent = `🧹 ${total} hidden`;
    badge.title = Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\nClick: ' +
      (S.placeholders ? 'remove the "hidden" bars' : 'show a bar where posts were hidden');
  }

  /* ---------- debug report (Alt+click) ---------- */
  function describe(el, base) {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    const d = { tag: el.tagName.toLowerCase(), x: Math.round(r.left - base.left), y: Math.round(r.top - base.top),
      w: Math.round(r.width), h: Math.round(r.height) };
    for (const a of ['role', 'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-posinset', 'data-pagelet', 'dir', 'id', 'tabindex'])
      if (el.hasAttribute(a)) d[a] = el.getAttribute(a).slice(0, 80);
    if (el.hasAttribute('aria-labelledby')) d.labelledbyText = el.getAttribute('aria-labelledby').split(/\s+/)
      .map((i) => (document.getElementById(i) || {}).textContent || '').join('|').slice(0, 80);
    if (el.hasAttribute('href')) d.href = el.getAttribute('href').replace(/[?#].*/, (m) => m.slice(0, 1) + '…').slice(0, 80);
    if (el.hasAttribute('xlink:href')) d.xlink = el.getAttribute('xlink:href');
    const st = {};
    for (const k of ['display', 'position', 'visibility', 'opacity', 'fontSize', 'order', 'clip', 'clipPath', 'color', 'top', 'left'])
      if (s[k] && !['', 'auto', 'none', 'normal', 'static', 'visible', '1', '0'].includes(s[k])) st[k] = s[k];
    if (Object.keys(st).length) d.style = st;
    for (const w of ['::before', '::after']) { const t = pseudoText(el, w); if (t) d[w] = t; }
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim()).map((n) => n.nodeValue.slice(0, 60));
    if (own.length) d.text = own;
    return d;
  }
  function report(target) {
    const chain = [];
    for (let e = target; e && e !== document.body; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      chain.push({ tag: e.tagName.toLowerCase(), role: e.getAttribute('role'), pagelet: e.getAttribute('data-pagelet'),
        posinset: e.getAttribute('aria-posinset'), kids: e.childElementCount, h: Math.round(r.height),
        unitMatch: e.matches(UNIT_SEL), found: done.has(e) || seen.has(e) });
    }
    const box = target.closest(UNIT_SEL) || climb(target, document.querySelector('[role="main"]')) ||
      chain.length && target.parentElement;
    const base = box.getBoundingClientRect();
    const header = [...box.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().top - base.top < 220).slice(0, 600);
    const out = { script: '1.3.2', when: new Date().toISOString(), url: location.pathname, settings: S,
      clicked: describe(target, base), classify: (() => { try { return classify(box); } catch (e) { return 'error: ' + e; } })(),
      visualOfClicked: visualText(target), chain, header: header.map((e) => describe(e, base)),
      svgTexts: [...box.querySelectorAll('use')].map((u) => { const id = (u.getAttribute('href') || u.getAttribute('xlink:href') || '').slice(1);
        const t = id && document.getElementById(id); return id + '=' + (t ? t.textContent.slice(0, 40) : '(missing)'); }) };
    const json = JSON.stringify(out, null, 1);
    const saveFile = (note) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `feed-cleaner-report-${Date.now()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      toast(`${note}Report saved (${a.download}).`, 'Send it on GitHub', ISSUE_URL);
    };
    const sendTo = typeof GM_getValue === 'function' ? GM_getValue('sendTo', '') : '';
    if (sendTo && typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({
        method: 'POST', url: sendTo, data: json, headers: { 'Content-Type': 'application/json' }, timeout: 20000,
        onload: (r) => (r.status === 200 ? toast('✅ Report sent.') : saveFile(`Sending failed (${r.status}). `)),
        onerror: () => saveFile('Sending failed. '), ontimeout: () => saveFile('Sending timed out. '),
      });
    } else saveFile('');
    box.style.outline = '3px solid #f02849';
    setTimeout(() => (box.style.outline = ''), 3000);
  }
  const ISSUE_URL = 'https://github.com/eXplague/feed-cleaner-for-facebook/issues/new?template=report.yml';
  function toast(msg, linkText, href) {
    const t = document.createElement('div');
    t.className = 'ffc-badge';
    t.style.cssText = 'left:50%;transform:translateX(-50%);bottom:20px;padding:10px 14px;border-radius:8px;cursor:default';
    t.textContent = msg + ' ';
    if (!linkText) { document.body.appendChild(t); setTimeout(() => t.remove(), 5000); return; }
    const l = document.createElement('a');
    l.href = href; l.target = '_blank'; l.rel = 'noopener'; l.textContent = linkText;
    l.style.cssText = 'color:#fff;font-weight:600;text-decoration:underline';
    t.appendChild(l);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 12000);
  }
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('🐞 Report a problem (GitHub)', () => window.open(ISSUE_URL, '_blank', 'noopener'));
    GM_registerMenuCommand('📮 Send Alt+click reports straight to… (advanced)', () => {
      const cur = GM_getValue('sendTo', '');
      const v = prompt('Address to send Alt+click reports to (leave empty to save them as files instead):', cur);
      if (v === null) return;
      const url = v.trim();
      if (url && !/^https:\/\//.test(url)) return alert('Must start with https://');
      GM_setValue('sendTo', url);
      alert(url ? 'Reports will now be sent there when you Alt+click.' : 'Reports will be saved as files.');
    });
  }
  if (S.report) {
    document.addEventListener('click', (ev) => {
      if (!ev.altKey) return;
      ev.preventDefault(); ev.stopPropagation();
      try { report(ev.target); } catch (e) { alert('Feed Cleaner report failed: ' + e); }
    }, true);
  }

  /* ---------- main loop ---------- */
  let timer = 0;
  const seen = new WeakMap(); // post -> { sig, at, n } so unchanged posts are not re-read every time
  function scan() {
    timer = 0;
    const now = Date.now();
    for (const u of units()) {
      if (done.has(u)) continue;
      if (S.outline && !u.classList.contains('ffc-outline')) u.classList.add('ffc-outline');
      const sig = u.textContent.length + ':' + u.getElementsByTagName('*').length;
      const st = seen.get(u);
      if (st && st.sig === sig && now - st.at < 1500) continue;
      if (st && st.sig === sig && st.n >= 10) {   // unchanged for a while: keep re-reading only near the screen
        const r = u.getBoundingClientRect();
        if (r.bottom < -1500 || r.top > innerHeight + 2500) continue;
      }
      seen.set(u, { sig, at: now, n: st && st.sig === sig ? st.n + 1 : 1 });
      const why = classify(u);
      if (why) hide(u, why);
    }
    sidebar();
  }
  const kick = () => { if (!timer) timer = setTimeout(scan, 250); };
  new MutationObserver(kick).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href', 'aria-label', 'aria-labelledby'] });
  setInterval(kick, 3000); // labels can fill in late
  kick();
  drawBadge();

  // test hook (harmless; lets the test page call the detector)
  window.__feedCleaner = { classify, visualText, scan, counts: () => ({ total, ...counts }) };
})();
