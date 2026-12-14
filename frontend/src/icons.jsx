// Hand-drawn inline SVG icon set. No icon library = nothing extra to download.
const P = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  track: "M9 4h6v3H9z M7 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-1 M9 14l2 2 4-4",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3",
  speaker: "M4 9v6h4l5 4V5L8 9z M16.5 9a4 4 0 0 1 0 6 M19 6.5a8 8 0 0 1 0 11",
  stop: "M7 7h10v10H7z",
  share: "M12 3v12 M8 7l4-4 4 4 M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  shieldCheck: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5",
  alert: "M12 3l10 18H2z M12 10v5 M12 18v.5",
  check: "M5 12l5 5 9-10",
  x: "M6 6l12 12 M18 6L6 18",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v5 M12 8v.5",
  camera: "M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  upload: "M12 16V4 M7 9l5-5 5 5 M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18",
  access: "M12 3.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z M5 9l7 1.5L19 9 M12 10.5V15 M9 21l3-6 3 6",
  contrast: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 3v18",
  wifiOff: "M3 3l18 18 M2 8.8a15 15 0 0 1 4-2.5 M22 8.8a15 15 0 0 0-8-3.7 M5 12.5a10 10 0 0 1 3-1.8 M19 12.5a10 10 0 0 0-4-2.2 M9 16a5 5 0 0 1 6 0 M12 20h.01",
  download: "M12 4v12 M7 11l5 5 5-5 M4 20h16",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13",
  chevron: "M6 9l6 6 6-6",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  back: "M19 12H5 M11 6l-6 6 6 6",
  farm: "M12 21V9 M12 9c-2-1-3-3-3-5 2 1 3 3 3 5z M12 9c2-1 3-3 3-5-2 1-3 3-3 5z M12 15c-2-1-3-3-3-5 M12 15c2-1 3-3 3-5 M12 20c-2-1-3-3-3-5 M12 20c2-1 3-3 3-5",
  book: "M4 4h7a1 1 0 0 1 1 1v15a2 2 0 0 0-2-2H4z M20 4h-7a1 1 0 0 0-1 1v15a2 2 0 0 1 2-2h6z",
  heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  woman: "M12 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z M12 9l-4.5 9h9z M10 21v-3 M14 21v-3",
  briefcase: "M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2 M3 13h18",
  rupee: "M7 5h10 M7 9h10 M9 5c5 0 6 6 0 6H8l7 8",
  store: "M4 9l1-5h14l1 5 M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 M5 11v9h14v-9 M10 20v-5h4v5",
  file: "M6 3h8l4 4v14H6z M14 3v4h4",
  calendar: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M4 10h16 M8 3v4 M16 3v4",
  external: "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21a8 8 0 0 1 16 0",
  chat: "M4 5h16v11H9l-5 4z",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  lock: "M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3",
  refresh: "M20 11a8 8 0 1 0-2 5.5 M20 5v6h-6",
  logout: "M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4 M16 8l4 4-4 4 M20 12H9",
  dashboard: "M4 4h7v9H4z M13 4h7v5h-7z M13 11h7v9h-7z M4 15h7v5H4z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
};

export function Icon({ name, size = 22, fill, className = "", ...rest }) {
  return (
    <svg className={`ic ${className}`} width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {P[name].split(" M").map((d, i) => <path key={i} d={(i ? "M" : "") + d} />)}
    </svg>
  );
}

// The AidBridge mark: a bridge arch between two banks, in tricolour accents.
export function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="13" fill="var(--primary)" />
      <path d="M6 33h36" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M9 33C13 15 35 15 39 33" fill="none" stroke="var(--accent)" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M17 33v-7M24 33v-9M31 33v-7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24" cy="12" r="3" fill="#fff" />
    </svg>
  );
}

// Big decorative illustration for the home page: person -> bridge -> scheme building.
export function BridgeArt() {
  return (
    <svg viewBox="0 0 420 300" className="bridge-art fancy" role="img" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent-soft)" /><stop offset="1" stopColor="var(--paper)" /></linearGradient>
      </defs>
      <circle cx="320" cy="70" r="46" fill="var(--accent)" opacity=".9" className="sun" />
      <clipPath id="art-clip"><rect width="420" height="300" rx="30" /></clipPath>
      <g clipPath="url(#art-clip)">
      <path d="M0 215c50-30 90-26 140-8s90 18 140-4 100-14 140 6v91H0z" fill="var(--primary)" opacity=".13" />
      <path d="M0 240c70-22 120-10 180 4s150 10 240-14v70H0z" fill="var(--primary)" opacity=".22" />
      </g>
      {/* river */}
      <path d="M0 262c60-8 90 8 150 0s100-8 150 0 80 4 120-4" stroke="var(--primary)" strokeWidth="3" fill="none" opacity=".35" className="wave" />
      {/* bridge */}
      <path d="M60 230C110 90 310 90 360 230" fill="none" stroke="var(--primary)" strokeWidth="9" strokeLinecap="round" className="arch" />
      <path d="M40 232h340" stroke="var(--primary)" strokeWidth="9" strokeLinecap="round" />
      <g stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" opacity=".85">
        {[110, 150, 190, 230, 270, 310].map((x) => <path key={x} d={`M${x} 232V${150 + Math.abs(x - 210) * 0.35}`} />)}
      </g>
      {/* person */}
      <g transform="translate(34 160)">
        <circle cx="16" cy="12" r="12" fill="var(--saffron)" />
        <path d="M0 70c0-24 9-38 16-38s16 14 16 38z" fill="var(--saffron)" />
        <rect x="-2" y="68" width="38" height="4" rx="2" fill="var(--primary)" />
      </g>
      {/* scheme building with flag */}
      <g transform="translate(332 130)">
        <path d="M0 102V46l32-22 32 22v56z" fill="#fff" stroke="var(--primary)" strokeWidth="4" strokeLinejoin="round" />
        <path d="M32 24V0" stroke="var(--primary)" strokeWidth="3" />
        <path d="M32 2h20v9H32z" fill="var(--saffron)" /><path d="M32 11h20v4H32z" fill="#fff" /><path d="M32 15h20v6H32z" fill="var(--green)" />
        <rect x="22" y="62" width="20" height="40" rx="4" fill="var(--primary)" />
      </g>
      {/* coin crossing the bridge */}
      <g className="coin"><circle r="13" fill="var(--accent)" stroke="#fff" strokeWidth="3" /><text y="5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">₹</text></g>
    </svg>
  );
}
