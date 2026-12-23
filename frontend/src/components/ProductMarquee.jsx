import { useEffect, useRef } from 'react';
import { useProductsQuery } from '../app/api';
import { Reveal } from './motion';
import ProductCard, { ProductCardSkeleton } from './ProductCard';
import { SectionHeader } from './ui';

const SPEED = 45; // px per second
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const mod = (n, m) => ((n % m) + m) % m;

/**
 * Drives the endless row. The movement is one looping transform animation played by the browser's
 * compositor: scrolling the row from JavaScript stutters on iPhone, where scroll positions are whole
 * pixels and every browser is WebKit. Swipes, wheel, arrows and focus move the animation's own clock,
 * so there is a single source of position. Returns { shift, destroy }.
 */
function createMarquee(view, belt, copies, direction) {
  const sign = direction === 'right' ? -1 : 1; // +1: the clock advances as photos travel left
  const loopWidth = () => belt.offsetWidth / copies;
  let loop = loopWidth();
  const hold = new Set(['offscreen']); // reasons to stand still
  let frame = 0;
  let resumeTimer = 0;

  // In % of the belt, so the loop stays exact at any width or zoom level.
  const frames = [{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(${-100 / copies}%, 0, 0)` }];
  const duration = () => (loop / SPEED) * 1000;
  const animation = belt.animate(sign > 0 ? frames : frames.reverse(), { duration: duration(), iterations: Infinity });
  animation.pause();

  const update = () => (hold.size ? animation.pause() : animation.play());
  const setHold = (reason, on) => {
    if (on) hold.add(reason);
    else hold.delete(reason);
    update();
  };
  /** Moves the content by `px` (positive: towards the next products). */
  const move = (px) => {
    const total = duration();
    animation.currentTime = mod((animation.currentTime || 0) + ((sign * px) / loop) * total, total);
  };
  const stopGlide = () => {
    cancelAnimationFrame(frame);
    hold.delete('glide');
  };
  /** Smooth move over `ms`, slowing down at the end. */
  const shift = (px, ms = 500) => {
    stopGlide();
    setHold('glide', true);
    const begin = performance.now();
    let done = 0;
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - begin) / ms));
      const target = px * (1 - (1 - p) ** 3);
      move(target - done);
      done = target;
      if (p < 1) frame = requestAnimationFrame(tick);
      else setHold('glide', false);
    };
    frame = requestAnimationFrame(tick);
  };

  // Finger: the page keeps vertical swipes (touch-action: pan-y), we get the horizontal ones.
  let drag = null;
  let swallowClick = false;
  const onDown = (e) => {
    swallowClick = false;
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    clearTimeout(resumeTimer);
    stopGlide();
    setHold('touch', true);
    drag = { x: e.clientX, start: e.clientX, time: e.timeStamp, velocity: 0 };
  };
  const onMove = (e) => {
    if (!drag || e.pointerType === 'mouse' || !e.isPrimary) return;
    const dx = drag.x - e.clientX;
    const dt = Math.max(1, e.timeStamp - drag.time);
    drag.velocity = 0.7 * (dx / dt) + 0.3 * drag.velocity;
    drag.x = e.clientX;
    drag.time = e.timeStamp;
    if (Math.abs(e.clientX - drag.start) > 8) swallowClick = true;
    move(dx);
  };
  const onUp = (e) => {
    if (!drag || e.pointerType === 'mouse' || !e.isPrimary) return;
    const { velocity, time } = drag;
    drag = null;
    const flick = e.type === 'pointerup' && e.timeStamp - time < 80 ? velocity * 300 : 0;
    if (Math.abs(flick) > 10) shift(Math.max(-600, Math.min(600, flick)), 900);
    resumeTimer = setTimeout(() => setHold('touch', false), 1200);
  };
  // A swipe that ends on a card must not open the product.
  const onClick = (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const onEnter = (e) => e.pointerType === 'mouse' && setHold('hover', true);
  const onLeave = (e) => e.pointerType === 'mouse' && setHold('hover', false);
  // Trackpad
  const onWheel = (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    stopGlide();
    move(e.deltaX);
    update();
  };
  const onFocus = (e) => {
    if (!e.target.matches(':focus-visible')) return;
    setHold('focus', true);
    onScroll(); // the browser has already scrolled the row to the card
    const box = view.getBoundingClientRect();
    const card = e.target.getBoundingClientRect();
    if (card.left >= box.left && card.right <= box.right) return;
    // Only the first list takes focus: go to a place where that very card is on screen, without looping.
    const position = box.left - belt.getBoundingClientRect().left;
    shift(Math.max(0, position + card.left - box.left - 16) - position, 300);
  };
  const onBlur = () => setHold('focus', false);
  // The browser may scroll the clipped row to show a focused card: the clock is the only position.
  const onScroll = () => { view.scrollLeft = 0; };

  const events = {
    pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp,
    pointerenter: onEnter, pointerleave: onLeave, focusin: onFocus, focusout: onBlur, scroll: onScroll,
  };
  Object.entries(events).forEach(([name, fn]) => view.addEventListener(name, fn));
  view.addEventListener('click', onClick, true);
  view.addEventListener('wheel', onWheel, { passive: false });

  const near = new IntersectionObserver(([entry]) => {
    setHold('offscreen', !entry.isIntersecting);
    // Lazy images do not reliably load when a transform, not a scroll, brings them in.
    if (entry.isIntersecting) belt.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
  }, { rootMargin: '200px 0px' });
  near.observe(view);

  // Card width changes with the screen: same place in the loop, same speed.
  const resize = new ResizeObserver(() => {
    const width = loopWidth();
    if (!width || Math.abs(width - loop) < 0.5) return;
    const progress = mod(animation.currentTime || 0, duration()) / duration();
    loop = width;
    animation.effect.updateTiming({ duration: duration() });
    animation.currentTime = progress * duration();
  });
  resize.observe(belt);

  return {
    shift,
    destroy() {
      stopGlide();
      clearTimeout(resumeTimer);
      near.disconnect();
      resize.disconnect();
      Object.entries(events).forEach(([name, fn]) => view.removeEventListener(name, fn));
      view.removeEventListener('click', onClick, true);
      view.removeEventListener('wheel', onWheel);
      animation.cancel();
    },
  };
}

/**
 * Endless row of products that drifts on its own. `direction`: where the photos travel, right | left.
 * With "reduce motion" on, it is a plain row to swipe.
 */
export default function ProductMarquee({ title, subtitle, params, to, direction = 'left' }) {
  const { data, isLoading } = useProductsQuery(params);
  const products = data?.products || [];
  const count = products.length;
  const view = useRef(null);
  const belt = useRef(null);
  const marquee = useRef(null);
  const still = reducedMotion() || !Element.prototype.animate;
  // Enough repeats to fill a very wide screen beyond the first list.
  const copies = still ? 1 : 1 + Math.ceil(9 / Math.max(count, 1));

  useEffect(() => {
    if (!count || still) return undefined;
    // Repeated cards are for the eye and the pointer only: keyboard and screen readers get one list.
    [...belt.current.children].slice(1).forEach((copy) => copy.querySelectorAll('a, button').forEach((n) => n.setAttribute('tabindex', '-1')));
    marquee.current = createMarquee(view.current, belt.current, copies, direction);
    return () => {
      marquee.current.destroy();
      marquee.current = null;
    };
  }, [count, copies, direction, still]);

  if (!isLoading && !count) return null;

  const step = (dir) => {
    const distance = dir * view.current.clientWidth * 0.8;
    if (marquee.current) marquee.current.shift(distance);
    else view.current.scrollBy({ left: distance });
  };
  const item = 'w-44 shrink-0 sm:w-60 lg:w-72';

  return (
    <section className="mt-14">
      <div className="container-page flex items-end justify-between gap-4">
        <div className="flex-1">
          <SectionHeader title={title} subtitle={subtitle} to={to} />
        </div>
        <div className="mb-6 hidden gap-2 sm:flex">
          <button onClick={() => step(-1)} className="btn-outline h-10 w-10 !p-0" aria-label="Précédent">
            <i className="fa-solid fa-chevron-left" />
          </button>
          <button onClick={() => step(1)} className="btn-outline h-10 w-10 !p-0" aria-label="Suivant">
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
      </div>
      <Reveal>
        <div ref={view} className={`no-scrollbar pb-6 pt-2 ${still ? 'overflow-x-auto' : 'marquee-view overflow-hidden'}`}>
          {isLoading ? (
            <div className="flex gap-4 px-4">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className={item}><ProductCardSkeleton /></div>)}
            </div>
          ) : (
            <div ref={belt} className="flex w-max">
              {Array.from({ length: copies }).map((_, copy) => (
                <div key={copy} className="flex shrink-0 gap-4 pr-4" aria-hidden={copy > 0}>
                  {products.map((p) => (
                    <div key={p._id} className={item}><ProductCard product={p} className="h-full" /></div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </Reveal>
    </section>
  );
}
