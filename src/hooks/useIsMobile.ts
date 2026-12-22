import { useEffect, useState } from 'react';

/**
 * Tracks whether the viewport is below Tailwind's `lg` breakpoint (< 1024px).
 * Used to give mobile a clean read-only Notes experience and single-pane drill-down navigation.
 */
export function useIsMobile(breakpointPx = 1024): boolean {
  const getMatches = () => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < breakpointPx;
  };

  const [isMobile, setIsMobile] = useState<boolean>(getMatches);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpointPx]);

  return isMobile;
}
