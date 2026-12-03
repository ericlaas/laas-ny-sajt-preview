/* LAAS · laaslocks.com — one small script, no libraries.
   Parts: promo bar, header + menu, reveal on scroll, looping video, finish switch, tech list, under the hood,
   360° turn, cart (hands over to the Shopify checkout), phone buy row, newsletter, cookies. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  if (/[?&]utkast/.test(location.search)) document.documentElement.classList.add('show-drafts');

  /* ---- facts in one place: change the price here (and in tools/build_html.py for the structured data) ---- */
  const SHOP = 'https://shop.laaslocks.com';
  const VARIANT = { steel: '43924324516107', black: '43924317274379', copper: '52884621918475', flex: '43893585707275' };
  const PRICE = { lock: 129, second: 119, flex: 9.99, ship: 9 };       // euro, VAT included
  const NAME = { steel: 'Steel', black: 'Black', copper: 'Copper' };
  const soldOut = new Set(['copper']);                                 // start value; the shop is asked below
  const eur = n => '€' + (Number.isInteger(n) ? n : n.toFixed(2));

  /* ---- promo bar ---- */
  const promo = $('#promo');
  const promoH = () => document.documentElement.style.setProperty('--promo-h', (promo && !promo.hidden ? promo.offsetHeight : 0) + 'px');
  if (promo) {
    try { if (sessionStorage.getItem('laas.promo') === 'off') promo.hidden = true; } catch {}
    $('.promo__x', promo).addEventListener('click', () => { promo.hidden = true; promoH(); try { sessionStorage.setItem('laas.promo', 'off'); } catch {} });
  }
  promoH(); addEventListener('resize', promoH);                    // the hero fills exactly the rest of the first screen

  /* ---- header: hairline once the page has moved; it slides away going down and comes back going up; menu on phones ---- */
  const nav = $('#nav'), menu = $('#menu'), burger = $('.nav__menu');
  let lastY = scrollY, down = 0, up = 0, tabbing = false;
  addEventListener('keydown', e => { if (e.key === 'Tab') tabbing = true; });
  addEventListener('pointerdown', () => { tabbing = false; });
  const onScroll = () => {
    const y = scrollY, d = y - lastY;
    lastY = y;
    nav.classList.toggle('is-stuck', y > 8);
    if (!menu.hidden || (tabbing && nav.contains(document.activeElement)) || y <= 200) { nav.classList.remove('is-away'); down = up = 0; return; }   // it stays while someone tabs through it, not for a link that was clicked
    if (d > 0) { down += d; up = 0; if (down > 12) nav.classList.add('is-away'); }           // really going down
    else if (d < 0) { up -= d; down = 0; if (up > 48) nav.classList.remove('is-away'); }       // really going up: a few pixels of the page settling do not count
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const setMenu = open => {
    burger.setAttribute('aria-expanded', open);
    menu.hidden = !open;
    document.documentElement.style.overflow = open ? 'hidden' : '';
    if (open) menu.style.setProperty('--menu-top', nav.getBoundingClientRect().bottom + 'px');
  };
  burger.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); burger.focus(); } });
  matchMedia('(min-width: 1000px)').addEventListener('change', () => setMenu(false));

  /* ---- reveal on scroll ---- */
  const io = 'IntersectionObserver' in window;
  if (io && !reduce) {
    const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
    $$('.reveal').forEach(el => seen.observe(el));
  } else $$('.reveal').forEach(el => el.classList.add('in'));

  /* ---- a statement that lights up letter by letter as it travels up the screen ---- */
  $$('[data-say]').forEach(el => {
    const letters = [];
    el.setAttribute('aria-label', [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' '));
    [...el.childNodes].forEach(n => {
      if (n.nodeType !== 3) return;
      const f = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(w => {
        if (!w.trim()) { f.append(w); return; }
        const word = document.createElement('span'); word.className = 'say__w'; word.setAttribute('aria-hidden', 'true');   // a word never breaks
        for (const ch of w) { const sp = document.createElement('span'); sp.textContent = ch; letters.push(sp); word.append(sp); }
        f.append(word);
      });
      n.replaceWith(f);
    });
    if (reduce) { letters.forEach(w => w.classList.add('is-lit')); return; }
    let tick = 0;
    const paint = () => {
      tick = 0;
      const r = el.getBoundingClientRect(), vh = innerHeight;
      const t = Math.max(0, Math.min(1, (vh * 0.85 - r.top) / (vh * 0.5)));         // 0 as it enters near the bottom, 1 a third from the top
      const lit = Math.round(t * letters.length);
      letters.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
    };
    addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(paint); }, { passive: true });
    paint();
  });

  /* ---- the film in steps: four layers of the same film. The widest one is the film itself; the three narrower ones above it
          are made here (the still picture, and a small canvas that mirrors the film while it plays: one film is decoded, not four).
          --p is 0 as the block comes in at the bottom of the screen and 1 when it is pinned at the top. ---- */
  $$('[data-stair]').forEach(el => {
    const pin = $('.stair__pin', el), film = $('.stair__media', el), video = film && $('video', film);
    if (!pin || !film || reduce) return;                                             // without motion: the plain film
    const STEPS = [[30, 45, 1, 1], [50, 65, .875, .75], [70, 85, .75, .375]];        // width from-to (%), height above the film from-to (share of --rise)
    const START = 2.34, SHOT_END = 4.05;                                             // the film's opening shot here: the close-up of the lock (the still picture is its first frame; tools/encode_loops.py)
    const mirrors = STEPS.map(([w0, w1, y0, y1]) => {
      const layer = document.createElement('div');
      layer.className = 'stair__layer'; layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = `--w0:${w0};--w1:${w1};--y0:${y0};--y1:${y1}`;
      $$(':scope > div', film).forEach(d => layer.append(d.cloneNode(true)));        // the same still picture
      const c = document.createElement('canvas'); layer.append(c);
      pin.insertBefore(layer, film);                                                 // narrower layers lie under the wider ones
      return c;
    });
    el.classList.add('is-live');
    let tick = 0, rise = 0, p = 1;
    const measure = () => { rise = parseFloat(getComputedStyle(pin).marginTop) || 0; };
    const paint = () => {
      tick = 0;
      const top = pin.getBoundingClientRect().top;                                   // 0 when it is pinned
      p = top <= 1.5 ? 1 : Math.max(0, Math.min(1, 1 - top / (innerHeight + rise)));   // with browser zoom the pin can sit a fraction of a pixel off: that is pinned too
      el.style.setProperty('--p', p.toFixed(4));
    };
    addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(paint); }, { passive: true });
    addEventListener('resize', () => { measure(); paint(); });
    measure(); paint();
    if (!video) return;
    /* The film runs from the moment its first step is on screen, in every layer, like on cowboy.com. */
    const draw = () => {
      if (!video.videoWidth) return;
      el.classList.add('is-film');                                                   // a frame is on screen: the film takes over from the still
      if (p >= 1) return;                                                            // pinned: the steps are above the screen
      for (const c of mirrors) {
        if (c.width !== video.videoWidth) { c.width = video.videoWidth; c.height = video.videoHeight; }
        c.getContext('2d').drawImage(video, 0, 0);
      }
    };
    video.addEventListener('loadedmetadata', () => { try { video.currentTime = START; } catch {} }, { once: true });
    /* The film is started a screen height before it comes into view (see "looping video" below). Until it is on screen it stays
       within its opening shot, so that is what you meet, already moving. From then on it runs on freely. */
    let seen = false;
    if (io) new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(el);
    video.addEventListener('timeupdate', () => { if (!seen && (video.currentTime >= SHOT_END || video.currentTime < START - .1)) video.currentTime = START; });
    if (video.requestVideoFrameCallback) { const next = () => { draw(); video.requestVideoFrameCallback(next); }; video.requestVideoFrameCallback(next); }
    else { const next = () => { if (!video.paused) draw(); requestAnimationFrame(next); }; requestAnimationFrame(next); }
  });

  /* ---- looping video: sources are added when the film is close, it plays only while it is on screen ---- */
  if (io && !reduce) {
    const small = matchMedia('(max-width: 700px)').matches;
    const load = v => {
      if (v.dataset.ready) return; v.dataset.ready = '1';
      const base = small && v.dataset.srcSmall ? v.dataset.srcSmall : v.dataset.src + (v.dataset.single === undefined && small ? '-720' : '');
      for (const [ext, type] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) {
        const s = document.createElement('source'); s.src = `${base}.${ext}`; s.type = type; v.append(s);
      }
      v.addEventListener('playing', () => v.classList.add('is-playing'), { once: true });
      v.load();
    };
    const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { load(e.target); near.unobserve(e.target); } }), { rootMargin: '600px 0px' });
    const vis = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target;
      if (e.isIntersecting) { load(v); v.play().catch(() => {}); } else if (!v.paused) v.pause();
    }), { threshold: 0.25 });
    $$('video.loop').forEach(v => { near.observe(v); if (!v.closest('[data-stair]')) vis.observe(v); });
    /* the film in steps is fetched and started a screen height before it comes into view, so it is already running when you get
       there; it stops when it is more than a screen away. Armed once the page itself has loaded, so it never competes with the hero. */
    const whole = new IntersectionObserver(es => es.forEach(e => {
      const v = $('video.loop', e.target);
      if (!v) return;
      if (e.isIntersecting) { load(v); v.play().catch(() => {}); } else if (!v.paused) v.pause();
    }), { rootMargin: '100% 0px' });
    const arm = () => $$('[data-stair]').forEach(st => whole.observe(st));
    if (document.readyState === 'complete') arm(); else addEventListener('load', arm, { once: true });
  }

  /* ---- finish: one choice shared by the stage, the buy box and the cart ---- */
  let finish = new URLSearchParams(location.search).get('finish');
  if (!NAME[finish]) finish = 'steel';
  const stage = $('.stage__lock'), segs = $$('.seg [data-finish]'), radios = $$('input[name="finish"]');
  const stageBuy = $('[data-finish-buy]'), submit = $('[data-buy-submit]');
  const setFinish = f => {
    finish = f;
    if (stage) stage.dataset.finishView = f;
    segs.forEach(b => b.setAttribute('aria-checked', b.dataset.finish === f));
    radios.forEach(r => { r.checked = r.value === f; });
    $$('[data-finish-name]').forEach(el => { el.textContent = NAME[f]; });
    const sold = soldOut.has(f);
    $$('[data-finish-note]').forEach(el => { el.textContent = sold ? '· Sold out' : ''; });
    if (submit) { submit.disabled = sold; submit.textContent = sold ? 'Sold out' : 'Buy now'; }
    if (stageBuy) { stageBuy.disabled = sold; stageBuy.innerHTML = sold ? 'Sold out' : 'Buy now <span class="btn__price">€' + PRICE.lock + '</span>'; }
    const stock = $('[data-stock]'); if (stock) { stock.style.visibility = sold ? 'hidden' : ''; stock.setAttribute('aria-hidden', sold); }   // keeps its line: the box never changes height
    spin.show(f);
  };
  const markSold = () => {
    segs.forEach(b => b.classList.toggle('is-sold', soldOut.has(b.dataset.finish)));
    radios.forEach(r => r.closest('label').classList.toggle('is-sold', soldOut.has(r.value)));
  };
  segs.forEach((b, i) => {
    b.addEventListener('click', () => setFinish(b.dataset.finish));
    b.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { const n = segs[(i + d + segs.length) % segs.length]; n.focus(); setFinish(n.dataset.finish); }
    });
  });
  radios.forEach(r => r.addEventListener('change', () => setFinish(r.value)));

  /* ---- 360° turn in the buy box: Marcus's turntable frames, one per 5°.
          The frames are fetched and decoded before they are needed (a third of them when the buy box comes near, the rest at the
          first touch) and drawn on a canvas, so the lock follows the hand without a hitch. The lock eases after the hand, turns a
          little further when you let go, and glides back to the front view after 3 s. At rest the large, sharp front picture shows. ---- */
  const spin = (() => {
    const box = $('[data-spin]'), img = $('#spin-img');
    const FRONT = 6, N = 72;
    const mod = i => ((Math.round(i) % N) + N) % N;
    const src = (fin, i) => `img/spin/${fin}/${String(mod(i)).padStart(2, '0')}.webp`;
    const sharp = fin => `img/spin/${fin}/front-1100.webp 1100w, img/spin/${fin}/front-1600.webp 1600w`;
    const frames = {}, asked = {};                                                   // finish -> decoded pictures, by frame number
    let f = 'steel', pos = FRONT, target = FRONT, ease = .3, shown = null, raf = 0, drag = null, back = 0, near = false, canvas, ctx;
    const fetchFrames = (fin, all) => {
      frames[fin] = frames[fin] || []; asked[fin] = asked[fin] || {};
      for (let i = 0; i < N; i++) {
        if (asked[fin][i] || (!all && (i - FRONT) % 3)) continue;                   // first every third frame (15°), later the ones between
        asked[fin][i] = true;
        const im = new Image(); im.decoding = 'async'; im.src = src(fin, i);
        const keep = () => { frames[fin][i] = im; if (fin === f && raf === 0 && box.classList.contains('is-turning')) go(); };
        im.decode ? im.decode().then(keep).catch(() => {}) : (im.onload = keep);
      }
    };
    const nearest = i => {                                                           // the frame itself, or the closest one that has arrived
      const set = frames[f] || [];
      for (let d = 0; d <= N / 2; d++) { const a = set[mod(i + d)] || set[mod(i - d)]; if (a) return a; }
    };
    const paint = () => {
      const im = nearest(pos);
      if (!im) return false;
      const s = Math.min(1800, Math.round(box.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
      if (canvas.width !== s) { canvas.width = canvas.height = s; shown = null; }
      if (shown !== im) { ctx.clearRect(0, 0, s, s); ctx.drawImage(im, 0, 0, s, s); shown = im; }
      return true;
    };
    const tick = () => {
      raf = 0;
      const d = target - pos;
      pos = Math.abs(d) < .02 ? target : pos + d * (reduce ? 1 : ease);              // eases after the hand
      const ok = paint(), still = !drag && pos === target;
      box.classList.toggle('is-turning', ok && !(still && mod(pos) === FRONT));      // at rest in front: the sharp picture shows again
      if (!still) raf = requestAnimationFrame(tick);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const home = () => { back = setTimeout(() => { target = FRONT + Math.round((pos - FRONT) / N) * N; ease = .07; go(); }, 3000); };
    if (box && img) {
      canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); ctx = canvas.getContext('2d');
      img.after(canvas);
      const saver = navigator.connection && navigator.connection.saveData;
      if (io && !saver) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { near = true; fetchFrames(f, false); o.disconnect(); } }, { rootMargin: '900px 0px' }).observe(box);
      let lastX = 0, lastT = 0, vel = 0;
      const per = () => box.clientWidth / 36;                                         // a drag across the box is half a turn
      box.addEventListener('pointerenter', () => fetchFrames(f, true), { once: true });
      box.addEventListener('pointerdown', e => {
        fetchFrames(f, true); clearTimeout(back);
        drag = { x: e.clientX, start: pos }; target = pos; ease = .35; lastX = e.clientX; lastT = e.timeStamp; vel = 0;
        try { box.setPointerCapture(e.pointerId); } catch {}
        go();
      });
      box.addEventListener('pointermove', e => {
        if (!drag) return;
        target = drag.start + (e.clientX - drag.x) / per();
        const dt = e.timeStamp - lastT;
        if (dt > 0) vel = .7 * vel + .3 * ((e.clientX - lastX) / per() / dt);
        lastX = e.clientX; lastT = e.timeStamp; go();
      });
      const up = e => {
        if (!drag) return; drag = null;
        if (e.timeStamp - lastT < 90) target += Math.max(-12, Math.min(12, vel * 200));   // it turns a little further, like something with weight
        target = Math.round(target); ease = .12; go(); home();
      };
      box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
      box.tabIndex = 0; box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'The Ring-Lock. Use the arrow keys to turn it.');
      box.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        fetchFrames(f, true); clearTimeout(back); target = Math.round(target) + d * 2; ease = .3; go(); home(); e.preventDefault();
      });
    }
    return { show(fin) {
      f = fin; clearTimeout(back); pos = target = FRONT; shown = null;
      if (!img) return;
      box.classList.remove('is-turning');
      img.srcset = sharp(fin); img.src = src(fin, FRONT); img.alt = `The LAAS Ring-Lock in ${NAME[fin]}. Drag to turn it.`;
      if (near) fetchFrames(fin, false);
    } };
  })();

  /* ---- photo row: the arrows move it one card at a time ---- */
  $$('[data-rail]').forEach(rail => {
    const track = $('.rail__track', rail), prev = $('[data-rail-prev]', rail), next = $('[data-rail-next]', rail);
    if (!track || !prev || !next) return;
    const step = () => { const li = $('li', track); return li ? li.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 16) : 300; };
    const sync = () => { prev.disabled = track.scrollLeft < 8; next.disabled = track.scrollLeft > track.scrollWidth - track.clientWidth - 8; };
    prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
    track.addEventListener('scroll', sync, { passive: true }); addEventListener('resize', sync); sync();
  });

  /* ---- tech list: the line nearest the middle of the screen is on, its picture shows ---- */
  const techItems = $$('.tech__list li');
  if (techItems.length && io) {
    const pics = $$('[data-tech-img]');
    const on = li => {
      techItems.forEach(x => x.classList.toggle('is-on', x === li));
      pics.forEach(p => p.classList.toggle('is-on', p.dataset.techImg === li.dataset.tech));
    };
    on(techItems[0]);
    const mid = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) on(e.target); }), { rootMargin: '-50% 0px -44% 0px' });
    techItems.forEach(li => mid.observe(li));
  }

  /* ---- under the hood: four tabs, moving on by themselves while the section is on screen ---- */
  const hood = $('.hood');
  if (hood) {
    const tabs = $$('[role="tab"]', hood), panels = $$('[role="tabpanel"]', hood), views = $$('[data-hood-img]', hood);
    const MS = 6500; hood.style.setProperty('--hood-ms', MS + 'ms');
    let cur = 0, timer = 0, auto = !reduce;
    const show = (i, focus) => {
      cur = (i + tabs.length) % tabs.length;
      tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === cur); t.tabIndex = k === cur ? 0 : -1; });
      panels.forEach((p, k) => { p.hidden = k !== cur; p.classList.toggle('is-on', k === cur); });
      views.forEach(v => v.classList.toggle('is-on', +v.dataset.hoodImg === cur));
      if (focus) tabs[cur].focus();
    };
    const run = () => { clearInterval(timer); if (auto) { hood.classList.add('is-auto'); timer = setInterval(() => show(cur + 1), MS); } else hood.classList.remove('is-auto'); };
    const stop = () => { auto = false; run(); };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => { stop(); show(i); });
      t.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { stop(); show(cur + d, true); } });
    });
    show(0);
    if (io && auto) new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { show(cur); run(); } else { clearInterval(timer); hood.classList.remove('is-auto'); } }), { threshold: 0.35 }).observe(hood);
  }

  /* ---- cart: kept on this device, handed to the Shopify checkout as a plain link ---- */
  const cart = (() => {
    const dlg = $('#cart'), lines = $('#cart-lines'), empty = $('#cart-empty'), sum = $('#cart-sum'), go = $('#checkout');
    const ship = $('#cart-ship'), more = $('[data-cart-second]'), picks = $$('[data-second]');
    let second = null;                                                // the second lock's finish, once someone has picked one
    const FIN = ['steel', 'black', 'copper'];
    const secondNow = () => (second && !soldOut.has(second)) ? second : FIN.find(x => items[x] > 0 && !soldOut.has(x)) || FIN.find(x => !soldOut.has(x));   // else the finish already in the cart
    let items = store.get('laas.cart.v2', {});                       // { steel: 1, black: 0, copper: 0, flex: 1 }
    const count = () => ['steel', 'black', 'copper'].reduce((n, k) => n + (items[k] || 0), 0);
    const totals = () => {
      const locks = count(), flex = items.flex || 0;
      const offer = Math.floor(locks / 2) * (PRICE.lock - PRICE.second);
      const ship = locks >= 2 ? 0 : (locks + flex ? PRICE.ship : 0);
      return { locks, flex, offer, ship, total: locks * PRICE.lock - offer + flex * PRICE.flex + ship };
    };
    const url = () => {
      const l = Object.keys(VARIANT).filter(k => items[k] > 0).map(k => `${VARIANT[k]}:${items[k]}`);
      return l.length ? `${SHOP}/cart/${l.join(',')}?locale=en&ref=laaslocks` : '#';
    };
    const thumb = pic => pic ? `<img src="${pic}" alt="" width="72" height="72">`
      : '<span class="cart__thumb"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v6a5 5 0 0 0 10 0V4M5 4h4M15 4h4M12 15v5"/></svg></span>';
    const row = (k, title, sub, price, pic) => `<li data-line="${k}">${thumb(pic)}<div><b>${title}</b><small>${sub}</small>
      <div class="qty" role="group" aria-label="Quantity, ${title}"><button type="button" data-step="-1" aria-label="One less">−</button><output>${items[k]}</output><button type="button" data-step="1" aria-label="One more">+</button></div></div>
      <span class="cart__price">${eur(price * items[k])}</span></li>`;
    const render = () => {
      for (const k of soldOut) delete items[k];
      for (const k of Object.keys(items)) if (!(items[k] > 0)) delete items[k];
      store.set('laas.cart.v2', items);
      const t = totals(), n = t.locks + t.flex;
      lines.innerHTML = ['steel', 'black', 'copper'].filter(k => items[k]).map(k => row(k, `Ring-Lock ${NAME[k]}`, 'Keyless ring lock', PRICE.lock, `img/spin/${k}/06.webp`)).join('')
        + (items.flex ? row('flex', 'Flex-Mount', 'For frames without mounting holes', PRICE.flex, '') : '');
      empty.hidden = n > 0; sum.hidden = n === 0;
      const free = t.locks >= 2;                                      // the way to free shipping (texts from today's cart)
      ship.hidden = t.locks === 0; ship.classList.toggle('is-free', free);
      ship.style.setProperty('--p', Math.min(1, t.locks / 2));
      $('#cart-ship-msg').textContent = free ? 'Free shipping on this order' : 'Add a second Ring-Lock and get free shipping';
      more.hidden = free; more.textContent = 'Add · ' + eur(PRICE.second);
      const pick = secondNow();
      picks.forEach(b => { const sold = soldOut.has(b.dataset.second); b.setAttribute('aria-checked', b.dataset.second === pick); b.disabled = sold; b.classList.toggle('is-sold', sold); b.title = NAME[b.dataset.second] + (sold ? ', sold out' : ''); });
      $('[data-row="offer"]', sum).hidden = !t.offer;
      $('[data-sum="offer"]', sum).textContent = '−' + eur(t.offer);
      $('[data-sum="ship"]', sum).textContent = t.ship ? eur(t.ship) : 'Free';
      $('[data-sum="total"]', sum).textContent = eur(Math.round(t.total * 100) / 100);
      go.href = url();
      $$('[data-cart-count]').forEach(el => { el.textContent = n; el.hidden = !n; });
      $$('[data-cart-open]').forEach(el => el.setAttribute('aria-label', n ? `Open cart, ${n} ${n === 1 ? 'item' : 'items'}` : 'Open cart'));
    };
    lines.addEventListener('click', e => {
      const b = e.target.closest('[data-step]'); if (!b) return;
      const k = b.closest('[data-line]').dataset.line;
      items[k] = Math.max(0, Math.min(15, (items[k] || 0) + +b.dataset.step)); render();
    });
    picks.forEach(b => b.addEventListener('click', () => { second = b.dataset.second; render(); }));
    more.addEventListener('click', () => {                            // the second lock, in the finish picked
      const k = secondNow();
      if (k) { items[k] = (items[k] || 0) + 1; second = null; render(); }
    });
    const open = () => { render(); if (!dlg.open) dlg.showModal(); };
    const close = () => dlg.open && dlg.close();
    $$('[data-cart-open]').forEach(b => b.addEventListener('click', open));
    $$('[data-cart-close]').forEach(b => b.addEventListener('click', close));
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });       // a click on the dimmed page closes it
    render();
    return { add(k, n) { items[k] = Math.min(15, (items[k] || 0) + n); open(); }, render };
  })();

  /* ---- "Ring-Lock" and every Buy button land with the whole buy box in the middle of the screen ---- */
  const buyBox = $('.buybox');
  const toBuy = smooth => {
    const r = buyBox.getBoundingClientRect();
    const head = r.top > 0 ? 0 : nav.offsetHeight;                                    // going down the header is away, going up it is back
    const y = scrollY + r.top - head - Math.max(12, (innerHeight - head - r.height) / 2);
    scrollTo({ top: Math.max(0, y), behavior: smooth && !reduce ? 'smooth' : 'auto' });
  };
  if (buyBox) {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href$="#buy"]');
      if (!a || a.pathname !== location.pathname) return;
      e.preventDefault(); history.pushState(null, '', '#buy'); toBuy(true);
    });
    if (location.hash === '#buy') addEventListener('load', () => toBuy(false));
  }

  /* ---- buy box ---- */
  const form = $('#buy-form'), qtyOut = $('#qty');
  let qty = 1;
  if (form) {
    $$('[data-qty]', form).forEach(b => b.addEventListener('click', () => { qty = Math.max(1, Math.min(15, qty + +b.dataset.qty)); qtyOut.textContent = qty; }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (soldOut.has(finish)) return;
      if (form.mount.value === 'flex') cart.add('flex', qty);
      cart.add(finish, qty);
    });
  }
  if (stageBuy) stageBuy.addEventListener('click', () => { if (!soldOut.has(finish)) { $('#buy').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); } });
  markSold(); setFinish(finish);

  /* ---- what the shop has in stock right now ---- */
  Promise.all(Object.keys(NAME).map(f => fetch(`${SHOP}/products/ring-lock-${f}.js`).then(r => r.ok ? r.json() : null).then(p => {
    if (p && typeof p.available === 'boolean') p.available ? soldOut.delete(f) : soldOut.add(f);
  }).catch(() => {}))).then(() => { markSold(); setFinish(finish); cart.render(); });

  /* ---- reviews: the row passes by slowly. The row is repeated often enough to fill the screen and one more, and moves one
     row's width per turn, so it never ends. With reduced motion it stays a row to swipe. ---- */
  const roll = $('[data-marquee]');
  if (roll && !reduce) {
    const row = roll.querySelector('ul'), own = [...row.children];
    let wide = 0;
    const fill = () => {
      if (innerWidth === wide) return;
      wide = innerWidth;
      roll.classList.remove('is-rolling');
      row.querySelectorAll('[data-copy]').forEach(n => n.remove());
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const one = own[own.length - 1].getBoundingClientRect().right - own[0].getBoundingClientRect().left + gap;
      const sets = Math.max(2, Math.ceil(innerWidth / one) + 1);
      for (let k = 1; k < sets; k++) own.forEach(li => { const c = li.cloneNode(true); c.dataset.copy = ''; c.setAttribute('aria-hidden', 'true'); row.append(c); });
      row.style.setProperty('--shift', -one + 'px');
      row.style.setProperty('--roll', Math.round(one / 38) + 's');
      roll.classList.add('is-rolling');
    };
    fill();
    let wait = 0;
    addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(fill, 200); });
  }

  /* ---- newsletter: TODO — not connected to a list yet (see review.md) ---- */
  const news = $('#news');
  if (news) news.addEventListener('submit', e => {
    e.preventDefault();
    const ok = news.email.checkValidity();
    $('.news__msg', news).textContent = ok ? 'The sign-up is not connected yet.' : 'Enter an email address.';
  });

  /* ---- cookies: Google Analytics loads only after a yes, and only on laaslocks.com ---- */
  const consent = $('#consent'), GA = 'G-NGTYFRNT34';
  const loadGA = () => {
    if (location.hostname !== 'laaslocks.com' || window.gtag) return;
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date()); gtag('config', GA);
    const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA; document.head.append(s);
  };
  const consentH = () => document.documentElement.style.setProperty('--consent-h', consent.hidden ? '0px' : consent.offsetHeight + 'px');
  if (consent) {
    const saved = store.get('laas-consent', null);
    if (saved && Date.now() - saved.t < 365 * 864e5) { if (saved.yes) loadGA(); } else consent.hidden = false;
    consentH(); addEventListener('resize', consentH);
    $$('[data-consent]', consent).forEach(b => b.addEventListener('click', () => {
      const yes = b.dataset.consent === 'yes';
      store.set('laas-consent', { yes, t: Date.now() }); consent.hidden = true; consentH(); if (yes) loadGA();
    }));
    $$('[data-consent-open]').forEach(b => b.addEventListener('click', () => { consent.hidden = false; consentH(); $('button', consent).focus(); }));
  }
})();
