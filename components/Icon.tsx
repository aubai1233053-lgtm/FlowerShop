const paths = {
  logo: <><path d="M12 21.5V12" /><path d="M12 13.2C8.4 13 6.6 10.6 6.9 6.8c1.9.2 3.3 1 4.1 2.3C11 6.700 11.200 4.500 12 2.500c.8 2 1 4.200 1 6.600.800-1.300 2.200-2.100 4.100-2.300.300 3.800-1.500 6.200-5.100 6.400Z" /><path d="M12 19c-2.600.1-4.300-.9-5-2.900 2.300-.300 4 .600 5 2.900ZM12 17.300c.600-2 2-3 4.300-2.900-.300 2-1.700 3-4.300 2.900Z" /></>,
  menu: <path d="M4 8h16M4 16h16" />, close: <path d="m6 6 12 12M18 6 6 18" />, search: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.600-4.600" /></>,
  plus: <path d="M12 5v14M5 12h14" />, minus: <path d="M5 12h14" />,
  undo: <path d="M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-3" transform="translate(0 -2)" />, redo: <path d="m15 7 4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h3" transform="translate(0 -2)" />,
  reset: <><path d="M5 12a7 7 0 1 0 2.300-5.200" /><path d="M7.500 3v4h4" /></>, eye: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="2.700" /></>,
  download: <path d="M12 4v11m-4.500-4L12 15.500 16.500 11M5 20h14" />, share: <path d="M12 15V4M8 7.500 12 3.500l4 4M6 11H5v9.500h14V11h-1" />,
  rotateL: <><path d="M4.500 5v4.500H9" /><path d="M5 9.500a7.500 7.500 0 1 1-.5 4.500" /></>, rotateR: <><path d="M19.500 5v4.500H15" /><path d="M19 9.500a7.500 7.500 0 1 0 .5 4.500" /></>,
  smaller: <><circle cx="12" cy="12" r="8" /><path d="M8.500 12h7" /></>, bigger: <><circle cx="12" cy="12" r="8" /><path d="M8.500 12h7M12 8.500v7" /></>,
  back: <><rect x="4" y="4" width="11" height="11" strokeDasharray="2 2.200" /><rect x="9" y="9" width="11" height="11" /></>, front: <><path d="M15 9V4H4v11h5" strokeDasharray="2 2.200" /><rect x="9" y="9" width="11" height="11" fill="currentColor" fillOpacity=".25" /></>,
  copy: <><rect x="8.500" y="8.500" width="11" height="11" /><path d="M15.500 8.500v-4h-11v11h4" /></>, trash: <path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500" />,
  flowers: <><circle cx="12" cy="9" r="2" /><path d="M12 7c-2.500-3.500 2.500-3.500 0 0Zm2 2c3.500-2.500 3.500 2.500 0 0Zm-4 0c-3.500-2.500-3.500 2.500 0 0Zm2 2c-2.500 3.500 2.500 3.500 0 0ZM12 14v7M12 19c-2 0-3.500-.800-4-2.500" /></>,
  shape: <><path d="M4.500 12.500a7.500 7.500 0 0 1 15 0Z" /><path d="m6.500 12.500 4.500 8h2l4.500-8" /></>, wrap: <path d="m4 5 5 2.500L12 5l3 2.500L20 5l-6.500 13h-3ZM10.500 18 9 21h6l-1.500-3" />,
  ribbon: <><path d="M12 10C8 5 4 5.500 4 9s4 4 8 1Zm0 0c4-5 8-4.500 8-1s-4 4-8 1Z" /><path d="m11 11-3.500 9M13 11l3.500 9" /></>, extras: <><path d="M12 21C12 13 8 9 4 8c0 6 3 9 8 9.500" /><path d="M12 16c0-6 3-10 8-11 .500 6.500-3 10.500-8 11Z" /></>,
  card: <><rect x="3.500" y="6" width="17" height="12.500" /><path d="M7 10.500h10M7 14h6" /></>, whatsapp: <><path d="M4 20l1.300-4A8 8 0 1 1 8.200 18.800Z" /><path d="M9 8.800c0 3.500 2.700 6.200 6.200 6.200l.800-1.700-2.100-1-1 .9a5 5 0 0 1-2.100-2.100l.9-1-1-2.100Z" /></>,
  sheet: <><path d="M6 3.500h8.500L18.500 7.500V20.500H6Z" /><path d="M9 11h6.500M9 14h6.500M9 17h4" /></>, edit: <path d="M5 19l1-4L16 5l3 3L9 18ZM13.500 7.500l3 3" />, sparkle: <path d="M12 3.500c.700 5 3 7.500 8 8.500-5 1-7.300 3.500-8 8.500-.700-5-3-7.500-8-8.500 5-1 7.300-3.500 8-8.500Z" />,
  exit: <path d="M14 6 8 12l6 6" />,
} as const;
export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}
