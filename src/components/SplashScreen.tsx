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

  // Memoize calendar days once so SplashScreen allocates zero Date objects during animation
  const { weekDays, todayItem } = useMemo(() => {
    const list = getCurrentWeekDays();
    return {
      weekDays: list,
      todayItem: list.find((d) => d.isToday) || list[0],
    };
  }, []);

  // Randomized letter visit order & arc curvature (like original choreography, kept 100% centered on every letter)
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

    // Gentle organic vertical arc bias per hop so laser trails sweep in fluid curves
    const arcSigns = indices.map((_, idx) => (idx % 2 === 0 ? -1 : 1));
    const dropRatioX = 0.25 + Math.random() * 0.5;
    const dropOffsetY = Math.round((Math.random() > 0.5 ? -1 : 1) * (18 + Math.random() * 14));

    return { visitOrder: indices, arcSigns, dropRatioX, dropOffsetY };
  }, []);

  // Only used for the final morphed Actual Date Pill / Login Button placement (Layer B — fixed viewport coords for 0px mobile drift)
  const [pillBox, setPillBox] = useState<{
    screenX: number;
    screenY: number;
    width: number;
    height: number;
  }>({
    screenX: 0,
    screenY: 0,
    width: 46,
    height: 74,
  });

  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const afterSRef = useRef<HTMLSpanElement>(null);
  const textMaskRef = useRef<HTMLDivElement>(null);
  const lettersContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const laserRafIdRef = useRef<number | null>(null);
  const splashStageRef = useRef(splashStage);
  const charRevealedRef = useRef<Set<number>>(new Set());
  const isDissolvingRef = useRef(false);

  splashStageRef.current = splashStage;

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

  // Measure exact DOM bounding box of the target element (Mobile & Desktop 100% pixel-accurate):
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

    const livePill =
      (document.querySelector('[data-splash-target="actual-date-pill"]') as HTMLElement | null) ||
      (document.querySelector('[data-selected-date-pill="true"]') as HTMLElement | null);

    if (livePill && contRect) {
      if (ensureVisible) {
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
  const triggerDissolve = (customOriginX?: number, customOriginY?: number, customInitRadius?: number) => {
    if (isDissolvingRef.current || splashStageRef.current === 'completed') return;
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

    const canvasRect = canvas.getBoundingClientRect();
    const vw = Math.max(1, canvasRect.width || window.innerWidth);
    const vh = Math.max(1, canvasRect.height || window.innerHeight);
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

    const ox = (originX - canvasRect.left) * renderScale;
    const oy = (originY - canvasRect.top) * renderScale;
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
    }, 6200);

    return () => clearTimeout(watchdog);
  }, []);

  // 2. Unified 60/120fps Analytical Physics + Optical Gaussian Laser Trail + Live Pixel-Exact Behind-the-Ball Letter Reveal
  // Driving ball motion, Gaussian laser persistence, and text clipPath in ONE single rAF loop guarantees:
  // - 0.000ms lag between the glowing ball, its fading laser afterglow, and every unveiled pixel of "FMCU TEAMS"
  // - Every letter literally emerges pixel-by-pixel directly from BEHIND the glowing ball as it sweeps left -> right!
  useEffect(() => {
    const canvas = laserCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let isMounted = true;
    let renderScale = 1;
    let cw = 1;
    let ch = 1;
    let canvasOffsetLeft = 0;
    let canvasOffsetTop = 0;
    let canvasCssWidth = window.innerWidth;

    const resizeCanvas = () => {
      // Measure actual rendered visual-viewport canvas box (fixes mobile 100vh vs 100dvh vertical stretch drift!)
      const rect = canvas.getBoundingClientRect();
      const vw = Math.max(1, rect.width || window.innerWidth);
      const vh = Math.max(1, rect.height || window.innerHeight);
      canvasOffsetLeft = rect.left;
      canvasOffsetTop = rect.top;
      canvasCssWidth = vw;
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
    window.addEventListener('orientationchange', resizeCanvas);
    const vv = window.visualViewport;
    if (vv) vv.addEventListener('resize', resizeCanvas);

    // Pre-render smooth 128x128 physical Gaussian optical sprites once (zero per-frame gradient allocations)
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

    const cyanHaloSprite = createGaussianSprite('186, 250, 255', '45, 212, 191', '13, 148, 136', 4.4, 0.14);
    const coralHaloSprite = createGaussianSprite('255, 226, 234', '255, 118, 150', '244, 63, 94', 4.4, 0.14);
    const whiteCoreSprite = createGaussianSprite('255, 255, 255', '255, 255, 255', '210, 252, 255', 6.2, 0.36);
    const coralCoreSprite = createGaussianSprite('255, 255, 255', '255, 240, 244', '255, 182, 200', 6.2, 0.36);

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

    // Timeline constants (ms) — randomized curved laser hops where every letter blooms directly from behind the ball
    const DROP_MS = 640;
    const HOP_MS = 165;
    const PARK_GLIDE_MS = 180;
    const HOLD_MS = 620;
    const JUMP_MS = 340;
    const MORPH_MS = 360;

    const visitOrder = randomChoreography.visitOrder;
    const arcSigns = randomChoreography.arcSigns;
    const T_HOPS_START = DROP_MS;
    const T_PARK_START = T_HOPS_START + visitOrder.length * HOP_MS;
    const T_HOLD_START = T_PARK_START + PARK_GLIDE_MS;
    const T_JUMP_START = T_HOLD_START + HOLD_MS;
    const T_MORPH_START = T_JUMP_START + JUMP_MS;
    const T_DISSOLVE_START = T_MORPH_START + MORPH_MS;

    interface TrailNode {
      x: number;
      y: number;
      t: number;
      r: number;
      coral: number;
    }

    const nodes: TrailNode[] = [];
    const AFTERGLOW_LIFETIME_MS = 420;
    const FILAMENT_LIFETIME_MS = 280;
    const CORE_LIFETIME_MS = 190;
    const MAX_NODES = 72;
    const STEP_PX = 2.8;

    let startedAt: number | null = null;
    let initAttempts = 0;
    let hopBoundsRefreshed = false;
    let baselineY = window.innerHeight * 0.5;
    let dropX = window.innerWidth * 0.5;
    let dropY = window.innerHeight * 0.5;
    let parkX = window.innerWidth * 0.75;
    let orbBaseR = 12.5;
    let charCenters: ({ x: number; y: number } | null)[] = [];
    const charRevealed = charRevealedRef.current;
    charRevealed.clear();

    let jumpTriggered = false;
    let morphTriggered = false;
    let dissolveTriggered = false;
    let jumpStartX = 0;
    let jumpStartY = 0;
    let jumpTargetX = window.innerWidth * 0.5;
    let jumpTargetY = window.innerHeight * 0.25;
    let jumpCtrlX = window.innerWidth * 0.5;
    let jumpCtrlY = window.innerHeight * 0.25;

    let prevOrbX: number | null = null;
    let prevOrbY: number | null = null;
    let smoothVx = 0;
    let smoothVy = 0;

    const revealCharDirectlyBehindBall = (charIdx: number) => {
      if (charRevealed.has(charIdx)) return;
      charRevealed.add(charIdx);
      const el = charRefs.current[charIdx];
      if (!el) return;
      el.style.opacity = '1';
      el.style.transform = 'translate3d(0, 0, 0) scale3d(1.06, 1.06, 1)';
      el.style.textShadow = '0 0 24px rgba(165, 243, 252, 0.98), 0 0 12px rgba(45, 212, 191, 0.92)';
      setTimeout(() => {
        if (el) {
          el.style.transform = 'translate3d(0, 0, 0) scale3d(1, 1, 1)';
          el.style.textShadow = '0 0 10px rgba(45, 212, 191, 0.45)';
        }
      }, 150);
    };

    const measureTypographyBounds = (): boolean => {
      const firstChar = charRefs.current[0];
      const lastChar = charRefs.current[CHARACTERS.length - 1];
      if (!firstChar || !lastChar) return false;

      const fRect = firstChar.getBoundingClientRect();
      const lRect = lastChar.getBoundingClientRect();
      if (fRect.width <= 0 || lRect.width <= 0) return false;

      // Map all measurements into the exact canvas coordinate space (eliminates any mobile offset drift!)
      const tLeft = fRect.left - canvasOffsetLeft;
      const tRight = lRect.right - canvasOffsetLeft;
      const spanW = Math.max(100, tRight - tLeft);
      baselineY = fRect.top - canvasOffsetTop + fRect.height * 0.5;
      // Size orb diameter to ~half of the letter height (radius ~26% of glyph box height) across mobile & desktop
      orbBaseR = Math.max(11.5, Math.min(20, fRect.height * 0.26));

      dropX = Math.max(
        orbBaseR + 14,
        Math.min(canvasCssWidth - orbBaseR - 14, tLeft + spanW * randomChoreography.dropRatioX)
      );
      dropY = baselineY + randomChoreography.dropOffsetY;
      // Leave crisp breathing space between the last letter 'S' and the parked orb so it never overlaps 'S'
      parkX = Math.min(canvasCssWidth - orbBaseR - 10, tRight + orbBaseR * 2.15);

      charCenters = CHARACTERS.map((ch, idx) => {
        if (ch === ' ') return null;
        const el = charRefs.current[idx];
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          x: r.left - canvasOffsetLeft + r.width * 0.5,
          y: r.top - canvasOffsetTop + r.height * 0.5,
        };
      });
      return true;
    };

    const tick = (now: number) => {
      if (!isMounted) return;

      // Wait until typography layout is ready (usually frame 0 or 1)
      if (startedAt === null) {
        resizeCanvas();
        if (!measureTypographyBounds() && initAttempts < 12) {
          initAttempts++;
          laserRafIdRef.current = requestAnimationFrame(tick);
          return;
        }
        startedAt = now;
      }

      if (isDissolvingRef.current || splashStageRef.current === 'completed') {
        ctx.clearRect(0, 0, cw, ch);
        canvas.width = 0;
        canvas.height = 0;
        laserRafIdRef.current = null;
        return;
      }

      const elapsed = now - startedAt;
      let orbX = parkX;
      let orbY = baselineY;
      let orbRx = orbBaseR;
      let orbRy = orbBaseR;
      let orbVisible = true;
      let coralMix = 0;

      // ------------------------------------------------------------------
      // PHASE 1: Drop from top & elastic double-bounce at random starting point
      // ------------------------------------------------------------------
      if (elapsed < T_HOPS_START) {
        const u = elapsed / DROP_MS;
        orbX = dropX;

        if (u < 0.44) {
          const f = u / 0.44;
          const startTopY = -48;
          orbY = startTopY + (dropY - startTopY) * (f * f);
          const stretch = Math.min(1, f * 1.15);
          orbRx = orbBaseR * (1 - stretch * 0.14);
          orbRy = orbBaseR * (1 + stretch * 0.28);
        } else if (u < 0.74) {
          const f = (u - 0.44) / 0.3;
          const impactSquash = Math.max(0, 1 - f * 5.2);
          const bounceH = Math.min(86, Math.max(54, dropY * 0.22));
          const height = Math.sin(f * Math.PI) * bounceH;
          orbY = dropY - height;
          orbRx = orbBaseR * (1 + impactSquash * 0.32 - (1 - impactSquash) * Math.sin(f * Math.PI) * 0.08);
          orbRy = orbBaseR * (1 - impactSquash * 0.28 + (1 - impactSquash) * Math.sin(f * Math.PI) * 0.12);
        } else if (u < 0.92) {
          const f = (u - 0.74) / 0.18;
          const impactSquash = Math.max(0, 1 - f * 4.5);
          const height = Math.sin(f * Math.PI) * 18;
          orbY = dropY - height;
          orbRx = orbBaseR * (1 + impactSquash * 0.16);
          orbRy = orbBaseR * (1 - impactSquash * 0.15);
        } else {
          orbY = dropY;
          orbRx = orbBaseR;
          orbRy = orbBaseR;
        }
      }
      // ------------------------------------------------------------------
      // PHASE 2: Randomized Smooth Curved Hops Across Every Letter of "FMCU TEAMS"
      // Ball stays strictly IN FRONT (z-20) of letters (z-10); each letter blooms
      // right from BEHIND the ball the exact instant the ball arrives over its center!
      // ------------------------------------------------------------------
      else if (elapsed < T_PARK_START) {
        if (!hopBoundsRefreshed) {
          hopBoundsRefreshed = true;
          resizeCanvas();
          measureTypographyBounds();
        }

        const hopElapsed = elapsed - T_HOPS_START;
        const stepIdx = Math.min(visitOrder.length - 1, Math.floor(hopElapsed / HOP_MS));
        const stepU = Math.min(1, (hopElapsed - stepIdx * HOP_MS) / HOP_MS);

        // Ensure all previous letters in visitOrder are already revealed
        for (let k = 0; k < stepIdx; k++) {
          revealCharDirectlyBehindBall(visitOrder[k]);
        }

        const fromPt =
          stepIdx === 0
            ? { x: dropX, y: dropY }
            : charCenters[visitOrder[stepIdx - 1]] || { x: dropX, y: baselineY };
        const targetCharIdx = visitOrder[stepIdx];
        const toPt = charCenters[targetCharIdx] || { x: parkX, y: baselineY };

        // Smooth curved Bezier hop between random letters (keeps Gaussian laser trail fluid & organic)
        const chordDist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
        const arcLift = Math.min(34, Math.max(12, chordDist * 0.16)) * (arcSigns[stepIdx] || -1);
        const ctrlX = (fromPt.x + toPt.x) * 0.5;
        const ctrlY = (fromPt.y + toPt.y) * 0.5 + arcLift;

        // Smooth cubic ease-in-out so the ball glides cleanly across and kisses the letter center
        const ease =
          stepU < 0.5
            ? 4 * stepU * stepU * stepU
            : 1 - Math.pow(-2 * stepU + 2, 3) / 2;

        orbX = evalQuad(fromPt.x, ctrlX, toPt.x, ease);
        orbY = evalQuad(fromPt.y, ctrlY, toPt.y, ease);

        // Reveal the target letter the exact instant the glowing ball covers its center (behind the ball!)
        const distToCenter = Math.hypot(orbX - toPt.x, orbY - toPt.y);
        if (stepU >= 0.72 || (stepU >= 0.45 && distToCenter <= orbBaseR * 1.45)) {
          revealCharDirectlyBehindBall(targetCharIdx);
        }
      }
      // ------------------------------------------------------------------
      // PHASE 2b: Smooth Final Glide to Park Right Beside 'S'
      // ------------------------------------------------------------------
      else if (elapsed < T_HOLD_START) {
        // Guarantee all letters are revealed
        for (let k = 0; k < visitOrder.length; k++) {
          revealCharDirectlyBehindBall(visitOrder[k]);
        }

        const lastCharPt = charCenters[visitOrder[visitOrder.length - 1]] || { x: parkX - 30, y: baselineY };
        const u = Math.min(1, (elapsed - T_PARK_START) / PARK_GLIDE_MS);
        const ease = 1 - Math.pow(1 - u, 3);
        const ctrlX = (lastCharPt.x + parkX) * 0.5;
        const ctrlY = Math.min(lastCharPt.y, baselineY) - 16;

        orbX = evalQuad(lastCharPt.x, ctrlX, parkX, ease);
        orbY = evalQuad(lastCharPt.y, ctrlY, baselineY, ease);
      }
      // ------------------------------------------------------------------
      // PHASE 3: Crisp Readable Hold beside 'S' while laser trails dissolve
      // ------------------------------------------------------------------
      else if (elapsed < T_JUMP_START) {
        const holdSec = (elapsed - T_HOLD_START) / 1000;
        orbX = parkX;
        orbY = baselineY + Math.sin(holdSec * 5.2) * 2.2;
      }
      // ------------------------------------------------------------------
      // PHASE 4: Parabolic Laser Jump to Actual Date Pill / Login Button
      // ------------------------------------------------------------------
      else if (elapsed < T_MORPH_START) {
        if (!jumpTriggered) {
          jumpTriggered = true;
          resizeCanvas();
          const target = measureActualDatePill(true);
          jumpStartX = parkX;
          jumpStartY = baselineY;
          jumpTargetX = target.screenX - canvasOffsetLeft;
          jumpTargetY = target.screenY - canvasOffsetTop;
          jumpCtrlX = (jumpStartX + jumpTargetX) * 0.5;
          jumpCtrlY = Math.min(jumpStartY, jumpTargetY) - 56;
          setPillBox({
            screenX: target.screenX,
            screenY: target.screenY,
            width: target.width,
            height: target.height,
          });
          setSplashStage('jumping');
        }

        const u = Math.min(1, (elapsed - T_JUMP_START) / JUMP_MS);
        const ease = 1 - Math.pow(1 - u, 2.5);
        orbX = evalQuad(jumpStartX, jumpCtrlX, jumpTargetX, ease);
        orbY = evalQuad(jumpStartY, jumpCtrlY, jumpTargetY, ease);
        coralMix = isLoggedOut ? 0 : Math.min(1, u * 1.4);
      }
      // ------------------------------------------------------------------
      // PHASE 5: Elastic Pill Morph (coral Actual Date Pill / Login Button)
      // ------------------------------------------------------------------
      else if (elapsed < T_DISSOLVE_START) {
        if (!morphTriggered) {
          morphTriggered = true;
          const exactPill = measureActualDatePill(true);
          setPillBox({
            screenX: exactPill.screenX,
            screenY: exactPill.screenY,
            width: exactPill.width,
            height: exactPill.height,
          });
          setSplashStage('morphing');
        }
        orbVisible = false;
        coralMix = isLoggedOut ? 0 : 1;
      }
      // ------------------------------------------------------------------
      // PHASE 6: Circular Feathered Aperture Portal Dissolve
      // ------------------------------------------------------------------
      else {
        if (!dissolveTriggered) {
          dissolveTriggered = true;
          const finalPill = measureActualDatePill(false);
          triggerDissolve(
            finalPill.screenX,
            finalPill.screenY,
            Math.max(finalPill.width, finalPill.height) * 0.45
          );
        }
        orbVisible = false;
      }

      // Track smooth velocity & append trail nodes whenever the orb moves
      if (orbVisible) {
        const baseR = (orbRx + orbRy) * 0.5;
        if (prevOrbX !== null && prevOrbY !== null) {
          const instVx = orbX - prevOrbX;
          const instVy = orbY - prevOrbY;
          smoothVx = smoothVx * 0.35 + instVx * 0.65;
          smoothVy = smoothVy * 0.35 + instVy * 0.65;

          const dist = Math.hypot(instVx, instVy);
          if (dist >= 1.0 && dist < 1200) {
            nodes.push({ x: orbX, y: orbY, t: now, r: baseR, coral: coralMix });
          }
        } else {
          nodes.push({ x: orbX, y: orbY, t: now, r: baseR, coral: coralMix });
        }
        prevOrbX = orbX;
        prevOrbY = orbY;
      } else {
        smoothVx *= 0.72;
        smoothVy *= 0.72;
      }

      // Prune fully faded trail nodes
      const effectiveAfterglowMs = orbVisible ? AFTERGLOW_LIFETIME_MS : 220;
      while (nodes.length > 0 && now - nodes[0].t > effectiveAfterglowMs) {
        nodes.shift();
      }
      if (nodes.length > MAX_NODES) {
        nodes.splice(0, nodes.length - MAX_NODES);
      }

      // Render Gaussian Optical Laser Trail + Unified Orb Head
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cw, ch);

      const hasPath = nodes.length >= 2;
      if (hasPath || orbVisible) {
        ctx.save();
        ctx.scale(renderScale, renderScale);

        const speed = Math.hypot(smoothVx, smoothVy);
        const speedNorm = Math.min(1, speed / 28);

        // 1. REALISTIC LINGERING GAUSSIAN LASER TRAIL
        if (hasPath) {
          ctx.globalCompositeOperation = 'lighter';

          const n = nodes.length;
          const anchorNodes: TrailNode[] =
            orbVisible && Math.hypot(orbX - nodes[n - 1].x, orbY - nodes[n - 1].y) >= 0.5
              ? [...nodes, { x: orbX, y: orbY, t: now, r: (orbRx + orbRy) * 0.5, coral: coralMix }]
              : nodes;

          const count = anchorNodes.length;
          for (let i = 0; i < count - 1; i++) {
            const prevNode = i > 0 ? anchorNodes[i - 1] : anchorNodes[i];
            const currNode = anchorNodes[i];
            const nextNode = anchorNodes[i + 1];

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

              // Layer A: Soft lingering optical laser mist (dissolves slowly into pitch black)
              const afterLife = 1 - age / effectiveAfterglowMs;
              const afterDecay = afterLife * afterLife * Math.sqrt(afterLife);
              const haloR = sr * (0.9 + 2.4 * Math.pow(afterLife, 0.72));
              const haloAlpha = Math.min(0.32, (0.34 * afterDecay * actualStep) / Math.max(8, haloR * 0.52));

              if (scoral < 0.98) {
                stampSprite(cyanHaloSprite, sx, sy, haloR, haloAlpha * (1 - scoral));
              }
              if (scoral > 0.02) {
                stampSprite(coralHaloSprite, sx, sy, haloR, haloAlpha * scoral);
              }

              // Layer B: Fine inner optical laser filament
              const effFilamentMs = orbVisible ? FILAMENT_LIFETIME_MS : 145;
              if (age < effFilamentMs) {
                const filLife = 1 - age / effFilamentMs;
                const filDecay = filLife * filLife;
                const filR = sr * (0.16 + 0.56 * Math.pow(filLife, 0.65));
                const filAlpha = Math.min(0.45, (0.58 * filDecay * actualStep) / Math.max(3.5, filR * 0.62));
                stampSprite(scoral > 0.5 ? coralCoreSprite : whiteCoreSprite, sx, sy, filR, filAlpha);
              }

              // Layer C: Liquid white-hot motion-blur core flowing out from the orb
              const effCoreMs = orbVisible ? CORE_LIFETIME_MS : 95;
              if (age < effCoreMs) {
                const coreLife = 1 - age / effCoreMs;
                const coreDecay = coreLife * coreLife * coreLife;
                const coreR = sr * (0.28 + 0.92 * Math.pow(coreLife, 0.55));
                const coreAlpha = Math.min(0.58, (0.86 * coreDecay * actualStep) / Math.max(4.5, coreR * 0.68));
                stampSprite(scoral > 0.5 ? coralCoreSprite : whiteCoreSprite, sx, sy, coreR, coreAlpha);
              }
            }
          }
        }

        // 2. SEAMLESS LUMINOUS WHITE ORB HEAD (0.00px gap from laser core & reveal edge)
        if (orbVisible) {
          const baseR = (orbRx + orbRy) * 0.5;
          const angle = speed > 1.2 ? Math.atan2(smoothVy, smoothVx) : 0;
          const haloSprite = coralMix > 0.5 ? coralHaloSprite : cyanHaloSprite;
          const coreSprite = coralMix > 0.5 ? coralCoreSprite : whiteCoreSprite;

          ctx.globalCompositeOperation = 'lighter';
          stampSprite(haloSprite, orbX, orbY, baseR * (3.9 + speedNorm * 0.65), 0.72);
          stampSprite(haloSprite, orbX, orbY, baseR * (2.05 + speedNorm * 0.25), 0.78);

          if (speed > 1.4) {
            ctx.save();
            ctx.translate(orbX, orbY);
            ctx.rotate(angle);
            const stretchScaleX = 1 + speedNorm * 0.62;
            const stretchScaleY = 1 - speedNorm * 0.08;
            const shiftBack = -baseR * speedNorm * 0.32;
            ctx.scale(stretchScaleX, stretchScaleY);
            stampSprite(coreSprite, shiftBack / stretchScaleX, 0, baseR * 1.42, 0.92);
            ctx.restore();
          } else {
            stampSprite(coreSprite, orbX, orbY, baseR * 1.38, 0.92);
          }

          // Pure luminous white orb body with soft feathered optical edge
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.translate(orbX, orbY);
          if (speed > 1.4) {
            ctx.rotate(angle);
          }
          const drawRx = speed > 1.4 ? baseR * (1 + speedNorm * 0.22) : orbRx;
          const drawRy = speed > 1.4 ? baseR * (1 - speedNorm * 0.06) : orbRy;
          const coreRMax = Math.max(drawRx, drawRy) * 1.12;
          const orbGrad = ctx.createRadialGradient(0, 0, coreRMax * 0.12, 0, 0, coreRMax);
          orbGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
          orbGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0.98)');
          orbGrad.addColorStop(
            0.85,
            coralMix > 0.5 ? 'rgba(255, 224, 232, 0.72)' : 'rgba(204, 251, 241, 0.72)'
          );
          orbGrad.addColorStop(
            1,
            coralMix > 0.5 ? 'rgba(255, 118, 150, 0)' : 'rgba(45, 212, 191, 0)'
          );
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, drawRx * 1.12, drawRy * 1.12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }

      laserRafIdRef.current = requestAnimationFrame(tick);
    };

    laserRafIdRef.current = requestAnimationFrame(tick);

    return () => {
      isMounted = false;
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('orientationchange', resizeCanvas);
      if (vv) vv.removeEventListener('resize', resizeCanvas);
      if (laserRafIdRef.current !== null) {
        cancelAnimationFrame(laserRafIdRef.current);
        laserRafIdRef.current = null;
      }
    };
  }, [isLoggedOut, randomChoreography]);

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

      {/* GPU-Upscaled Low-Res Feathered Portal Canvas (Matches exact visual viewport on Mobile & Desktop) */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-10"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          display: isDissolving ? 'block' : 'none',
          willChange: 'contents',
        }}
      />

      {/* Typography & Dot Stage */}
      <div className="relative z-20 w-full flex flex-col items-center justify-center px-4 sm:px-6 py-8 overflow-visible select-none">
        {/* Unified Seamless Orb + Optical Gaussian Laser Trail Canvas (z-20: strictly IN FRONT of z-10 letters, cleanly under z-30 morphed pill) */}
        <canvas
          ref={laserCanvasRef}
          className="fixed inset-0 w-full h-full pointer-events-none z-20"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100%',
            display: isDissolving ? 'none' : 'block',
            willChange: 'contents',
          }}
        />

        {/* Layer B: Exact-Sized Actual Date Pill / Login Button (Fixed viewport coordinates -> 0px drift on Mobile & Desktop) */}
        {isPillMorphed && (
          <div
            className="fixed top-0 left-0 pointer-events-none z-30"
            style={{
              transform: `translate3d(${pillBox.screenX}px, ${pillBox.screenY}px, 0)`,
              opacity: isDissolving ? 0 : 1,
              transition: 'opacity 180ms ease-out',
              willChange: 'transform, opacity',
            }}
          >
            <div
              className="absolute top-0 left-0 rounded-full flex items-center justify-center overflow-hidden animate-pill-bounce-morph"
              style={{
                width: `${pillBox.width}px`,
                height: `${pillBox.height}px`,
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
          </div>
        )}

        <div
          ref={lettersContainerRef}
          className="relative inline-flex items-center justify-center overflow-visible max-w-full"
        >
          {/* Typography "FMCU TEAMS" (Strictly z-10 BEHIND the z-20 glowing ball & laser; each letter blooms from behind the ball on arrival!) */}
          <div
            ref={textMaskRef}
            className="relative z-10 flex items-center justify-center gap-[0.14em] sm:gap-[0.2em] text-[clamp(1.55rem,6.6vw,4.5rem)] sm:text-6xl md:text-7xl font-black tracking-normal font-sans overflow-visible whitespace-nowrap"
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

              const alreadyShown = charRevealedRef.current.has(idx);
              return (
                <span
                  key={idx}
                  ref={(el) => (charRefs.current[idx] = el)}
                  className="inline-block select-none overflow-visible"
                  style={{
                    opacity: alreadyShown ? 1 : 0,
                    color: '#FFFFFF',
                    textShadow: alreadyShown ? '0 0 10px rgba(45, 212, 191, 0.45)' : 'none',
                    transformOrigin: '50% 50%',
                    transform: alreadyShown
                      ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
                      : 'translate3d(0, 0, 0) scale3d(0.42, 0.42, 1)',
                    transition:
                      'transform 125ms cubic-bezier(0.16, 1, 0.3, 1), opacity 95ms ease-out, text-shadow 180ms ease-out',
                    willChange: 'transform, opacity',
                  }}
                >
                  {char}
                </span>
              );
            })}

            <span
              ref={afterSRef}
              className="w-0 h-8 inline-block select-none shrink-0 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
