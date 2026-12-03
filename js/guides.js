/* LAAS · Manual & guides.
   Steps 1 to 4 show one at a time: the numbered headings open them (a rail beside the open step on wide screens, an accordion
   on narrow ones). On wide screens the steps follow each other by themselves until the visitor chooses one.
   One drawing moves at a time. The moving drawings take turns in the order of the page, among those that are on screen and
   in the open step: a step card plays its part-steps once, a looping drawing runs its loop, LAAS's own animation plays
   through; then the next one. The others stand still meanwhile.
   A click on a part-step line gives that card the turn from that line; pointing at a drawing gives it the turn.
   With reduced motion nothing moves or changes by itself: the headings and the lines still work. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = 'IntersectionObserver' in window;
  const still = reduce || !io;
  const wide = matchMedia('(min-width: 900px)');
  const MS = 7000;                                                    // how long one part-step shows
  const items = [];                                                   // every drawing that can move: { el, step, seen, go(), rest() }
  let now = null, clock = 0;                                          // the one that has the turn, and the timer that ends it

  /* the four steps */
  const wiz = document.querySelector('.gwiz');
  const steps = wiz ? [...wiz.querySelectorAll('.gstep')] : [];
  let auto = !still, held = false;                                    // auto: the steps follow each other; held: the visitor is in there
  const stepOf = el => steps.indexOf(el.closest('.gstep'));
  const isOpen = k => k < 0 || steps[k].classList.contains('is-open');
  const ok = it => it.seen && isOpen(it.step);
  const open = k => steps.forEach((s, n) => {
    s.classList.toggle('is-open', n === k);
    s.querySelector('.gstep__tab').setAttribute('aria-expanded', n === k);
  });

  const give = (it, from) => {                                        // it gets the turn (from: the part-step to start on)
    clearTimeout(clock);
    if (now && now !== it) now.rest();
    now = it;
    if (it) clock = setTimeout(pass, it.go(from));
  };
  const pass = () => {                                                // on to the next drawing, in page order
    if (now && now.step >= 0 && auto && !held && wide.matches) {      // the open step is through: the next step opens
      const k = items.indexOf(now);
      if (!items.some((it, n) => n > k && it.step === now.step)) open((now.step + 1) % steps.length);
    }
    const can = items.filter(ok), k = items.indexOf(now);
    give(can.find(it => items.indexOf(it) > k) || can[0] || null);
  };

  if (wiz) {
    steps.forEach((s, k) => s.querySelector('.gstep__tab').addEventListener('click', () => {
      auto = false;
      open(k);
      if (!wide.matches && s.getBoundingClientRect().top < 0) s.scrollIntoView();   // the step above closed and this one slid away
      const it = items.find(i => i.step === k);
      if (it) give(it);
    }));
    wiz.addEventListener('pointerenter', () => { held = true; });
    wiz.addEventListener('pointerleave', () => { held = false; });
    wiz.addEventListener('focusin', () => { held = true; });
    wiz.addEventListener('focusout', () => { held = false; });
    const at = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    const first = at ? stepOf(at) : -1;
    if (first >= 0) auto = false;
    open(Math.max(0, first));
    wiz.classList.add('is-ready');
  }

  /* step cards: a few scenes and as many part-step lines */
  document.querySelectorAll('[data-steps]').forEach(card => {
    const scenes = [...card.querySelectorAll('[data-scene]')], lines = [...card.querySelectorAll('[data-step]')];
    if (!scenes.length || scenes.length !== lines.length) return;
    card.style.setProperty('--step-ms', MS + 'ms'); card.classList.add('is-ready');
    let i = 0, timer = 0;
    const show = k => {
      i = (k + scenes.length) % scenes.length;
      scenes.forEach((s, n) => s.classList.toggle('is-on', n === i));
      lines.forEach((b, n) => { b.classList.remove('is-on'); b.setAttribute('aria-current', n === i ? 'step' : 'false'); });
      void card.offsetWidth;                                          // lets the progress line start again from zero
      lines[i].classList.add('is-on');
    };
    const it = {
      el: card.querySelector('.gstage') || card, step: stepOf(card), seen: false,
      go(from = 0) {
        clearInterval(timer);
        card.classList.remove('is-rest'); card.classList.add('is-running');
        show(from);
        timer = setInterval(() => show(i + 1), MS);
        return MS * (scenes.length - from);
      },
      rest() { clearInterval(timer); card.classList.remove('is-running'); card.classList.add('is-rest'); show(0); }
    };
    lines.forEach((b, n) => b.addEventListener('click', () => { auto = false; if (still) show(n); else give(it, n); }));
    show(0);
    if (!still) { card.classList.add('is-rest'); items.push(it); }
  });

  /* drawings that loop: data-ms is how long a turn lasts */
  document.querySelectorAll('.gfx[data-loop]').forEach(g => {
    g.classList.add('is-still');
    if (still) return;
    items.push({
      el: g, step: stepOf(g), seen: false,
      go() { g.classList.remove('is-still'); g.classList.add('is-on'); return +g.dataset.ms || 5000; },
      rest() { g.classList.remove('is-on'); g.classList.add('is-still'); }
    });
  });

  /* step pictures that play one after another (the video page): each picture shows for SLIDE ms during the card's turn */
  const SLIDE = 2600;
  document.querySelectorAll('[data-slides]').forEach(box => {
    const pics = [...box.children];
    let i = 0, timer = 0;
    const show = k => { i = k % pics.length; pics.forEach((p, n) => p.classList.toggle('is-on', n === i)); };
    show(0);
    if (still) return;
    items.push({
      el: box, step: stepOf(box), seen: false,
      go() { clearInterval(timer); show(0); timer = setInterval(() => show(i + 1), SLIDE); return SLIDE * pics.length; },
      rest() { clearInterval(timer); show(0); }
    });
  });

  /* LAAS's own drawn animations: the ones from the app that today's help pages show (img/guides/<name>.json, in their own
     colours, which are the brand guide's illustration colours). The player (js/vendor/lottie-light.min.js) and the file are
     fetched when the page has loaded and the box comes near the screen. data-box is the part of the animation's own canvas to show; data-still is
     the frame it stands on while it waits for its turn. */
  let player;
  const load = () => player || (player = new Promise((yes, no) => {
    const s = document.createElement('script');
    s.src = 'js/vendor/lottie-light.min.js'; s.onload = () => yes(window.lottie); s.onerror = no;
    document.head.append(s);
  }));
  document.querySelectorAll('[data-lottie]').forEach(box => {
    let anim, ready = false, live = false;
    const frame = +box.dataset.still || 0;
    const start = async () => {
      try {
        const [lottie, data] = await Promise.all([load(), fetch('img/guides/' + box.dataset.lottie + '.json').then(r => r.json())]);
        const set = { preserveAspectRatio: 'xMidYMid meet' };
        if (box.dataset.box) set.viewBoxSize = box.dataset.box;
        anim = lottie.loadAnimation({ container: box, renderer: 'svg', loop: true, autoplay: false, animationData: data, rendererSettings: set });
        anim.addEventListener('DOMLoaded', () => {
          ready = true; box.classList.add('is-ready');
          if (live) anim.goToAndPlay(0, true); else anim.goToAndStop(frame, true);
        });
      } catch (e) { box.classList.add('is-off'); }
    };
    const arm = () => new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); start(); } }, { rootMargin: '160px 0px' }).observe(box);
    if (!io) start();
    else if (document.readyState === 'complete') arm();               // never while the page itself is still loading
    else addEventListener('load', arm, { once: true });
    if (still) return;
    items.push({
      el: box, step: stepOf(box), seen: false,
      go() { if (ready && !live) anim.goToAndPlay(0, true); live = true; return +box.dataset.ms || 8000; },
      rest() { live = false; if (ready) anim.goToAndStop(frame, true); }
    });
  });

  if (!items.length) return;
  items.sort((a, b) => a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  const byEl = new Map(items.map(it => [it.el, it]));
  const watch = new IntersectionObserver(es => {
    es.forEach(e => { byEl.get(e.target).seen = e.isIntersecting && e.intersectionRatio >= 0.6; });
    if (!now || !ok(now)) pass();                                     // the one with the turn left the screen, or nothing had it
  }, { threshold: [0, 0.6] });
  items.forEach(it => watch.observe(it.el));
  if (matchMedia('(hover: hover)').matches) items.forEach(it => {
    (it.el.closest('.gchoice, .gcard') || it.el).addEventListener('pointerenter', () => { if (ok(it) && it !== now) give(it); });
  });
})();
