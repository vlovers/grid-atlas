'use client';
import { useEffect, useState } from 'react';

/** The drawn lines are one shared file, loaded after the page is readable. The server passes only layouts whose rights are confirmed. */
export function useOutlines(): Record<string, string> {
  const [paths, setPaths] = useState<Record<string, string>>({});
  useEffect(() => { let live = true; void import('@/components/circuit-outline-paths.json').then(file => { if (live) setPaths(file.default); }); return () => { live = false; }; }, []);
  return paths;
}
