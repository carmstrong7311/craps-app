import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface Props<S> {
  height: number;
  /** Draw at CSS-pixel size; return state the tooltip needs. */
  draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => S;
  tooltip?: (state: S, mx: number, my: number, W: number) => ReactNode | null;
  /** Accessible description of what the chart shows. */
  label: string;
  empty?: ReactNode;
  testId?: string;
}

/** A DPR-aware canvas that redraws on resize, with mouse and touch tooltips. */
export function ChartCanvas<S>({ height, draw, tooltip, label, empty, testId }: Props<S>) {
  const cv = useRef<HTMLCanvasElement>(null);
  const state = useRef<S | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; node: ReactNode } | null>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = cv.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.getBoundingClientRect().width));
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = cv.current;
    if (!el || !width) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(width * dpr);
    el.height = Math.round(height * dpr);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.current = draw(ctx, width, height);
  }, [draw, width, height]);

  const show = (clientX: number, clientY: number) => {
    const el = cv.current;
    if (!el || !tooltip || state.current == null) return setTip(null);
    const rect = el.getBoundingClientRect();
    const mx = clientX - rect.left,
      my = clientY - rect.top;
    const node = tooltip(state.current, mx, my, rect.width);
    if (!node) return setTip(null);
    setTip({ x: Math.min(rect.width - 220, mx + 14), y: my + 14, node });
  };

  return (
    <div style={{ position: 'relative' }}>
      <canvas
        ref={cv}
        role="img"
        aria-label={label}
        data-testid={testId}
        style={{ width: '100%', height, display: 'block', touchAction: 'pan-y' }}
        onMouseMove={(e) => show(e.clientX, e.clientY)}
        onMouseLeave={() => setTip(null)}
        onTouchStart={(e) => show(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchMove={(e) => show(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchEnd={() => setTimeout(() => setTip(null), 1500)}
      />
      {tip && (
        <div className="tooltip mono" style={{ left: Math.max(0, tip.x), top: tip.y }}>
          {tip.node}
        </div>
      )}
      {empty && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          className="faint"
        >
          {empty}
        </div>
      )}
    </div>
  );
}
