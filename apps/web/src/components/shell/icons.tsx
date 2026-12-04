import type { ReactNode } from 'react';

/** Single-weight 20px line icons; decorative, so each is hidden from assistive technology. */
const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
);
export const icons = {
  home: <Icon><path d="M4 11.5 12 4l8 7.5" /><path d="M6 10v9.5h12V10" /><path d="M10 19.5v-5h4v5" /></Icon>,
  stories: <Icon><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z" /><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z" /></Icon>,
  drivers: <Icon><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.6 3.4-5.5 7-5.5s6.2 1.9 7 5.5" /></Icon>,
  constructors: <Icon><path d="M3 18h18" /><path d="M5 18V9l7-4 7 4v9" /><path d="M9 18v-5h6v5" /></Icon>,
  circuits: <Icon><path d="M5 17c-2-2-1.5-5 1-6.5l7-4c2-1.2 4.5-.2 5.3 2 .8 2-.3 3.6-2 4.5l-3 1.6c-1.2.7-1 2.3.3 2.9l1.6.7" /><circle cx="6.5" cy="18.5" r="1.5" /></Icon>,
  seasons: <Icon><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></Icon>,
  atlas: <Icon><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></Icon>,
  timeMachine: <Icon><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></Icon>,
  lineage: <Icon><circle cx="6" cy="6" r="2" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="12" r="2" /><path d="M6 8v8M8 6c6 0 4 6 8 6M8 18c4 0 2-6 8-6" /></Icon>,
  search: <Icon><circle cx="11" cy="11" r="6.5" /><path d="m20 20-3.6-3.6" /></Icon>,
  sun: <Icon><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></Icon>,
  moon: <Icon><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></Icon>,
};
