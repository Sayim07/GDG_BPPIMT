"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

interface GDGPreloaderProps {
  /** Optional callback fired when the preloader finishes and unmounts */
  onComplete?: () => void;
  /** Total duration in ms before exit starts on initial page load (default: 2800ms) */
  duration?: number;
  /** Minimum duration in ms before exit starts on page transitions (default: 1400ms) */
  routeDuration?: number;
}

const normalizePath = (path: string) =>
  path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;

export default function GDGPreloader({
  onComplete,
  duration = 2800,
  routeDuration = 1400,
}: GDGPreloaderProps) {
  const pathname = usePathname() || "/";
  const [stage, setStage] = useState<"bounce" | "logo" | "exit" | "done">(
    "bounce"
  );
  const [mode, setMode] = useState<"initial" | "route">("initial");
  const [runId, setRunId] = useState(0);

  const prevPathname = useRef(normalizePath(pathname));
  const pendingTargetPathRef = useRef<string | null>(null);
  const minElapsedRef = useRef(false);
  const routeArrivedRef = useRef(true);
  const exitingRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const timersRef = useRef<{
    logo?: ReturnType<typeof setTimeout>;
    exit?: ReturnType<typeof setTimeout>;
    done?: ReturnType<typeof setTimeout>;
    safety?: ReturnType<typeof setTimeout>;
  }>({});

  const clearAllTimers = useCallback(() => {
    const t = timersRef.current;
    if (t.logo) clearTimeout(t.logo);
    if (t.exit) clearTimeout(t.exit);
    if (t.done) clearTimeout(t.done);
    if (t.safety) clearTimeout(t.safety);
    timersRef.current = {};
  }, []);

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    if (timersRef.current.safety) {
      clearTimeout(timersRef.current.safety);
      timersRef.current.safety = undefined;
    }
    if (typeof window !== "undefined") {
      (window as Window & { __gdgPreloaderActive?: boolean }).__gdgPreloaderActive = false;
      window.dispatchEvent(new CustomEvent("gdg-preloader-exit"));
    }
    setStage("exit");
    timersRef.current.done = setTimeout(() => {
      setStage("done");
      pendingTargetPathRef.current = null;
      onCompleteRef.current?.();
    }, 550);
  }, []);

  const scheduleSequence = useCallback(
    (isInitial: boolean, waitForRoutePath: string | null) => {
      clearAllTimers();
      exitingRef.current = false;
      minElapsedRef.current = false;
      pendingTargetPathRef.current = waitForRoutePath;
      routeArrivedRef.current = waitForRoutePath === null;

      if (typeof window !== "undefined") {
        (window as Window & { __gdgPreloaderActive?: boolean }).__gdgPreloaderActive = true;
      }

      if (!isInitial) {
        setMode("route");
        setRunId((id) => id + 1);
        setStage("bounce");
      }

      const logoDelay = isInitial ? 1350 : 480;
      const totalHold = isInitial ? duration : routeDuration;

      timersRef.current.logo = setTimeout(() => {
        setStage("logo");
      }, logoDelay);

      timersRef.current.exit = setTimeout(() => {
        minElapsedRef.current = true;
        if (routeArrivedRef.current) {
          triggerExit();
        }
      }, totalHold);

      if (waitForRoutePath !== null) {
        // Safety fallback in case navigation is interrupted or cancelled
        timersRef.current.safety = setTimeout(() => {
          pendingTargetPathRef.current = null;
          routeArrivedRef.current = true;
          if (minElapsedRef.current) {
            triggerExit();
          }
        }, Math.max(totalHold + 4500, 6000));
      }
    },
    [clearAllTimers, duration, routeDuration, triggerExit]
  );

  // 1. Initial load sequence & cleanup on unmount (StrictMode-safe)
  useEffect(() => {
    prevPathname.current = normalizePath(pathname);
    scheduleSequence(true, null);
    return () => {
      clearAllTimers();
      if (typeof window !== "undefined") {
        (window as Window & { __gdgPreloaderActive?: boolean }).__gdgPreloaderActive = false;
      }
    };
    // Intentionally run once on mount; route changes are handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Intercept internal page link clicks immediately so there is zero flash before server/client transition
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute("download")) return;
      const anchorTarget = anchor.getAttribute("target");
      if (anchorTarget && anchorTarget !== "_self") return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let targetUrl: URL;
      try {
        targetUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (
        targetUrl.origin !== window.location.origin ||
        (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:")
      ) {
        return;
      }

      const nextPath = normalizePath(targetUrl.pathname);
      const currentPath = normalizePath(window.location.pathname);

      // Only show full-page preloader when navigating to a different route
      if (nextPath !== currentPath) {
        scheduleSequence(false, nextPath);
      }
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [scheduleSequence]);

  // 3. Handle route commits (both completing click-initiated loads & browser back/forward navigation)
  useEffect(() => {
    const currentPath = normalizePath(pathname);
    if (prevPathname.current === currentPath) return;
    prevPathname.current = currentPath;

    if (pendingTargetPathRef.current !== null) {
      if (pendingTargetPathRef.current === currentPath) {
        pendingTargetPathRef.current = null;
        routeArrivedRef.current = true;
        if (minElapsedRef.current) {
          triggerExit();
        }
      }
      return;
    }

    // Browser back/forward or programmatic router.push without an <a> click
    scheduleSequence(false, null);
  }, [pathname, scheduleSequence, triggerExit]);

  if (stage === "done") return null;

  return (
    <div
      key={runId}
      role="status"
      aria-label="Loading Google Developer Groups On Campus BPPIMT"
      className={`gdg-preloader-root ${
        mode === "route" ? "gdg-preloader-route" : ""
      } fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none touch-none overflow-hidden transition-all duration-500 ease-in-out ${
        stage === "exit"
          ? "opacity-0 scale-105 pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      <style>{`
        .gdg-preloader-root {
          --gdg-bg: #ffffff;
          --gdg-text-primary: #171717;
          --gdg-text-secondary: #5f6368;
          --gdg-seg-stroke: #171717;
          --gdg-outer-stroke: #737373;
          --gdg-glow: rgba(66, 133, 244, 0.08);
          background-color: var(--gdg-bg);
          color: var(--gdg-text-primary);
        }

        @media (prefers-color-scheme: dark) {
          .gdg-preloader-root {
            --gdg-bg: #0a0a0a;
            --gdg-text-primary: #f8f9fa;
            --gdg-text-secondary: #9aa0a6;
            --gdg-seg-stroke: #171717;
            --gdg-outer-stroke: #a3a3a3;
            --gdg-glow: rgba(66, 133, 244, 0.14);
          }
        }

        html.dark .gdg-preloader-root,
        .dark .gdg-preloader-root {
          --gdg-bg: #0a0a0a;
          --gdg-text-primary: #f8f9fa;
          --gdg-text-secondary: #9aa0a6;
          --gdg-seg-stroke: #171717;
          --gdg-outer-stroke: #a3a3a3;
          --gdg-glow: rgba(66, 133, 244, 0.14);
        }

        html.light .gdg-preloader-root,
        .light .gdg-preloader-root {
          --gdg-bg: #ffffff;
          --gdg-text-primary: #171717;
          --gdg-text-secondary: #5f6368;
          --gdg-seg-stroke: #171717;
          --gdg-outer-stroke: #737373;
          --gdg-glow: rgba(66, 133, 244, 0.08);
        }

        /* Scaled down dot animation distance */
        @keyframes gdgDotWave {
          0%, 100% {
            transform: translateY(0px) scaleY(1) scaleX(1);
          }
          35% {
            transform: translateY(-14px) scaleY(1.08) scaleX(0.94);
          }
          70% {
            transform: translateY(4px) scaleY(0.92) scaleX(1.06);
          }
        }

        @keyframes gdgOutlineDraw {
          0% {
            stroke-dashoffset: 900;
            opacity: 0;
          }
          30% {
            opacity: 1;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }

        .gdg-dot {
          width: 12px;
          height: 12px;
          border-radius: 9999px;
          animation: gdgDotWave 0.72s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
          will-change: transform, opacity;
        }

        /* Slightly larger dots for desktop */
        @media (min-width: 640px) {
          .gdg-dot {
            width: 16px;
            height: 16px;
          }
        }

        .gdg-seg {
          transform-box: fill-box;
          transform-origin: center;
          transition: transform 0.65s cubic-bezier(0.34, 1.56, 0.64, 1),
                      opacity 0.4s ease-out;
        }

        .gdg-preloader-route .gdg-seg {
          transition-duration: 0.45s, 0.3s;
        }

        .gdg-outline-active {
          stroke-dasharray: 900;
          animation: gdgOutlineDraw 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.15s forwards;
        }

        .gdg-preloader-route .gdg-outline-active {
          animation-duration: 0.6s;
          animation-delay: 0.08s;
        }
      `}</style>

      {/* Subtle Ambient Background Glow (Scaled down) */}
      <div
        className="pointer-events-none absolute h-56 w-56 sm:h-72 sm:w-72 rounded-full blur-3xl transition-opacity duration-700"
        style={{
          background:
            "radial-gradient(circle, var(--gdg-glow) 0%, transparent 70%)",
          opacity: stage === "logo" ? 1 : 0.4,
        }}
      />

      {/* Center Stage Container */}
      <div className="relative flex flex-col items-center justify-center px-6">
        {/* Shrunk Logo Container: Mobile (h-20 w-40), Desktop (h-28 w-52) */}
        <div className="relative flex h-20 w-40 items-center justify-center sm:h-28 sm:w-52">
          {/* STAGE 1: Bouncing Google Dots */}
          <div
            className={`absolute flex items-center gap-2 sm:gap-3 transition-all duration-300 ease-in-out ${
              stage === "bounce"
                ? "opacity-100 scale-100"
                : "opacity-0 scale-50 pointer-events-none"
            }`}
          >
            <span
              className="gdg-dot"
              style={{ backgroundColor: "#4285F4", animationDelay: "0ms" }}
            />
            <span
              className="gdg-dot"
              style={{ backgroundColor: "#EA4335", animationDelay: "120ms" }}
            />
            <span
              className="gdg-dot"
              style={{ backgroundColor: "#FBBC04", animationDelay: "240ms" }}
            />
            <span
              className="gdg-dot"
              style={{ backgroundColor: "#34A853", animationDelay: "360ms" }}
            />
          </div>

          {/* STAGE 2: Custom GDG SVG Logo — crisp vector capsules with dark border */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="4 2 232 136"
            preserveAspectRatio="xMidYMid meet"
            className={`h-full w-full overflow-visible transition-opacity duration-300 ${
              stage === "bounce" ? "opacity-0" : "opacity-100"
            }`}
          >
            <title>Google Developer Groups Logo</title>
            <desc>
              Four smooth interlocking colored capsules in red, blue, yellow, and
              green.
            </desc>

            {/* Red Segment (Top-Left, behind Blue) */}
            <g
              className="gdg-seg"
              style={{
                opacity: stage === "bounce" ? 0 : 1,
                transform:
                  stage === "bounce"
                    ? "translate(-16px, -14px) scale(0.35)"
                    : "translate(0px, 0px) scale(1)",
                transitionDelay: "0ms",
              }}
            >
              <rect
                x="10"
                y="30"
                width="104"
                height="42"
                rx="21"
                transform="rotate(-36 62 51)"
                fill="#EA4335"
                stroke="#171717"
                strokeWidth="5.5"
                strokeLinejoin="round"
              />
            </g>

            {/* Blue Segment (Bottom-Left, in front of Red) */}
            <g
              className="gdg-seg"
              style={{
                opacity: stage === "bounce" ? 0 : 1,
                transform:
                  stage === "bounce"
                    ? "translate(-16px, 14px) scale(0.35)"
                    : "translate(0px, 0px) scale(1)",
                transitionDelay: "70ms",
              }}
            >
              <rect
                x="10"
                y="68"
                width="104"
                height="42"
                rx="21"
                transform="rotate(36 62 89)"
                fill="#4285F4"
                stroke="#171717"
                strokeWidth="5.5"
                strokeLinejoin="round"
              />
            </g>

            {/* Yellow Segment (Bottom-Right, behind Green) */}
            <g
              className="gdg-seg"
              style={{
                opacity: stage === "bounce" ? 0 : 1,
                transform:
                  stage === "bounce"
                    ? "translate(16px, 14px) scale(0.35)"
                    : "translate(0px, 0px) scale(1)",
                transitionDelay: "210ms",
              }}
            >
              <rect
                x="126"
                y="68"
                width="104"
                height="42"
                rx="21"
                transform="rotate(-36 178 89)"
                fill="#FBBC04"
                stroke="#171717"
                strokeWidth="5.5"
                strokeLinejoin="round"
              />
            </g>

            {/* Green Segment (Top-Right, in front of Yellow) */}
            <g
              className="gdg-seg"
              style={{
                opacity: stage === "bounce" ? 0 : 1,
                transform:
                  stage === "bounce"
                    ? "translate(16px, -14px) scale(0.35)"
                    : "translate(0px, 0px) scale(1)",
                transitionDelay: "140ms",
              }}
            >
              <rect
                x="126"
                y="30"
                width="104"
                height="42"
                rx="21"
                transform="rotate(36 178 51)"
                fill="#34A853"
                stroke="#171717"
                strokeWidth="5.5"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>

        {/* Scaled Typography Reveal */}
        <div
          className={`mt-2 flex flex-col items-center text-center transition-all duration-500 ease-out ${
            stage !== "bounce"
              ? "translate-y-0 opacity-100"
              : "translate-y-4 opacity-0"
          }`}
          style={{ transitionDelay: "180ms" }}
        >
          <h1
            className="text-base font-bold tracking-tight sm:text-xl"
            style={{ color: "var(--gdg-text-primary)" }}
          >
            Google Developer Groups
          </h1>

          <div className="mt-1 flex items-center gap-1.5 text-[10px] font-medium tracking-wider uppercase sm:text-xs">
            <span className="text-[#4285F4] font-semibold">ON CAMPUS</span>
            <span
              className="h-1 w-1 rounded-full"
              style={{ backgroundColor: "var(--gdg-text-secondary)" }}
            />
            <span style={{ color: "var(--gdg-text-secondary)" }} className="hidden sm:inline">
              B. P. Poddar Institute of Management & Technology
            </span>
            <span className="sm:hidden" style={{ color: "var(--gdg-text-secondary)" }}>
              BPPIMT
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}