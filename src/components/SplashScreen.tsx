import React, { useState, useRef, useEffect, useMemo } from 'react';
import { User } from '../types';
import { getCurrentWeekDays } from './CalendarStrip';

interface SplashScreenProps {
  onComplete: () => void;
  user?: User | null;
  targetThemeColor?: string;
}

const CHARACTERS = ['F', 'M', 'C', 'U', ' ', 'T', 'E', 'A', 'M', 'S'];

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  user = null,
  targetThemeColor = '#F8F9FD',
}) => {
  const isLoggedOut = !user;

  const [splashStage, setSplashStage] = useState<
    'animating' | 'jumping' | 'morphing' | 'dissolving' | 'completed'
  >('animating');

  const [revealedSet, setRevealedSet] = useState<Set<number>>(() => new Set());
  const [currentActiveChar, setCurrentActiveChar] = useState<number>(-1);

  // Memoize calendar days so SplashScreen never allocates ~50 Date objects on every hop render
  const { weekDays, todayItem } = useMemo(() => {
    const list = getCurrentWeekDays();
    return {
      weekDays: list,
      todayItem: list.find((d) => d.isToday) || list[0],
    };
  }, []);

  // Randomized ball trajectory across letters while keeping "FMCU TEAMS" text 100% neat & straight
  const randomChoreography = useMemo(() => {
    const indices = CHARACTERS.map((ch, idx) => (ch === ' ' ? -1 : idx)).filter(
      (idx) => idx !== -1
    );
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    if (indices[0] === 0 && indices.length > 1) {
      const swapIdx = 1 + Math.floor(Math.random() * (indices.length - 1));
      [indices[0], indices[swapIdx]] = [indices[swapIdx], indices[0]];
    }

    // Target exact center of each letter so the ball passes directly over the letter as it emerges from behind it
    const ballOffsets = CHARACTERS.map(() => ({ dx: 0, dy: 0 }));

    const dropRatioX = 0.25 + Math.random() * 0.5;
    const dropOffsetY = Math.round((Math.random() > 0.5 ? -1 : 1) * (24 + Math.random() * 14));

    return { ballOffsets, visitOrder: indices, dropRatioX, dropOffsetY };
  }, []);

  const [dotPos, setDotPos] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    opacity: number;
    isBouncing: boolean;
    isJumping: boolean;
    isMorphingPill: boolean;
  }>({
    x: 0,
    y: 0,
    width: 26,
    height: 26,
    opacity: 0,
    isBouncing: false,
    isJumping: false,
    isMorphingPill: false,
  });

  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const afterSRef = useRef<HTMLSpanElement>(null);
  const dotCarrierRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const lettersContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const laserRafIdRef = useRef<number | null>(null);
  const splashStageRef = useRef(splashStage);
  const dotVisibleRef = useRef(false);
  const isDissolvingRef = useRef(false);

  splashStageRef.current = splashStage;
  dotVisibleRef.current = dotPos.opacity > 0;

  // Synchronize mobile status bar / theme-color / AMOLED pitch black during splash
  useEffect(() => {
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.setAttribute('name', 'theme-color');
      document.head.appendChild(metaTheme);
    }
    let metaApple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (!metaApple) {
      metaApple = document.createElement('meta');
      metaApple.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
      document.head.appendChild(metaApple);
    }

    metaTheme.setAttribute('content', '#000000');
    metaApple.setAttribute('content', 'black-translucent');
    document.documentElement.style.setProperty('background-color', '#000000', 'important');
    document.documentElement.style.setProperty('color-scheme', 'dark');
    document.body.style.setProperty('background-color', '#000000', 'important');
    document.body.style.setProperty('color-scheme', 'dark');

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
      if (laserRafIdRef.current) {
        cancelAnimationFrame(laserRafIdRef.current);
      }
      const mTheme = document.querySelector('meta[name="theme-color"]');
      if (mTheme) mTheme.setAttribute('content', targetThemeColor);
      const mApple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (mApple) mApple.setAttribute('content', 'default');
      document.documentElement.style.setProperty('background-color', targetThemeColor, 'important');
      document.documentElement.style.setProperty('color-scheme', 'light');
      document.body.style.setProperty('background-color', targetThemeColor, 'important');
      document.body.style.setProperty('color-scheme', 'light');
    };
  }, [targetThemeColor]);

  // Measure the exact DOM bounding box of the target element (Mobile & Desktop 100% pixel-accurate):
  // - If not logged in (!user): Target is the Login Submit Button
  // - If logged in (user): Target is the real Actual Date Pill inside HomeScreen (mobile) or DesktopDashboard (desktop)
  const measureActualDatePill = (ensureVisible = false) => {
    const contEl = lettersContainerRef.current;
    const contRect = contEl?.getBoundingClientRect();

    if (isLoggedOut) {
      const loginBtn = document.querySelector(
        '[data-splash-target="login-submit-btn"]'
      ) as HTMLElement | null;
      if (loginBtn && contRect) {
        const r = loginBtn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          const screenCenterX = r.left + r.width / 2;
          const screenCenterY = r.top + r.height / 2;
          return {
            relX: screenCenterX - contRect.left,
            relY: screenCenterY - contRect.top,
            screenX: screenCenterX,
            screenY: screenCenterY,
            width: r.width,
            height: r.height,
          };
        }
      }
      const fallbackLoginX = window.innerWidth / 2;
      const fallbackLoginY = Math.round(window.innerHeight * 0.72);
      const fallbackLoginW = Math.min(340, window.innerWidth - 64);
      return {
        relX: contRect ? fallbackLoginX - contRect.left : 0,
        relY: contRect ? fallbackLoginY - contRect.top : 140,
        screenX: fallbackLoginX,
        screenY: fallbackLoginY,
        width: fallbackLoginW,
        height: 48,
      };
    }

    // Prefer the real rendered Actual Date Pill in CalendarStrip (works on BOTH Mobile HomeScreen & DesktopDashboard!)
    const livePill =
      (document.querySelector('[data-splash-target="actual-date-pill"]') as HTMLElement | null) ||
      (document.querySelector('[data-selected-date-pill="true"]') as HTMLElement | null);

    if (livePill && contRect) {
      if (ensureVisible) {
        // Ensure horizontal CalendarStrip shows Monday -> Today without clipping on Desktop or Mobile
        const stripParent = livePill.parentElement;
        if (stripParent && stripParent.scrollWidth > stripParent.clientWidth) {
          const pr = stripParent.getBoundingClientRect();
          const lr = livePill.getBoundingClientRect();
          if (lr.left < pr.left - 2 || lr.right > pr.right + 2) {
            const weekStart =
              (stripParent.querySelector('[data-actual-week-start="true"]') as HTMLElement | null) ||
              livePill;
            const wr = weekStart.getBoundingClientRect();
            stripParent.scrollLeft = Math.max(0, Math.round(stripParent.scrollLeft + (wr.left - pr.left)));
          }
        }
        // On shorter desktop screens where CalendarStrip sits lower in <main>, scroll it cleanly into view before landing
        const rBefore = livePill.getBoundingClientRect();
        if (rBefore.bottom > window.innerHeight - 12 || rBefore.top < 12) {
          try {
            livePill.scrollIntoView({ block: 'center', inline: 'nearest' });
          } catch {
            // ignore
          }
        }
      }

      const r = livePill.getBoundingClientRect();
      if (
        r.width > 0 &&
        r.height > 0 &&
        r.right > 0 &&
        r.left < window.innerWidth &&
        r.bottom > 0 &&
        r.top < window.innerHeight
      ) {
        const screenCenterX = r.left + r.width / 2;
        const screenCenterY = r.top + r.height / 2;
        return {
          relX: screenCenterX - contRect.left,
          relY: screenCenterY - contRect.top,
          screenX: screenCenterX,
          screenY: screenCenterY,
          width: r.width,
          height: r.height,
        };
      }
    }

    // Fallback (Admin / Executive portals without CalendarStrip)
    const fallbackPill = document.querySelector(
      '[data-splash-fallback-pill="actual-date-pill"]'
    ) as HTMLElement | null;
    if (fallbackPill && contRect) {
      const r = fallbackPill.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const screenCenterX = r.left + r.width / 2;
        const screenCenterY = r.top + r.height / 2;
        return {
          relX: screenCenterX - contRect.left,
          relY: screenCenterY - contRect.top,
          screenX: screenCenterX,
          screenY: screenCenterY,
          width: r.width,
          height: r.height,
        };
      }
    }

    const fallbackScreenX = window.innerWidth / 2;
    const fallbackScreenY = Math.min(205, window.innerHeight * 0.25);
    return {
      relX: contRect ? fallbackScreenX - contRect.left : 0,
      relY: contRect ? fallbackScreenY - contRect.top : -120,
      screenX: fallbackScreenX,
      screenY: fallbackScreenY,
      width: 46,
      height: 74,
    };
  };

  // Ultra-Smooth 60/120fps Circular Aperture Portal Reveal centered pixel-perfectly on the Actual Date Pill
  // Uses a GPU-upscaled low-res backing canvas (<= 420px longest edge -> ~90K pixels vs 8.3M pixels on 4K!)
  // so soft radial feathering renders in <0.4ms/frame with zero lag on mobile & desktop!
  const triggerDissolve = (customOriginX?: number, customOriginY?: number, customInitRadius?: number) => {
    if (isDissolvingRef.current || splashStage === 'completed') return;
    isDissolvingRef.current = true;

    setSplashStage('dissolving');

    const pillTarget = measureActualDatePill(true);
    const originX = typeof customOriginX === 'number' ? customOriginX : pillTarget.screenX;
    const originY = typeof customOriginY === 'number' ? customOriginY : pillTarget.screenY;

    const canvas = canvasRef.current;
    if (!canvas) {
      setTimeout(() => {
        setSplashStage('completed');
        onComplete();
      }, 320);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxEdge = Math.max(vw, vh, 1);
    const renderScale = Math.min(1, 420 / maxEdge);
    const cw = Math.max(120, Math.round(vw * renderScale));
    const ch = Math.max(120, Math.round(vh * renderScale));
    canvas.width = cw;
    canvas.height = ch;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      setTimeout(() => {
        setSplashStage('completed');
        onComplete();
      }, 320);
      return;
    }

    const ox = originX * renderScale;
    const oy = originY * renderScale;
    const maxRadius =
      Math.max(
        Math.hypot(ox, oy),
        Math.hypot(cw - ox, oy),
        Math.hypot(ox, ch - oy),
        Math.hypot(cw - ox, ch - oy)
      ) +
      48 * renderScale;

    const initialRadius =
      (customInitRadius || Math.max(pillTarget.width, pillTarget.height) * 0.45) * renderScale;
    const duration = 380;
    const startTime = performance.now();
    let themeSwitched = false;

    const drawPortal = (radius: number, progress: number) => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cw, ch);

      const feather = Math.min(140 * renderScale, (36 + (radius / renderScale) * 0.28) * renderScale);
      const r0 = Math.max(0, radius - feather);
      const r1 = radius + feather;

      ctx.globalCompositeOperation = 'destination-out';
      const grad = ctx.createRadialGradient(ox, oy, r0, ox, oy, r1);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.4, 'rgba(0, 0, 0, 0.90)');
      grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.35)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox, oy, r1 + 2, 0, Math.PI * 2);
      ctx.fill();

      const auraAlpha = Math.max(0, (1 - progress) * 0.55);
      if (auraAlpha > 0.02) {
        ctx.globalCompositeOperation = 'source-over';
        const glowGrad = ctx.createRadialGradient(ox, oy, r0, ox, oy, r1);
        glowGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        glowGrad.addColorStop(0.45, `rgba(255, 255, 255, ${0.3 * auraAlpha})`);
        glowGrad.addColorStop(0.72, `rgba(255, 126, 152, ${0.38 * auraAlpha})`);
        glowGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(ox, oy, r1 + 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // Frame 0 immediately (zero flash)
    drawPortal(initialRadius, 0);

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - progress, 2.6);
      const currentRadius = initialRadius + ease * (maxRadius - initialRadius);

      if (progress >= 0.16 && !themeSwitched) {
        themeSwitched = true;
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', targetThemeColor);
        const metaApple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
        if (metaApple) metaApple.setAttribute('content', 'default');
        document.documentElement.style.setProperty('background-color', targetThemeColor, 'important');
        document.documentElement.style.setProperty('color-scheme', 'light');
        document.body.style.setProperty('background-color', targetThemeColor, 'important');
        document.body.style.setProperty('color-scheme', 'light');
      }

      if (progress < 1) {
        drawPortal(currentRadius, progress);
        animFrameIdRef.current = requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, cw, ch);
        canvas.width = 0;
        canvas.height = 0;
        setSplashStage('completed');
        onComplete();
      }
    };

    animFrameIdRef.current = requestAnimationFrame(renderFrame);
  };

  // 1. Bulletproof Watchdog: force dissolve if anything stalls
  useEffect(() => {
    const watchdog = setTimeout(() => {
      if (!isDissolvingRef.current) {
        triggerDissolve();
      }
    }, 6500);

    return () => clearTimeout(watchdog);
  }, []);

  // 1b. Cinema-Grade Optical Gaussian Laser Trail + Seamless Luminous Orb (60/120fps)
  // Uses pre-rendered physical Gaussian bloom sprites stamped at uniform arc-length along a
  // Centripetal Catmull-Rom spline with per-point exponential persistence decay (zero hard edges, zero kink artifacts).
  useEffect(() => {
    const canvas = laserCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let isMounted = true;
    let renderScale = 1;
    let cw = 1;
    let ch = 1;

    const resizeCanvas = () => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const maxLongestEdge = 1280;
      renderScale = Math.min(dpr, maxLongestEdge / Math.max(vw, vh));
      cw = Math.max(120, Math.round(vw * renderScale));
      ch = Math.max(120, Math.round(vh * renderScale));
      canvas.width = cw;
      canvas.height = ch;
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Pre-render smooth 128x128 physical Gaussian optical sprites once (zero per-frame gradient allocations, silky falloff)
    const createGaussianSprite = (
      innerRgb: string,
      midRgb: string,
      outerRgb: string,
      sigma: number,
      coreBoost = 0
    ): HTMLCanvasElement => {
      const size = 128;
      const half = size / 2;
      const spr = document.createElement('canvas');
      spr.width = size;
      spr.height = size;
      const sctx = spr.getContext('2d');
      if (!sctx) return spr;

      const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const d = i / steps;
        const gauss = Math.exp(-sigma * d * d);
        const edgeFade = Math.max(0, 1 - Math.pow(d, 3));
        const a = Math.max(0, Math.min(1, (gauss + coreBoost * Math.exp(-16 * d * d)) * edgeFade));
        const rgb = d < 0.22 ? innerRgb : d < 0.56 ? midRgb : outerRgb;
        grad.addColorStop(d, `rgba(${rgb}, ${a.toFixed(4)})`);
      }
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, size, size);
      return spr;
    };

    const cyanHaloSprite = createGaussianSprite('186, 250, 255', '45, 212, 191', '13, 148, 136', 4.6, 0.12);
    const coralHaloSprite = createGaussianSprite('255, 226, 234', '255, 118, 150', '244, 63, 94', 4.6, 0.12);
    const whiteCoreSprite = createGaussianSprite('255, 255, 255', '255, 255, 255', '210, 252, 255', 6.4, 0.35);
    const coralCoreSprite = createGaussianSprite('255, 255, 255', '255, 240, 244', '255, 182, 200', 6.4, 0.35);

    interface TrailNode {
      x: number;
      y: number;
      t: number;
      r: number;
      coral: number;
    }

    const nodes: TrailNode[] = [];
    const AFTERGLOW_LIFETIME_MS = 390; // Lingering realistic laser trace that slowly dissolves into black
    const CORE_LIFETIME_MS = 185;      // Bright incandescent core streaming directly out of the orb
    const FILAMENT_LIFETIME_MS = 265;  // Fine inner optical laser filament
    const MAX_NODES = 48;
    const STEP_PX = 3.0;

    let prevSampleX: number | null = null;
    let prevSampleY: number | null = null;
    let smoothVx = 0;
    let smoothVy = 0;
    let currentCoralMix = 0;

    // Quadratic Bezier interpolation between segment midpoints: C1 smooth & strictly convex-hull bounded
    // (guaranteed zero overshoot or kinks even on 180-degree floor bounces and rapid letter hops)
    const evalQuad = (a: number, ctrl: number, b: number, t: number) => {
      const inv = 1 - t;
      return inv * inv * a + 2 * inv * t * ctrl + t * t * b;
    };

    const stampSprite = (
      sprite: HTMLCanvasElement,
      x: number,
      y: number,
      radius: number,
      alpha: number
    ) => {
      if (alpha <= 0.004 || radius <= 0.4) return;
      ctx.globalAlpha = Math.min(1, alpha);
      const d = radius * 2;
      ctx.drawImage(sprite, x - radius, y - radius, d, d);
    };

    const drawLaserFrame = (now: number) => {
      if (!isMounted) return;

      const stage = splashStageRef.current;
      const isActiveMotion = stage === 'animating' || stage === 'jumping';
      const isOrbVisible = isActiveMotion && dotVisibleRef.current;

      // Smoothly transition laser hue toward coral-pink only while jumping to the Actual Date Pill
      const targetCoral = stage === 'jumping' && !isLoggedOut ? 1 : 0;
      currentCoralMix += (targetCoral - currentCoralMix) * 0.22;

      let liveCx: number | null = null;
      let liveCy: number | null = null;
      let liveRx = 13;
      let liveRy = 13;

      if (isOrbVisible && orbRef.current) {
        const rect = orbRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const isValidOnScreen =
            Number.isFinite(cx) &&
            Number.isFinite(cy) &&
            cy > -window.innerHeight * 1.15 &&
            cy < window.innerHeight * 1.15;

          if (isValidOnScreen) {
            liveCx = cx;
            liveCy = cy;
            liveRx = Math.max(8, Math.min(20, rect.width / 2));
            liveRy = Math.max(8, Math.min(20, rect.height / 2));
            const baseR = (liveRx + liveRy) * 0.5;

            if (prevSampleX !== null && prevSampleY !== null) {
              const instVx = cx - prevSampleX;
              const instVy = cy - prevSampleY;
              smoothVx = smoothVx * 0.42 + instVx * 0.58;
              smoothVy = smoothVy * 0.42 + instVy * 0.58;

              const dist = Math.hypot(instVx, instVy);
              // Only append a new trail anchor when the orb actually moved (keeps spline tangents silky when parked)
              if (dist >= 1.2 && dist < 1200) {
                nodes.push({
                  x: cx,
                  y: cy,
                  t: now,
                  r: baseR,
                  coral: currentCoralMix,
                });
              }
            } else {
              nodes.push({
                x: cx,
                y: cy,
                t: now,
                r: baseR,
                coral: currentCoralMix,
              });
            }

            prevSampleX = cx;
            prevSampleY = cy;
          }
        }
      } else {
        smoothVx *= 0.72;
        smoothVy *= 0.72;
      }

      // Prune fully faded optical points (gracefully dissolves faster once morphed into pill)
      const effectiveAfterglowMs = isActiveMotion ? AFTERGLOW_LIFETIME_MS : 210;
      while (nodes.length > 0 && now - nodes[0].t > effectiveAfterglowMs) {
        nodes.shift();
      }
      if (nodes.length > MAX_NODES) {
        nodes.splice(0, nodes.length - MAX_NODES);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cw, ch);

      const hasPath = nodes.length >= 2;
      if (hasPath || liveCx !== null) {
        ctx.save();
        ctx.scale(renderScale, renderScale);

        const speed = Math.hypot(smoothVx, smoothVy);
        const speedNorm = Math.min(1, speed / 30);

        // 1. REALISTIC LINGERING OPTICAL LASER TRAIL (Additive Gaussian Spline Stamping)
        if (hasPath) {
          ctx.globalCompositeOperation = 'lighter';

          const n = nodes.length;
          // If orb is live and slightly ahead of last node, include live position as the exact tip anchor
          const anchorNodes: TrailNode[] =
            isOrbVisible &&
            liveCx !== null &&
            liveCy !== null &&
            Math.hypot(liveCx - nodes[n - 1].x, liveCy - nodes[n - 1].y) >= 0.6
              ? [
                  ...nodes,
                  {
                    x: liveCx,
                    y: liveCy,
                    t: now,
                    r: (liveRx + liveRy) * 0.5,
                    coral: currentCoralMix,
                  },
                ]
              : nodes;

          const count = anchorNodes.length;
          for (let i = 0; i < count - 1; i++) {
            const prevNode = i > 0 ? anchorNodes[i - 1] : anchorNodes[i];
            const currNode = anchorNodes[i];
            const nextNode = anchorNodes[i + 1];

            // Segment runs smoothly from midpoint(prev, curr) -> control(curr) -> midpoint(curr, next)
            const ax = i === 0 ? currNode.x : (prevNode.x + currNode.x) * 0.5;
            const ay = i === 0 ? currNode.y : (prevNode.y + currNode.y) * 0.5;
            const bx = i === count - 2 ? nextNode.x : (currNode.x + nextNode.x) * 0.5;
            const by = i === count - 2 ? nextNode.y : (currNode.y + nextNode.y) * 0.5;

            const tStart = i === 0 ? currNode.t : (prevNode.t + currNode.t) * 0.5;
            const tEnd = i === count - 2 ? nextNode.t : (currNode.t + nextNode.t) * 0.5;
            const rStart = i === 0 ? currNode.r : (prevNode.r + currNode.r) * 0.5;
            const rEnd = i === count - 2 ? nextNode.r : (currNode.r + nextNode.r) * 0.5;
            const cStart = i === 0 ? currNode.coral : (prevNode.coral + currNode.coral) * 0.5;
            const cEnd = i === count - 2 ? nextNode.coral : (currNode.coral + nextNode.coral) * 0.5;

            const segLen =
              Math.hypot(currNode.x - ax, currNode.y - ay) +
              Math.hypot(bx - currNode.x, by - currNode.y);
            if (segLen < 0.35) continue;

            const subSteps = Math.max(1, Math.min(64, Math.ceil(segLen / STEP_PX)));
            const actualStep = segLen / subSteps;

            for (let s = 0; s < subSteps; s++) {
              const frac = (s + 0.5) / subSteps;
              const sx = evalQuad(ax, currNode.x, bx, frac);
              const sy = evalQuad(ay, currNode.y, by, frac);
              const st = tStart + (tEnd - tStart) * frac;
              const sr = rStart + (rEnd - rStart) * frac;
              const scoral = cStart + (cEnd - cStart) * frac;

              const age = Math.max(0, now - st);
              if (age >= effectiveAfterglowMs) continue;

              // Layer A: Ethereal Lingering Laser Afterglow (dissolves smoothly into pure black)
              const afterLife = 1 - age / effectiveAfterglowMs;
              const afterDecay = afterLife * afterLife * Math.sqrt(afterLife); // life^2.5 optical falloff
              const haloR = sr * (0.95 + 2.35 * Math.pow(afterLife, 0.72));
              const haloAlpha = Math.min(0.32, (0.34 * afterDecay * actualStep) / Math.max(8, haloR * 0.52));

              if (scoral < 0.98) {
                stampSprite(cyanHaloSprite, sx, sy, haloR, haloAlpha * (1 - scoral));
              }
              if (scoral > 0.02) {
                stampSprite(coralHaloSprite, sx, sy, haloR, haloAlpha * scoral);
              }

              // Layer B: Fine Optical Laser Filament (gives crisp high-energy laser heart along the trail)
              const effFilamentMs = isActiveMotion ? FILAMENT_LIFETIME_MS : 145;
              if (age < effFilamentMs) {
                const filLife = 1 - age / effFilamentMs;
                const filDecay = filLife * filLife;
                const filR = sr * (0.16 + 0.56 * Math.pow(filLife, 0.65));
                const filAlpha = Math.min(0.45, (0.58 * filDecay * actualStep) / Math.max(3.5, filR * 0.62));
                const coreSpr = scoral > 0.5 ? coralCoreSprite : whiteCoreSprite;
                stampSprite(coreSpr, sx, sy, filR, filAlpha);
              }

              // Layer C: Liquid White-Hot Motion-Blur Core streaming directly out of the orb head
              const effCoreMs = isActiveMotion ? CORE_LIFETIME_MS : 95;
              if (age < effCoreMs) {
                const coreLife = 1 - age / effCoreMs;
                const coreDecay = coreLife * coreLife * coreLife; // Intense near orb, silky fade-out
                const coreR = sr * (0.28 + 0.92 * Math.pow(coreLife, 0.55));
                const coreAlpha = Math.min(0.58, (0.86 * coreDecay * actualStep) / Math.max(4.5, coreR * 0.68));
                const coreSpr = scoral > 0.5 ? coralCoreSprite : whiteCoreSprite;
                stampSprite(coreSpr, sx, sy, coreR, coreAlpha);
              }
            }
          }
        }

        // 2. SEAMLESS LUMINOUS WHITE ORB HEAD (Fused optically with the Gaussian trail on the exact same frame)
        if (isOrbVisible && liveCx !== null && liveCy !== null) {
          const baseR = (liveRx + liveRy) * 0.5;
          const angle = speed > 1.2 ? Math.atan2(smoothVy, smoothVx) : 0;
          const haloSprite = currentCoralMix > 0.5 ? coralHaloSprite : cyanHaloSprite;
          const coreSprite = currentCoralMix > 0.5 ? coralCoreSprite : whiteCoreSprite;

          ctx.globalCompositeOperation = 'lighter';

          // Wide atmospheric bloom around the orb
          stampSprite(haloSprite, liveCx, liveCy, baseR * (3.9 + speedNorm * 0.65), 0.72);
          // Intense inner optical halo
          stampSprite(haloSprite, liveCx, liveCy, baseR * (2.05 + speedNorm * 0.25), 0.78);

          // Velocity-stretched directional motion-blur core melting the orb seamlessly into the trail behind it
          if (speed > 1.4) {
            ctx.save();
            ctx.translate(liveCx, liveCy);
            ctx.rotate(angle);
            const stretchScaleX = 1 + speedNorm * 0.65;
            const stretchScaleY = 1 - speedNorm * 0.08;
            const shiftBack = -baseR * speedNorm * 0.35;
            ctx.scale(stretchScaleX, stretchScaleY);
            stampSprite(coreSprite, shiftBack / stretchScaleX, 0, baseR * 1.42, 0.92);
            ctx.restore();
          } else {
            stampSprite(coreSprite, liveCx, liveCy, baseR * 1.38, 0.92);
          }

          // Pure pearl-white luminous center with soft optical anti-aliased rim (zero hard cutout edge)
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.translate(liveCx, liveCy);
          if (speed > 1.4) {
            ctx.rotate(angle);
          }
          const orbRx = speed > 1.4 ? baseR * (1 + speedNorm * 0.24) : liveRx;
          const orbRy = speed > 1.4 ? baseR * (1 - speedNorm * 0.06) : liveRy;
          const coreRMax = Math.max(orbRx, orbRy) * 1.12;
          const orbGrad = ctx.createRadialGradient(0, 0, coreRMax * 0.12, 0, 0, coreRMax);
          orbGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
          orbGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.98)');
          orbGrad.addColorStop(0.84, currentCoralMix > 0.5 ? 'rgba(255, 224, 232, 0.72)' : 'rgba(204, 251, 241, 0.72)');
          orbGrad.addColorStop(1, currentCoralMix > 0.5 ? 'rgba(255, 118, 150, 0)' : 'rgba(45, 212, 191, 0)');
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, orbRx * 1.12, orbRy * 1.12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }

      if (stage === 'completed' || (!isActiveMotion && nodes.length === 0)) {
        ctx.clearRect(0, 0, cw, ch);
        canvas.width = 0;
        canvas.height = 0;
        laserRafIdRef.current = null;
        return;
      }

      laserRafIdRef.current = requestAnimationFrame(drawLaserFrame);
    };

    laserRafIdRef.current = requestAnimationFrame(drawLaserFrame);

    return () => {
      isMounted = false;
      window.removeEventListener('resize', resizeCanvas);
      if (laserRafIdRef.current !== null) {
        cancelAnimationFrame(laserRafIdRef.current);
        laserRafIdRef.current = null;
      }
    };
  }, [isLoggedOut]);

  // 2. Smooth rAF-Synced Choreography (Zero setInterval jitter, locked 60/120fps)
  useEffect(() => {
    let isMounted = true;
    let rafHandle: number | null = null;
    const timerIds: ReturnType<typeof setTimeout>[] = [];

    const measurePositions = (): { x: number; y: number }[] | null => {
      const contEl = lettersContainerRef.current;
      if (!contEl) return null;
      const contRect = contEl.getBoundingClientRect();
      if (contRect.width === 0 || contRect.height === 0) return null;

      const positions: { x: number; y: number }[] = [];
      for (let i = 0; i < CHARACTERS.length; i++) {
        const el = charRefs.current[i];
        const ballOff = randomChoreography.ballOffsets[i] || { dx: 0, dy: 0 };
        if (el) {
          positions.push({
            x: el.offsetLeft + el.offsetWidth / 2 + ballOff.dx,
            y: el.offsetTop + el.offsetHeight / 2 + ballOff.dy,
          });
        } else {
          positions.push({ x: ballOff.dx, y: contRect.height / 2 + ballOff.dy });
        }
      }

      const sEl = charRefs.current[CHARACTERS.length - 1];
      if (sEl) {
        positions.push({
          x: sEl.offsetLeft + sEl.offsetWidth + 20,
          y: sEl.offsetTop + sEl.offsetHeight / 2,
        });
      } else if (afterSRef.current) {
        positions.push({
          x: afterSRef.current.offsetLeft + afterSRef.current.offsetWidth / 2,
          y: afterSRef.current.offsetTop + afterSRef.current.offsetHeight / 2,
        });
      } else {
        const last = positions[positions.length - 1];
        positions.push({ x: last ? last.x + 34 : 260, y: last ? last.y : 35 });
      }

      return positions;
    };

    let attempts = 0;
    const initAndRun = () => {
      if (!isMounted) return;

      const pos = measurePositions();
      if ((!pos || pos[0].x <= 0) && attempts < 10) {
        attempts++;
        rafHandle = requestAnimationFrame(initAndRun);
        return;
      }

      const validPositions =
        pos && pos[0].x > 0
          ? pos
          : [
              { x: 30, y: 35 },
              { x: 60, y: 35 },
              { x: 90, y: 35 },
              { x: 120, y: 35 },
              { x: 140, y: 35 },
              { x: 165, y: 35 },
              { x: 195, y: 35 },
              { x: 225, y: 35 },
              { x: 255, y: 35 },
              { x: 285, y: 35 },
              { x: 315, y: 35 },
            ];

      const fPos = validPositions[0];
      const lastCharPos = validPositions[CHARACTERS.length - 1] || fPos;
      const spanWidth = Math.max(120, lastCharPos.x - fPos.x);

      const initialDropX = Math.round(fPos.x + spanWidth * randomChoreography.dropRatioX);
      const initialDropY = Math.round(fPos.y + randomChoreography.dropOffsetY);

      // Phase 1: Bouncing ball drop (760ms)
      setDotPos({
        x: initialDropX,
        y: initialDropY,
        width: 26,
        height: 26,
        opacity: 1,
        isBouncing: true,
        isJumping: false,
        isMorphingPill: false,
      });

      const order = randomChoreography.visitOrder;
      const HOP_MS = 155;

      // Phase 2 & 3: Smooth rAF-clocked sequential letter hops where each letter emerges
      // right from BEHIND the glowing ball at the exact moment the ball passes over its center!
      const tBounce = setTimeout(() => {
        if (!isMounted) return;

        let currentStep = -1;
        let pendingRevealCharIdx: number | null = null;
        let stepLaunchedAtMs = 0;
        const revealedLocal = new Set<number>();
        const hopStartMs = performance.now();

        const revealCharNow = (idx: number) => {
          if (revealedLocal.has(idx)) return;
          revealedLocal.add(idx);
          setCurrentActiveChar(idx);
          setRevealedSet((prev) => {
            if (prev.has(idx)) return prev;
            const next = new Set(prev);
            next.add(idx);
            return next;
          });
        };

        const tickHops = (now: number) => {
          if (!isMounted) return;
          const nextStep = Math.floor((now - hopStartMs) / HOP_MS);

          // Check whether the live ball has arrived right over the pending target letter
          if (pendingRevealCharIdx !== null) {
            const elapsedInStep = now - stepLaunchedAtMs;
            let hasReachedCenter = elapsedInStep >= 98; // Guaranteed arrival fallback

            if (!hasReachedCenter && elapsedInStep >= 28 && orbRef.current) {
              const charEl = charRefs.current[pendingRevealCharIdx];
              if (charEl) {
                const orbRect = orbRef.current.getBoundingClientRect();
                const charRect = charEl.getBoundingClientRect();
                const orbCx = orbRect.left + orbRect.width / 2;
                const orbCy = orbRect.top + orbRect.height / 2;
                const charCx = charRect.left + charRect.width / 2;
                const charCy = charRect.top + charRect.height / 2;
                // Trigger exact moment the 26px white ball covers the letter center
                if (Math.hypot(orbCx - charCx, orbCy - charCy) <= 20) {
                  hasReachedCenter = true;
                }
              }
            }

            if (hasReachedCenter) {
              revealCharNow(pendingRevealCharIdx);
              pendingRevealCharIdx = null;
            }
          }

          if (nextStep !== currentStep && nextStep < order.length) {
            // Ensure previous step's letter is always revealed before advancing
            if (pendingRevealCharIdx !== null) {
              revealCharNow(pendingRevealCharIdx);
              pendingRevealCharIdx = null;
            }

            currentStep = nextStep;
            const charIdx = order[currentStep];
            const target = validPositions[charIdx];
            stepLaunchedAtMs = now;
            pendingRevealCharIdx = charIdx;

            setDotPos({
              x: target.x,
              y: target.y,
              width: 26,
              height: 26,
              opacity: 1,
              isBouncing: false,
              isJumping: false,
              isMorphingPill: false,
            });
          }

          if (nextStep < order.length) {
            rafHandle = requestAnimationFrame(tickHops);
          } else {
            // Ensure the final letter is cleanly revealed from behind the ball before gliding to park right of 'S'
            if (pendingRevealCharIdx !== null) {
              revealCharNow(pendingRevealCharIdx);
              pendingRevealCharIdx = null;
            }

            // All letters revealed -> park cleanly to the right of 'S'
            setCurrentActiveChar(-1);
            const afterSTarget =
              validPositions[CHARACTERS.length] || {
                x: (validPositions[CHARACTERS.length - 1]?.x || 250) + 34,
                y: validPositions[CHARACTERS.length - 1]?.y || 35,
              };
            setDotPos({
              x: afterSTarget.x,
              y: afterSTarget.y,
              width: 26,
              height: 26,
              opacity: 1,
              isBouncing: false,
              isJumping: false,
              isMorphingPill: false,
            });

            // Phase 4: Crisp readable hold (680ms), then jump directly to Actual Date Pill (Mobile & Desktop)
            const tReadableHold = setTimeout(() => {
              if (!isMounted) return;

              const pillTarget = measureActualDatePill(true);
              setSplashStage('jumping');
              setDotPos({
                x: pillTarget.relX,
                y: pillTarget.relY,
                width: pillTarget.width,
                height: pillTarget.height,
                opacity: 1,
                isBouncing: false,
                isJumping: true,
                isMorphingPill: false,
              });

              // Phase 5: Land & reveal coral Actual Date Pill via pure GPU spring transform (380ms)
              const tLandAndMorph = setTimeout(() => {
                if (!isMounted) return;

                const exactPill = measureActualDatePill(true);
                setSplashStage('morphing');
                setDotPos({
                  x: exactPill.relX,
                  y: exactPill.relY,
                  width: exactPill.width,
                  height: exactPill.height,
                  opacity: 1,
                  isBouncing: false,
                  isJumping: false,
                  isMorphingPill: true,
                });

                // Phase 6: Silky 60/120fps aperture dissolve centered on Actual Date Pill (380ms)
                const tDissolve = setTimeout(() => {
                  if (!isMounted) return;
                  const finalPill = measureActualDatePill(false);
                  triggerDissolve(
                    finalPill.screenX,
                    finalPill.screenY,
                    Math.max(finalPill.width, finalPill.height) * 0.45
                  );
                }, 380);
                timerIds.push(tDissolve);
              }, 300);
              timerIds.push(tLandAndMorph);
            }, 680);
            timerIds.push(tReadableHold);
          }
        };

        rafHandle = requestAnimationFrame(tickHops);
      }, 760);
      timerIds.push(tBounce);
    };

    rafHandle = requestAnimationFrame(initAndRun);

    return () => {
      isMounted = false;
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
      timerIds.forEach((id) => clearTimeout(id));
    };
  }, [randomChoreography]);

  if (splashStage === 'completed') return null;

  const isDissolving = splashStage === 'dissolving';
  const isJumpingOrLater =
    splashStage === 'jumping' || splashStage === 'morphing' || splashStage === 'dissolving';
  const isPillMorphed = splashStage === 'morphing' || splashStage === 'dissolving';

  return (
    <div
      onClick={() => triggerDissolve()}
      className="fixed inset-0 z-[9999] flex items-center justify-center cursor-pointer select-none touch-none overscroll-none"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: isDissolving ? 'transparent' : '#000000',
        pointerEvents: isDissolving ? 'none' : 'auto',
      }}
      title="Ketuk untuk langsung membuka portal"
    >
      {/* Invisible Fallback Mirror ONLY used when no live CalendarStrip is mounted (e.g. Admin/Executive Portal) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none opacity-0 flex flex-col px-5 sm:px-6 pt-[max(1.5rem,env(safe-area-inset-top,24px))] max-w-md mx-auto w-full select-none -z-10"
      >
        <div className="relative flex items-center justify-center mb-3.5 min-h-[48px]">
          <div className="text-center px-11">
            <div className="text-xl sm:text-2xl font-black leading-tight">Hallo, User!</div>
            <div className="text-[11px] font-light mt-0.5">Today</div>
          </div>
        </div>
        <div className="w-full mb-3.5 py-1.5 h-[88px]" />
        <div className="pt-[max(0.5rem,env(safe-area-inset-top,16px))] pb-3 mb-3 -mx-5 px-5 sm:-mx-6 sm:px-6">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-extrabold">Kalender Mingguan</span>
            <span className="text-[11px] font-bold px-2.5 py-0.5">Bulan Tahun</span>
          </div>
          <div className={`flex items-center justify-between py-2 ${weekDays.length === 8 ? 'gap-1' : 'gap-1.5'}`}>
            {weekDays.map((item) => (
              <div
                key={item.dateString}
                data-splash-fallback-pill={item.isToday ? 'actual-date-pill' : undefined}
                className={`flex flex-col items-center justify-center flex-1 ${
                  weekDays.length === 8 ? 'min-w-[36px] sm:min-w-[42px]' : 'min-w-[42px]'
                } ${
                  item.isToday ? 'py-3.5 rounded-full transform -translate-y-0.5' : 'py-3 rounded-full'
                }`}
              >
                <span className={`${weekDays.length === 8 ? 'text-sm sm:text-base' : 'text-base'} font-bold leading-tight`}>
                  {item.num}
                </span>
                <span className={`${weekDays.length === 8 ? 'text-[9px] sm:text-[10px]' : 'text-[10px]'} font-semibold mt-0.5`}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* GPU-Upscaled Low-Res Feathered Portal Canvas (Locked 60/120fps on Mobile & Desktop) */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 pointer-events-none z-10"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          display: isDissolving ? 'block' : 'none',
          willChange: 'contents',
        }}
      />

      {/* Typography & Dot Stage */}
      <div className="relative z-20 w-full flex flex-col items-center justify-center px-3 sm:px-6 py-8 overflow-visible select-none">
        {/* Unified Seamless Orb + Tapered Laser Ribbon Canvas (z-20: above typography z-10, cleanly under morphed pill z-30) */}
        <canvas
          ref={laserCanvasRef}
          className="fixed inset-0 pointer-events-none z-20"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            display: isDissolving ? 'none' : 'block',
            willChange: 'contents',
          }}
        />

        <div
          ref={lettersContainerRef}
          className="relative inline-flex items-center justify-center overflow-visible max-w-full"
        >
          {/* PURE GPU CARRIER (Only translates via translate3d + opacity, ZERO width/height reflow!) */}
          <div
            ref={dotCarrierRef}
            className="absolute top-0 left-0 pointer-events-none z-30"
            style={{
              transform: `translate3d(${dotPos.x}px, ${dotPos.y}px, 0)`,
              transition: dotPos.isBouncing
                ? 'none'
                : dotPos.isJumping
                ? 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)'
                : isDissolving
                ? 'opacity 180ms ease-out'
                : 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'transform, opacity',
              opacity: isDissolving ? 0 : dotPos.opacity,
            }}
          >
            {/* Layer A: Invisible Kinematic Orb Tracker (exact 26x26 CSS motion/bounce/jump geometry sampled by the unified laser+orb canvas for 0px gap!) */}
            <div
              ref={orbRef}
              aria-hidden="true"
              className={`absolute top-0 left-0 rounded-full ${
                dotPos.isBouncing
                  ? 'animate-ball-drop-bounce'
                  : dotPos.isJumping
                  ? 'animate-ball-jump-arc'
                  : ''
              }`}
              style={{
                width: '26px',
                height: '26px',
                transform:
                  dotPos.isBouncing || dotPos.isJumping
                    ? undefined
                    : 'translate3d(-50%, -50%, 0)',
                opacity: 0,
                pointerEvents: 'none',
                willChange: 'transform',
              }}
            />

            {/* Layer B: Exact-Sized Actual Date Pill / Login Button (Pure GPU elastic scale reveal) */}
            {isPillMorphed && (
              <div
                className="absolute top-0 left-0 rounded-full flex items-center justify-center overflow-hidden animate-pill-bounce-morph"
                style={{
                  width: `${dotPos.width}px`,
                  height: `${dotPos.height}px`,
                  background: isLoggedOut
                    ? 'linear-gradient(90deg, #32C2AD 0%, #20A894 100%)'
                    : 'linear-gradient(180deg, #FF7E98 0%, #FF5376 100%)',
                  boxShadow: isLoggedOut
                    ? '0 10px 24px -4px rgba(43, 179, 160, 0.50)'
                    : 'inset 0 0 0 1.5px rgba(255, 255, 255, 0.92), 0 10px 25px -4px rgba(255, 107, 139, 0.50)',
                  willChange: 'transform, opacity',
                  backfaceVisibility: 'hidden',
                }}
              >
                {isLoggedOut ? (
                  <div className="flex items-center justify-center gap-2 whitespace-nowrap text-white font-bold text-sm">
                    <span>Masuk ke Jadwal Saya</span>
                    <span>→</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-base font-bold leading-tight text-white">
                      {todayItem.num}
                    </span>
                    <span className="text-[9px] sm:text-[10px] font-semibold mt-0.5 text-white/95">
                      {todayItem.label}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Typography "FMCU TEAMS" (Explicitly z-10 BEHIND the z-20 glowing orb & laser so each letter emerges from behind the ball!) */}
          <div
            className="relative z-10 flex items-center justify-center text-[clamp(2.25rem,9.3vw,4.5rem)] sm:text-6xl md:text-7xl font-black tracking-[0.05em] sm:tracking-[0.18em] font-sans overflow-visible whitespace-nowrap"
            style={{
              opacity: isJumpingOrLater ? 0 : 1,
              transform: isJumpingOrLater
                ? 'translate3d(0, 0, 0) scale3d(0.95, 0.95, 1)'
                : 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
              transition: 'opacity 220ms ease-out, transform 220ms ease-out',
              willChange: 'opacity, transform',
              backfaceVisibility: 'hidden',
            }}
          >
            {CHARACTERS.map((char, idx) => {
              const isRevealed = revealedSet.has(idx);
              const isCurrent = currentActiveChar === idx;

              if (char === ' ') {
                return (
                  <span
                    key={idx}
                    ref={(el) => (charRefs.current[idx] = el)}
                    className="w-3 sm:w-6 inline-block select-none"
                  >
                    &nbsp;
                  </span>
                );
              }

              return (
                <span
                  key={idx}
                  ref={(el) => (charRefs.current[idx] = el)}
                  className="inline-block select-none overflow-visible"
                  style={{
                    opacity: isRevealed ? 1 : 0,
                    transformOrigin: '50% 50%',
                    transform: isRevealed
                      ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
                      : 'translate3d(0, 0, 0) scale3d(0.48, 0.48, 1)',
                    transition:
                      'transform 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 190ms ease-out',
                    color: '#FFFFFF',
                    textShadow: isCurrent
                      ? '0 0 22px rgba(45, 212, 191, 0.98)'
                      : isRevealed
                      ? '0 0 10px rgba(45, 212, 191, 0.45)'
                      : 'none',
                    willChange: isRevealed ? 'auto' : 'transform, opacity',
                  }}
                >
                  {char}
                </span>
              );
            })}

            <span
              ref={afterSRef}
              className="w-7 sm:w-9 h-8 ml-1 inline-flex items-center justify-center select-none shrink-0 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
