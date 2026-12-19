import type { ReactNode } from 'react';

const PATHS = {
  alert: <><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" /><path d="M12 7.5v5.5" /><path d="M12 16.5v.01" /></>,
  thumbDown: <><path d="M7 3v11" /><path d="M7 4h9.5a2 2 0 0 1 2 1.6l1.4 7A2 2 0 0 1 18 15h-4.5l.8 3.6a1.9 1.9 0 0 1-3.5 1.3L7 14" /><path d="M3 3h4v11H3z" /></>,
  check: <path d="M4.5 12.5l5 5 10-11" />,
  question: <><circle cx="12" cy="12" r="9.5" /><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 3.8" /><path d="M12 17v.01" /></>,
  chef: <><path d="M7 14.5A4.3 4.3 0 1 1 8 6a4.5 4.5 0 0 1 8 0 4.3 4.3 0 1 1 1 8.5V20H7z" /><path d="M7 17h10" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6" /><path d="M16 4.8a3.500 3.500 0 0 1 0 6.400" /><path d="M18 14.500c2.200.8 3.500 2.700 3.500 5.500" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="1.500" /><path d="M3 10h18M8 2.500V7M16 2.500V7" /></>,
  book: <><path d="M12 6.500C10 5 7 4.500 3 4.500v14c4 0 7 .5 9 2 2-1.500 5-2 9-2v-14c-4 0-7 .5-9 2z" /><path d="M12 6.500v14" /></>,
  basket: <><path d="M3 10h18l-2 10H5z" /><path d="M8 10l3-7M16 10l-3-7M9.500 14v3M14.500 14v3" /></>,
  home: <><path d="M3.500 11.500L12 4l8.500 7.500" /><path d="M5.500 10v10h13V10M10 20v-6h4v6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7" /></>,
  plus: <path d="M12 4.500v15M4.500 12h15" />,
  minus: <path d="M4.500 12h15" />,
  edit: <><path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z" /><path d="M13.500 7l3.500 3.500" /></>,
  move: <><path d="M4 8h15M15.500 4.500L19 8l-3.500 3.500" /><path d="M20 16H5M8.500 12.500L5 16l3.500 3.500" /></>,
  trash: <><path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500L7 20h10l1-13.500" /><path d="M10 10.500v6M14 10.500v6" /></>,
  close: <path d="M5.500 5.500l13 13M18.500 5.500l-13 13" />,
  left: <path d="M15 4.500L7.500 12l7.500 7.500" />,
  right: <path d="M9 4.500l7.500 7.500L9 19.500" />,
  down: <path d="M4.500 9l7.500 7.500L19.500 9" />,
  copy: <><rect x="8.500" y="8.500" width="12" height="12" rx="1.500" /><path d="M15.500 8.500v-5h-12v12h5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5.500l3.500 2" /></>,
  refresh: <><path d="M20 11.500A8 8 0 0 0 5.500 7.500L3.500 10M3.500 4.500V10H9" /><path d="M4 12.500a8 8 0 0 0 14.500 4l2-2.500M20.500 19.500V14H15" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** Decorative: every icon sits next to text or inside a labelled control. */
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}
