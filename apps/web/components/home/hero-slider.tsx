"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { buttonVariants } from "@/components/ui/button";
import type { HeroSlide } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 6000;
const TRANSITION_MS = 500;
const SWIPE_RATIO = 0.15;
const DRAG_START_PX = 8;

type Frame = { slide: HeroSlide; key: string; number: number };
type PointerState = { id: number; x: number; y: number; dragging: boolean };

function buildFrames(slides: HeroSlide[]): Frame[] {
  const frames = slides.map((slide, index) => ({ slide, key: slide.id, number: index + 1 }));
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (frames.length < 2 || !first || !last) return frames;
  return [{ ...last, key: `${last.key}-head` }, ...frames, { ...first, key: `${first.key}-tail` }];
}

const controlClass =
  "flex size-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/30 focus-visible:outline-white";

export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const text = copy.home.slider;
  const total = slides.length;
  const looped = total > 1;
  const frames = buildFrames(slides);
  const [position, setPosition] = useState(looped ? 1 : 0);
  const [animate, setAnimate] = useState(true);
  const [drag, setDrag] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const viewport = useRef<HTMLDivElement>(null);
  const pointer = useRef<PointerState | null>(null);
  const suppressClick = useRef(false);
  const active = looped ? (position - 1 + total) % total : 0;
  const playing = looped && !reducedMotion && !hovered && !focused && !touching && pageVisible;

  const step = useCallback(
    (delta: 1 | -1) => {
      if (!looped) return;
      setAnimate(!reducedMotion);
      setPosition((current) => {
        const next = current + delta;
        if (reducedMotion) return ((next - 1 + total) % total) + 1;
        return Math.min(Math.max(next, 0), total + 1);
      });
    },
    [looped, reducedMotion, total],
  );

  const goTo = useCallback(
    (index: number) => {
      setAnimate(!reducedMotion);
      setPosition(index + 1);
    },
    [reducedMotion],
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    const onVisibility = () => setPageVisible(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      query.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!looped || (position !== 0 && position !== total + 1)) return;
    const timer = window.setTimeout(() => {
      setAnimate(false);
      setPosition(position === 0 ? total : 1);
    }, TRANSITION_MS + 50);
    return () => window.clearTimeout(timer);
  }, [looped, position, total]);

  useEffect(() => {
    if (animate) return;
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setAnimate(true));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [animate]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (active === total - 1) step(1);
      else goTo(active + 1);
    }, INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [playing, active, total, step, goTo]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false;
    if (!looped || event.pointerType === "mouse") return;
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    setTouching(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = pointer.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.dragging) {
      if (Math.abs(dx) < DRAG_START_PX && Math.abs(dy) < DRAG_START_PX) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        pointer.current = null;
        setTouching(false);
        return;
      }
      state.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setAnimate(false);
    }
    setDrag(dx);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const state = pointer.current;
    if (!state || state.id !== event.pointerId) return;
    pointer.current = null;
    setTouching(false);
    if (!state.dragging) return;
    suppressClick.current = true;
    const dx = event.clientX - state.x;
    const width = viewport.current?.clientWidth ?? 1;
    setDrag(0);
    if (dx <= -width * SWIPE_RATIO) step(1);
    else if (dx >= width * SWIPE_RATIO) step(-1);
    else setAnimate(!reducedMotion);
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
  }

  function onFocus(event: FocusEvent<HTMLElement>) {
    if (event.target.matches(":focus-visible")) setFocused(true);
  }

  function onBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label={text.label}
      data-hero-slider=""
      className="relative isolate overflow-hidden bg-hero-overlay text-white"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setHovered(false);
      }}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={looped ? onKeyDown : undefined}
    >
      <div
        ref={viewport}
        className="touch-pan-y overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        <div
          data-hero-track=""
          aria-live={playing ? "off" : "polite"}
          className="flex"
          style={{
            transform: `translate3d(calc(${-position * 100}% + ${drag}px), 0, 0)`,
            transition: animate ? `transform ${TRANSITION_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)` : "none",
          }}
        >
          {frames.map((frame, index) => {
            const current = index === position;
            const { slide } = frame;
            return (
              <fieldset
                key={frame.key}
                aria-roledescription="slide"
                aria-label={text.slide(frame.number, total)}
                aria-hidden={current ? undefined : true}
                inert={!current}
                className="relative m-0 h-[26rem] w-full min-w-0 shrink-0 border-0 p-0 sm:h-[28rem] lg:h-[32rem]"
              >
                <img
                  src={slide.image.large}
                  srcSet={`${slide.image.medium} 800w, ${slide.image.large} 1600w`}
                  sizes="100vw"
                  alt=""
                  draggable={false}
                  loading={frame.number === 1 && current ? "eager" : "lazy"}
                  fetchPriority={frame.number === 1 && current ? "high" : "auto"}
                  decoding="async"
                  className="absolute inset-0 size-full select-none object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-hero-overlay/90 via-hero-overlay/75 to-hero-overlay/55 sm:bg-linear-to-r sm:from-hero-overlay/90 sm:via-hero-overlay/65 sm:to-hero-overlay/15"
                />
                <div className="relative mx-auto flex h-full max-w-6xl flex-col items-start justify-center px-4 py-16">
                  <div className="max-w-xl">
                    <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">
                      {slide.heading}
                    </h2>
                    {slide.body ? (
                      <p className="mt-3 text-pretty text-base text-white/85 sm:mt-4 sm:text-lg">
                        {slide.body}
                      </p>
                    ) : null}
                    {slide.button_label && slide.button_href ? (
                      <Link
                        href={slide.button_href}
                        draggable={false}
                        className={cn(
                          buttonVariants({ size: "lg" }),
                          "mt-6 bg-white text-hero-overlay hover:bg-white/90 focus-visible:outline-white",
                        )}
                      >
                        {slide.button_label}
                      </Link>
                    ) : null}
                  </div>
                </div>
              </fieldset>
            );
          })}
        </div>
      </div>
      {looped ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pb-5">
            <div className="pointer-events-auto -ml-1 flex items-center">
              {slides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={text.goTo(index + 1)}
                  aria-current={index === active ? "true" : undefined}
                  onClick={() => goTo(index)}
                  className="group flex h-8 items-center px-1 focus-visible:outline-white"
                >
                  <span
                    className={cn(
                      "block h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                      index === active ? "w-6 bg-white" : "w-1.5 bg-white/50 group-hover:bg-white/80",
                    )}
                  />
                </button>
              ))}
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                aria-label={text.previous}
                onClick={() => step(-1)}
                className={controlClass}
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </button>
              <button type="button" aria-label={text.next} onClick={() => step(1)} className={controlClass}>
                <ChevronRight aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
