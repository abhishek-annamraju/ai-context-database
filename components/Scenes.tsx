/**
 * Scene illustrations for Step 1 (inline SVG: no image hosting, crisp at any size, light).
 * Decorative: every card that uses one has a text title.
 */
export function RigScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <linearGradient id="rig-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6b4f6e" /><stop offset=".55" stopColor="#e8935a" /><stop offset="1" stopColor="#f6c27a" /></linearGradient>
        <linearGradient id="rig-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c47a4d" /><stop offset="1" stopColor="#3b2a35" /></linearGradient>
      </defs>
      <rect width="320" height="112" fill="url(#rig-sky)" />
      <circle cx="226" cy="104" r="20" fill="#fbd99a" opacity=".9" />
      <rect y="108" width="320" height="52" fill="url(#rig-sea)" />
      <path d="M0 120h320M30 130h120M190 138h110" stroke="#f6c27a" strokeOpacity=".35" strokeWidth="1.5" />
      <g fill="#24161f">
        <path d="M118 112l6-46h4l6 46zM121 92h10M120 102h12" stroke="#24161f" strokeWidth="2" />
        <rect x="96" y="104" width="64" height="8" />
        <rect x="100" y="112" width="4" height="20" /><rect x="152" y="112" width="4" height="20" /><rect x="126" y="112" width="4" height="22" />
        <rect x="138" y="94" width="26" height="10" />
        <path d="M164 96l22-14" stroke="#24161f" strokeWidth="2.5" />
        <rect x="124" y="60" width="4" height="6" />
      </g>
      <circle cx="126" cy="58" r="2" fill="#fbd99a" />
    </svg>
  );
}

export function HouseScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs><linearGradient id="h-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5d6f8f" /><stop offset=".7" stopColor="#e9b183" /><stop offset="1" stopColor="#f3cfa5" /></linearGradient></defs>
      <rect width="320" height="160" fill="url(#h-sky)" />
      <rect y="128" width="320" height="32" fill="#4c5b3f" />
      <g fill="#2f3340">
        <path d="M110 128V86l50-34 50 34v42z" />
        <path d="M100 90l60-44 60 44" stroke="#2f3340" strokeWidth="6" fill="none" />
        <rect x="184" y="52" width="10" height="22" />
      </g>
      <g fill="#f7c873">
        <rect x="124" y="96" width="18" height="14" rx="1" /><rect x="178" y="96" width="18" height="14" rx="1" />
        <rect x="152" y="104" width="16" height="24" rx="1" opacity=".85" /><rect x="152" y="70" width="16" height="12" rx="1" />
      </g>
    </svg>
  );
}

export function SkylineScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs><linearGradient id="s-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fb3d9" /><stop offset="1" stopColor="#dfe9f3" /></linearGradient></defs>
      <rect width="320" height="160" fill="url(#s-sky)" />
      <g fill="#2c4a6e">
        <rect x="20" y="70" width="44" height="90" /><rect x="70" y="40" width="40" height="120" fill="#355a85" /><rect x="116" y="18" width="46" height="142" />
        <rect x="168" y="56" width="38" height="104" fill="#3d6592" /><rect x="212" y="30" width="44" height="130" /><rect x="262" y="78" width="40" height="82" fill="#355a85" />
      </g>
      <g stroke="#a9c4e2" strokeOpacity=".5" strokeWidth="1">
        {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M116 ${28 + i * 9}h46M212 ${40 + i * 8}h44`} />)}
      </g>
    </svg>
  );
}
