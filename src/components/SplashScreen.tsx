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

    const ballOffsets = CHARACTERS.map((ch) => {
      if (ch === ' ') return { dx: 0, dy: 0 };
      return {
        dx: Math.round((Math.random() - 0.5) * 8),
        dy: Math.round((Math.random() - 0.5) * 18),
      };
    });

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

  // 1b. High-FPS Additive Laser Tail + Directional Motion Blur Canvas (Zero CSS filter:blur jank!)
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      const maxLongestEdge = 960;
      renderScale = Math.min(dpr, maxLongestEdge / Math.max(vw, vh));
      cw = Math.max(120, Math.round(vw * renderScale));
      ch = Math.max(120, Math.round(vh * renderScale));
      canvas.width = cw;
      canvas.height = ch;
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    interface TrailPoint {
      x: number;
      y: number;
      t: number;
      jumping: boolean;
    }

    const trail: TrailPoint[] = [];
    const TAIL_LIFETIME_MS = 235;
    const MAX_POINTS = 28;
    let prevSampleX: number | null = null;
    let prevSampleY: number | null = null;

    const drawLaserFrame = (now: number) => {
      if (!isMounted) return;

      const stage = splashStageRef.current;
      const isActiveMotion = stage === 'animating' || stage === 'jumping';

      if (isActiveMotion && orbRef.current) {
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
            // Interpolate intermediate sub-points during rapid jumps so the laser beam stays silky-smooth
            if (prevSampleX !== null && prevSampleY !== null) {
              const dist = Math.hypot(cx - prevSampleX, cy - prevSampleY);
              if (dist > 14 && dist < 900) {
                const steps = Math.min(4, Math.floor(dist / 16));
                for (let s = 1; s < steps; s++) {
                  const frac = s / steps;
                  trail.push({
                    x: prevSampleX + (cx - prevSampleX) * frac,
                    y: prevSampleY + (cy - prevSampleY) * frac,
                    t: now - (1 - frac) * 10,
                    jumping: stage === 'jumping',
                  });
                }
              }
            }
            trail.push({
              x: cx,
              y: cy,
              t: now,
              jumping: stage === 'jumping',
            });
            prevSampleX = cx;
            prevSampleY = cy;
          }
        }
      }

      // Faster retraction once orb morphs into pill so there is no lingering streak
      const effectiveLifetime = isActiveMotion ? TAIL_LIFETIME_MS : 115;
      while (trail.length > 0 && now - trail[0].t > effectiveLifetime) {
        trail.shift();
      }
      if (trail.length > MAX_POINTS) {
        trail.splice(0, trail.length - MAX_POINTS);
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cw, ch);

      if (trail.length >= 2) {
        ctx.save();
        ctx.scale(renderScale, renderScale);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const head = trail[trail.length - 1];
        const prev = trail[Math.max(0, trail.length - 3)];
        const vx = head.x - prev.x;
        const vy = head.y - prev.y;
        const speed = Math.hypot(vx, vy);
        const speedIntensity = Math.min(1, speed / 26);

        // Laser color palette: electric cyan-teal during letter hops, shifting to coral-pink during jump to date pill
        const isCoralPhase = head.jumping && !isLoggedOut;
        const outerRgb = isCoralPhase ? '255, 92, 132' : '20, 184, 166';
        const midRgb = isCoralPhase ? '255, 146, 174' : '45, 212, 191';
        const innerRgb = isCoralPhase ? '255, 224, 232' : '165, 243, 252';

        // Multi-pass tapered laser beam (segments progress from tail=0 to head=1)
        const segCount = trail.length - 1;
        for (let i = 0; i < segCount; i++) {
          const p0 = trail[i];
          const p1 = trail[i + 1];
          const segDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          if (segDist < 0.25) continue;

          const ageNorm = Math.max(0, 1 - (now - p1.t) / effectiveLifetime);
          const posNorm = (i + 1) / segCount;
          const t = Math.pow(Math.min(ageNorm, posNorm), 1.35);
          if (t <= 0.015) continue;

          // Pass 1: Wide atmospheric laser motion-blur aura
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(${outerRgb}, ${(0.22 * t).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, 24 * t);
          ctx.stroke();

          // Pass 2: Vivid neon laser body
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(${midRgb}, ${(0.52 * t).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.2, 12.5 * t);
          ctx.stroke();

          // Pass 3: High-energy inner laser sheath
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(${innerRgb}, ${(0.76 * t).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, 5.5 * t);
          ctx.stroke();

          // Pass 4: Razor-sharp pure white laser core
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.95 * t).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, 2.4 * t);
          ctx.stroke();
        }

        // Directional Motion Blur Smear & Ghost Afterimages when moving fast
        if (speed > 2.2) {
          const angle = Math.atan2(vy, vx);
          const stretchX = 14 + Math.min(34, speed * 0.65);
          const stretchY = Math.max(7, 12.5 - speedIntensity * 3.5);

          // 3 soft directional motion-blur ghosts trailing behind the orb
          for (let g = 1; g <= 3; g++) {
            const backDist = g * Math.min(18, speed * 0.38);
            const gx = head.x - Math.cos(angle) * backDist;
            const gy = head.y - Math.sin(angle) * backDist;
            const gAlpha = (0.34 / g) * (0.45 + 0.55 * speedIntensity);
            const gRx = stretchX * (1 - g * 0.14);
            const gRy = stretchY * (1 - g * 0.14);

            ctx.save();
            ctx.translate(gx, gy);
            ctx.rotate(angle);
            const ghostGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, gRx);
            ghostGrad.addColorStop(0, `rgba(255, 255, 255, ${(gAlpha * 0.9).toFixed(3)})`);
            ghostGrad.addColorStop(0.45, `rgba(${midRgb}, ${(gAlpha * 0.65).toFixed(3)})`);
            ghostGrad.addColorStop(1, `rgba(${outerRgb}, 0)`);
            ctx.fillStyle = ghostGrad;
            ctx.beginPath();
            ctx.ellipse(0, 0, gRx, gRy, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Laser flare flash at orb head aligned along motion vector
          ctx.save();
          ctx.translate(head.x, head.y);
          ctx.rotate(angle);
          const flareRx = 16 + speedIntensity * 26;
          const flareRy = 9 + speedIntensity * 2;
          const headGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, flareRx);
          headGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
          headGrad.addColorStop(0.35, `rgba(${innerRgb}, 0.62)`);
          headGrad.addColorStop(0.7, `rgba(${midRgb}, 0.24)`);
          headGrad.addColorStop(1, `rgba(${outerRgb}, 0)`);
          ctx.fillStyle = headGrad;
          ctx.beginPath();
          ctx.ellipse(-flareRx * 0.18, 0, flareRx, flareRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }

      if (stage === 'completed' || (!isActiveMotion && trail.length === 0)) {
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

      // Phase 2 & 3: Smooth rAF-clocked sequential letter hops (zero setInterval drift/stutter)
      const tBounce = setTimeout(() => {
        if (!isMounted) return;

        let currentStep = -1;
        const hopStartMs = performance.now();

        const tickHops = (now: number) => {
          if (!isMounted) return;
          const nextStep = Math.floor((now - hopStartMs) / HOP_MS);

          if (nextStep !== currentStep && nextStep < order.length) {
            currentStep = nextStep;
            const charIdx = order[currentStep];
            const target = validPositions[charIdx];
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
            setCurrentActiveChar(charIdx);
            setRevealedSet((prev) => {
              if (prev.has(charIdx)) return prev;
              const next = new Set(prev);
              next.add(charIdx);
              return next;
            });
          }

          if (nextStep < order.length) {
            rafHandle = requestAnimationFrame(tickHops);
          } else {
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

      {/* High-FPS Additive Laser Tail + Motion Blur Canvas */}
      <canvas
        ref={laserCanvasRef}
        className="fixed inset-0 pointer-events-none z-[25]"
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
            {/* Layer A: Glowing White Orb (Fixed 26x26, pure GPU transform & opacity) */}
            <div
              ref={orbRef}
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
                background: 'radial-gradient(circle at 38% 38%, #FFFFFF 0%, #FFFFFF 55%, #CCFBF1 100%)',
                boxShadow:
                  '0 0 12px 3px rgba(255,255,255,0.98), 0 0 28px 8px rgba(45,212,191,0.85), 0 0 46px 12px rgba(20,184,166,0.35)',
                opacity: isPillMorphed ? 0 : 1,
                transition: 'opacity 140ms ease-out',
                willChange: 'transform, opacity',
                backfaceVisibility: 'hidden',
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

          {/* Typography "FMCU TEAMS" (Pure GPU opacity + scale3d fade-out, ZERO laggy filter:blur!) */}
          <div
            className="flex items-center justify-center text-[clamp(2.25rem,9.3vw,4.5rem)] sm:text-6xl md:text-7xl font-black tracking-[0.05em] sm:tracking-[0.18em] font-sans overflow-visible whitespace-nowrap"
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
                    transform: isRevealed
                      ? 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
                      : 'translate3d(0, 6px, 0) scale3d(0.86, 0.86, 1)',
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out',
                    color: '#FFFFFF',
                    textShadow: isCurrent
                      ? '0 0 18px rgba(45, 212, 191, 0.95)'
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
