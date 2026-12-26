const paths = {
  sun: "M8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.85.85M11.75 11.75l.85.85M3.4 12.6l.85-.85M11.75 4.25l.85-.85M8 10.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Z",
  moon: "M13.5 9.6A5.75 5.75 0 0 1 6.4 2.5a5.75 5.75 0 1 0 7.1 7.1Z",
  check: "m3.2 8.4 3.1 3.1 6.5-7",
  alert: "M8 5v3.6M8 11.1v.1M8 14.25a6.25 6.25 0 1 0 0-12.5 6.25 6.25 0 0 0 0 12.5Z",
  copy: "M5.75 5.75h7.5v7.5h-7.5zM10.25 5.75v-3h-7.5v7.5h3",
  out: "M6 3.25H3.25v9.5h9.5V10M9.25 2.75h4v4M13 3 7.5 8.5",
  plus: "M8 3v10M3 8h10",
  minus: "M3.5 8h9",
  link: "M6.75 9.25a2.5 2.5 0 0 0 3.6 0l2.2-2.2a2.55 2.55 0 0 0-3.6-3.6l-.9.9M9.25 6.75a2.5 2.5 0 0 0-3.6 0l-2.2 2.2a2.55 2.55 0 0 0 3.6 3.6l.9-.9",
  file: "M9.25 1.75h-5v12.5h7.5v-10zM9.25 1.75v2.5h2.5M6.25 7.75h3.5M6.25 10.5h3.5",
  left: "M6 3.25 2.75 6.5 6 9.75M3 6.5h6.25a4 4 0 0 1 0 7H7",
  right: "m10 3.25 3.25 3.25L10 9.75M13 6.5H6.75a4 4 0 0 0 0 7H9",
  close: "m3.75 3.75 8.5 8.5M12.25 3.75l-8.5 8.5",
};
export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
