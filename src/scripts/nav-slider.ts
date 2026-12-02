/**
 * The header's slider (Daniel, 1 Dec 2026): the "Liquid Glass Tab Bar" React component he
 * sent, ported to this site's plain TypeScript. It replaces the water drop (liquid-nav.ts,
 * kept in the repo but no longer loaded).
 *
 * One lens marks the current link. Under it the link is drawn again in electric blue; the
 * ink copy beneath is cut away to the lens's exact outline, so the two never overlap. Press
 * and the lens lifts into glass (larger, magnifying what is under it); drag and it follows
 * the pointer on a spring, stretching with speed and rubber-banding at the ends; let go and
 * it settles on the nearest link and goes there. A tap flies the lens to the tapped link.
 *
 * Changes for SGI, beyond the port:
 *  - The links keep their own widths (the original has equal slots), so the lens's width
 *    eases to the link it is nearest.
 *  - The links stay ordinary links and buttons: a tap is their own click, the keyboard is
 *    untouched, and the lens is decoration (aria-hidden, inert).
 *  - What it marks is unchanged from the water drop: the "Our businesses" fold-out while
 *    open, a clicked link until the page arrives, otherwise the section being read; where
 *    no link applies (the hero, the booking band) the lens fades away.
 *  - Phones get the same lens on a tab bar at the foot of the screen (Daniel, 1 Dec).
 *  - With reduced motion the lens moves at once: no flight, stretch or magnifying.
 */

const rubber = (val: number, min: number, max: number, over = 14) => {
  if (val < min) return min - over * (1 - Math.exp(-(min - val) / 42));
  if (val > max) return max + over * (1 - Math.exp(-(val - max) / 42));
  return val;
};

type Slot = { l: number; t: number; w: number; h: number; cx: number };

/* Two bars carry the slider: the row of links in the desktop header, and on phones a
   tab bar at the foot of the screen (the component's own shape: an icon over a label). */
export function initNavSlider() {
  const row = document.querySelector<HTMLElement>('[data-nav-links]');
  const tabs = document.querySelector<HTMLElement>('[data-tabbar]');
  if (row) initSlider(row, 'navItem');
  if (tabs) initSlider(tabs, 'tabItem');
}

function initSlider(links: HTMLElement, key: 'navItem' | 'tabItem') {
  const items = Array.from(links.querySelectorAll<HTMLElement>(key === 'navItem' ? '[data-nav-item]' : '[data-tab-item]'));
  const trigger = links.querySelector<HTMLElement>('[data-biz-trigger]');
  if (!items.length) return;
  const sections = ['about', 'businesses', 'how-we-work', 'who-we-work-with', 'book', 'faq']
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => Boolean(el));
  const reduceQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- the lens: rest fill, the links again in blue, the glass shell ---- */
  // Astro scopes this component's styles by an attribute; elements made here need it too
  const scope = Array.from(links.attributes).find((a) => a.name.startsWith('data-astro-cid-'))?.name;
  const mk = (cls: string) => {
    const el = document.createElement('div');
    el.className = cls;
    if (scope) el.setAttribute(scope, '');
    return el;
  };
  const blue = links.cloneNode(true) as HTMLElement;
  blue.querySelectorAll('.biz-panel').forEach((el) => el.remove());
  for (const el of [blue, ...Array.from(blue.querySelectorAll<HTMLElement>('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      const n = attr.name;
      if (n === 'id' || n === 'href' || n.startsWith('aria-') || (n.startsWith('data-') && !n.startsWith('data-astro-cid-'))) {
        el.removeAttribute(n);
      }
    }
  }
  blue.classList.add('nav-blue');
  const lens = mk('nav-lens');
  lens.setAttribute('aria-hidden', 'true');
  lens.inert = true;
  const rest = mk('nav-lens-rest');
  const shell = mk('nav-lens-shell');
  shell.append(mk('nav-lens-ring'), mk('nav-lens-chroma'));
  lens.append(rest, blue, shell);
  links.append(lens);
  items.forEach((item) => item.setAttribute('draggable', 'false'));

  /* ---- geometry: each link's box inside the row (offsets, so a pressed scale never skews it) ---- */
  let W = 0;
  let H = 0;
  let slots: Slot[] = [];
  const measure = () => {
    W = links.offsetWidth;
    H = links.offsetHeight;
    slots = items.map((item) => {
      let l = 0;
      let t = 0;
      for (let el: HTMLElement | null = item; el && el !== links; el = el.offsetParent as HTMLElement | null) {
        l += el.offsetLeft;
        t += el.offsetTop;
      }
      return { l, t, w: item.offsetWidth, h: item.offsetHeight, cx: l + item.offsetWidth / 2 };
    });
  };
  const nearest = (x: number) => {
    let best = 0;
    slots.forEach((s, i) => {
      if (Math.abs(s.cx - x) < Math.abs(slots[best]!.cx - x)) best = i;
    });
    return best;
  };

  /* ---- physics (the component's springs) ---- */
  const p = { x: 0, vx: 0, targetX: 0, w: 0, targetW: 0, lift: 0, vLift: 0, targetLift: 0, dragging: false, shown: false };
  let raf = 0;
  let last = 0;
  let settleTimer = 0;

  const hide = () => {
    lens.style.opacity = '0';
    items.forEach((item) => (item.style.clipPath = ''));
  };

  const apply = () => {
    if (!W || !slots.length) return;
    if (!p.shown) return hide();
    const reduce = reduceQ.matches;
    const over = Math.max(0, Math.min(1.18, p.lift));
    const lift = Math.max(0, Math.min(1, p.lift));
    const restH = slots[0]!.h;
    const vel = reduce ? 0 : Math.min(1, Math.abs(p.vx) / 1150);
    const w = (p.w + 20 * over) * (1 + vel * 0.28 * lift);
    const h = Math.max(restH, (restH + 14 * over) * (1 - vel * 0.14 * lift));
    const bx = p.x - w / 2;
    const by = H / 2 - h / 2;

    lens.style.opacity = '1';
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;
    lens.style.setProperty('--lift', lift.toFixed(3));
    rest.style.opacity = Math.max(0, 1 - lift * 1.9).toFixed(3);
    shell.style.opacity = Math.min(1, lift * 1.25).toFixed(3);

    // The blue copy, magnified about the lens's centre while lifted
    const mag = reduce ? 1 : 1 + 0.14 * lift;
    blue.style.width = `${W}px`;
    blue.style.height = `${H}px`;
    blue.style.transform = `translate3d(${(w / 2 - p.x * mag).toFixed(2)}px, ${(h / 2 - (H / 2) * mag).toFixed(2)}px, 0) scale(${mag.toFixed(4)})`;

    // The ink copy, cut away to the lens's outline (each link in its own coordinates, so
    // the fold-out beside the trigger is never clipped)
    const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
    items.forEach((item, i) => {
      const s = slots[i]!;
      if (bx + w < s.l || bx > s.l + s.w) {
        item.style.clipPath = '';
        return;
      }
      const x1 = bx + r - s.l;
      const x2 = Math.max(x1, bx + w - r - s.l);
      const y1 = by - s.t;
      const y2 = y1 + h;
      item.style.clipPath = `path(evenodd, "M -400 -400 H 2400 V 400 H -400 Z M ${x1.toFixed(2)} ${y1.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} H ${x1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z")`;
    });
  };

  const snap = () => {
    p.x = p.targetX;
    p.vx = 0;
    p.w = p.targetW;
  };

  const step = (now: number) => {
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (reduceQ.matches && !p.dragging) {
      snap();
      p.lift = p.targetLift;
      p.vLift = 0;
    } else {
      const k = p.dragging ? 540 : 280;
      const c = p.dragging ? 31 : 20.5;
      p.vx += ((p.targetX - p.x) * k - p.vx * c) * dt;
      p.x += p.vx * dt;
      p.w += (p.targetW - p.w) * (1 - Math.exp(-dt * 16));
      const up = p.targetLift > p.lift;
      p.vLift += ((p.targetLift - p.lift) * (up ? 420 : 280) - p.vLift * (up ? 23 : 22)) * dt;
      p.lift = Math.max(0, p.lift + p.vLift * dt);
    }
    const settled =
      !p.dragging &&
      Math.abs(p.targetX - p.x) < 0.06 &&
      Math.abs(p.vx) < 0.35 &&
      Math.abs(p.targetW - p.w) < 0.1 &&
      Math.abs(p.targetLift - p.lift) < 0.002 &&
      Math.abs(p.vLift) < 0.015;
    if (settled) {
      snap();
      p.lift = p.targetLift;
      p.vLift = 0;
      apply();
      raf = 0;
      return;
    }
    apply();
    raf = requestAnimationFrame(step);
  };
  const run = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  };

  /* ---- what the lens marks: the fold-out while open, a clicked link, else the section read ---- */
  let current: HTMLElement | null = null;
  const aim = (i: number) => {
    const s = slots[i];
    if (!s) return;
    p.targetX = s.cx;
    p.targetW = s.w;
  };
  const setCurrent = (el: HTMLElement | null) => {
    items.forEach((item) => item.toggleAttribute('data-selected', item === el));
    current = el;
    if (p.dragging) return; // a press owns the lens until it lets go
    if (!el) {
      p.shown = false;
      p.targetLift = 0;
      p.lift = 0;
      p.vLift = 0;
      return hide();
    }
    aim(items.indexOf(el));
    if (!p.shown) snap(); // appears on its link; it does not fly in from where it last was
    p.shown = true;
    run();
  };
  let pinned: HTMLElement | null = null;
  let pinUntil = 0;
  let spied: HTMLElement | null = null;
  const choose = () => {
    if (trigger?.getAttribute('aria-expanded') === 'true') return setCurrent(trigger);
    if (pinned && performance.now() < pinUntil) return setCurrent(pinned);
    pinned = null;
    setCurrent(spied);
  };
  const spy = () => {
    const line = window.innerHeight * 0.4;
    let id: string | null = null;
    let top = -Infinity;
    for (const sec of sections) {
      const t = sec.getBoundingClientRect().top;
      if (t <= line && t > top) {
        top = t;
        id = sec.id;
      }
    }
    spied = items.find((item) => item.dataset[key] === id) ?? null;
    // A clicked link holds the lens until the page arrives
    if (pinned && spied === pinned) pinUntil = 0;
    choose();
  };
  let ticking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        spy();
      });
    },
    { passive: true },
  );
  if (trigger) new MutationObserver(choose).observe(trigger, { attributeFilter: ['aria-expanded'] });
  items.forEach((item) =>
    item.addEventListener('click', () => {
      if (g) g.clicked = true;
      if (item === trigger) return;
      pinned = item;
      pinUntil = performance.now() + 1500;
      choose();
    }),
  );

  /* ---- press, drag, release ---- */
  let g: { id: number; downX: number; at: number; dragged: boolean; startX: number; i: number; clicked: boolean } | null = null;
  const land = () => {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      if (p.dragging) return;
      p.targetLift = 0;
      run();
    }, 210);
  };
  const move = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.downX;
    if (!g.dragged) {
      if (Math.abs(dx) <= 4) return;
      g.dragged = true;
      try {
        links.setPointerCapture(g.id);
      } catch {
        /* the pointer is already gone: the document listeners still follow it */
      }
      links.toggleAttribute('data-dragging', true);
    }
    p.targetX = rubber(g.startX + dx, slots[0]!.cx, slots[slots.length - 1]!.cx);
    p.targetW = slots[nearest(p.targetX)]!.w;
    run();
  };
  const end = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.id) return;
    const press = g;
    const { dragged, at } = press;
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', end);
    document.removeEventListener('pointercancel', end);
    links.removeAttribute('data-dragging');
    p.dragging = false;
    window.setTimeout(() => g === press && (g = null), 0);
    if (dragged && e.type === 'pointerup') {
      // A drag ends on the nearest link and goes there; the browser's own click (which
      // lands wherever the pointer happens to be) is swallowed
      const i = nearest(p.targetX + p.vx * 0.03);
      aim(i);
      p.targetLift = 0;
      run();
      const swallow = (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', swallow, { capture: true });
        items[i]!.click();
        choose();
      }, 0);
      return;
    }
    // A tap: the link's own click follows, and the lens stays lifted for its flight
    if (performance.now() - at < 240 && e.type === 'pointerup') land();
    else p.targetLift = 0;
    run();
    // The link under the lens is cut away and cannot take its own click: if none arrived
    // and the press ended where it began, click it here
    const r = links.getBoundingClientRect();
    const s = slots[press.i]!;
    const x = e.clientX - r.left;
    const inside = e.type === 'pointerup' && x >= s.l && x <= s.l + s.w && e.clientY >= r.top && e.clientY <= r.bottom;
    window.setTimeout(() => {
      if (inside && !press.clicked) items[press.i]!.click();
      choose();
    }, 0);
  };
  links.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || g) return;
    // Found by position, not by target: the link under the lens is cut away, so a press
    // on it lands on the row behind
    const el = e.target as Element | null;
    if (!el || el.closest('[data-biz-panel]')) return;
    measure();
    const x = e.clientX - links.getBoundingClientRect().left;
    const i = slots.findIndex((s) => x >= s.l && x <= s.l + s.w);
    if (i < 0) return;
    window.clearTimeout(settleTimer);
    const s = slots[i]!;
    g = { id: e.pointerId, downX: e.clientX, at: performance.now(), dragged: false, startX: s.cx, i, clicked: false };
    p.dragging = true;
    p.targetLift = 1;
    aim(i);
    if (!p.shown) snap();
    p.shown = true;
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
    run();
  });

  /* ---- lifecycle: link widths change once the web fonts load and when the header reflows ---- */
  new ResizeObserver(() => {
    measure();
    if (current && !p.dragging) {
      aim(items.indexOf(current));
      snap();
    }
    apply();
  }).observe(links);
  measure();
  spy();
}
