"use client";

import { useStore } from "@/lib/store-config";

/** A street signpost (in the store's colours) showing the street and the shop's name. */
export function Signpost() {
  const { store } = useStore();
  if (!store?.address) return null;
  const street = store.address.split(",")[0].trim(); // e.g. "36 High Street"
  const number = street.match(/^\d+[a-z]?/i)?.[0] ?? "";
  const road = street.replace(/^\d+[a-z]?\s*/i, "");
  const town = store.address.split(",")[1]?.trim() ?? "";
  const name = store.name.length > 30 ? store.name.replace(/ & /, " &\n") : store.name;
  return (
    <svg className="signpost" viewBox="0 0 420 300" role="img" aria-label={`${store.name}, ${street}`}>
      <defs>
        <linearGradient id="pole" x1="0" x2="1">
          <stop offset="0" stopColor="#3a3a3a" />
          <stop offset="0.5" stopColor="#6d6d6d" />
          <stop offset="1" stopColor="#2b2b2b" />
        </linearGradient>
      </defs>
      <rect x="196" y="10" width="18" height="290" rx="4" fill="url(#pole)" />
      <rect x="190" y="8" width="30" height="12" rx="3" fill="#2b2b2b" />
      {/* street sign, tilted like a corner sign */}
      <g transform="rotate(-6 210 70)">
        <rect x="40" y="40" width="330" height="70" rx="8" fill="var(--brand)" stroke="var(--accent)" strokeWidth="4" />
        <rect x="48" y="48" width="314" height="54" rx="5" fill="none" stroke="#f3e6cf" strokeOpacity="0.5" />
        <text x="62" y="68" fill="#f3e6cf" fontSize="13" fontFamily="var(--sans)" fontWeight="700">← {number}</text>
        <text x="205" y="90" fill="#fff" fontSize="32" fontFamily="var(--serif)" fontWeight="700" textAnchor="middle">{road}</text>
        {town ? <text x="350" y="68" fill="var(--accent)" fontSize="11" fontFamily="var(--sans)" fontWeight="700" textAnchor="end" letterSpacing="1">{town.toUpperCase()}</text> : null}
      </g>
      {/* shop sign, pointing the other way */}
      <g transform="rotate(5 210 185)">
        <path d="M60 150 H350 L380 185 L350 220 H60 Z" fill="var(--accent)" stroke="var(--brand)" strokeWidth="4" />
        {name.split("\n").map((line, i, all) => (
          <text key={i} x="210" y={all.length > 1 ? 180 + i * 24 : 193} fill="var(--brand)" fontSize={all.length > 1 ? 20 : 21}
            fontFamily="var(--serif)" fontWeight="700" textAnchor="middle"
            {...(line.length > 18 ? { textLength: 262, lengthAdjust: "spacingAndGlyphs" } : {})}>{line}</text>
        ))}
      </g>
    </svg>
  );
}
