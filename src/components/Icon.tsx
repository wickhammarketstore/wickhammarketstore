/** Small line icons (stroke uses currentColor). */
const PATHS: Record<string, string> = {
  shop: "M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2 M9.5 19.5a1 1 0 1 0 0 .01 M17 19.5a1 1 0 1 0 0 .01",
  orders: "M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z M4 7.5l8 4.5 8-4.5 M12 12v9",
  basket: "M5 9h14l-1.5 10h-11z M9 9l3-5 3 5 M9.5 13v3 M14.5 13v3",
  home: "M4 11 12 4l8 7 M6 9.5V20h12V9.5 M10 20v-5h4v5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20a7.5 7.5 0 0 1 15 0",
  photo: "M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z M4 15.5l4.5-4.5 4 4 2.5-2.5 5 5 M15.5 9.5a1 1 0 1 0 0 .01",
  phone: "M6.6 3.5h2.6l1.3 4.2-1.9 1.2a11 11 0 0 0 6.5 6.5l1.2-1.9 4.2 1.3v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z",
  mail: "M4 6.5h16v11H4z M4 7l8 6 8-6",
  facebook: "M14.5 8H16V5h-2a3.5 3.5 0 0 0-3.5 3.5V11H8.5v3h2v7h3v-7h2.2l.5-3h-2.7V9a1 1 0 0 1 1-1z",
  pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z M12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
};

export function Icon({ name, size = 28 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name].split(" M").map((d, i) => <path key={i} d={i ? "M" + d : d} />)}
    </svg>
  );
}
