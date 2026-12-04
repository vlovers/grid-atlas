'use client';
import { useEffect } from 'react';

const owner: Record<string, string> = {
  'driver-biography': 'biography', 'driver-editorial-title': 'biography',
  'driver-career': 'career', 'driver-teams': 'career', 'driver-moments': 'career', 'driver-opening-title': 'career', 'driver-season-title': 'career',
  'driver-classifications': 'overview', 'driver-perspectives': 'overview',
  'driver-archive': 'results', 'driver-seasons': 'results', 'driver-timeline': 'results', 'driver-graphic': 'results',
  'driver-facts-title': 'statistics',
};

/** Old in-page anchors keep working: a hash that belongs to another tab is redirected to that tab's URL. */
export function TabRedirect({ active }: { active: string }) {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const target = owner[id];
    if (!target || target === active || document.getElementById(id)) return;
    const url = new URL(window.location.href);
    if (target === 'overview') url.searchParams.delete('tab'); else url.searchParams.set('tab', target);
    window.location.replace(url);
  }, [active]);
  return null;
}
