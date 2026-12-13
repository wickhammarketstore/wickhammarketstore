/* Original flat grocery icons (100x100 artboard), used by the Fresh design. */
import type { ReactNode } from "react";

const I: Record<string, ReactNode> = {
  apple: (<>
    <path d="M50 30c-6-6-22-8-28 6-6 14 2 36 12 44 6 5 11 3 16 1 5 2 10 4 16-1 10-8 18-30 12-44-6-14-22-12-28-6z" fill="#d63a3a"/>
    <path d="M36 38c-4 4-6 12-4 20" stroke="#fff" strokeOpacity=".5" strokeWidth="4" strokeLinecap="round" fill="none"/>
    <path d="M50 30c0-8 2-14 8-18" stroke="#6b4a2b" strokeWidth="4" strokeLinecap="round" fill="none"/>
    <path d="M56 18c6-6 16-6 20-2-6 6-14 6-20 2z" fill="#3e9b4f"/></>),
  banana: (<>
    <path d="M18 30c4 30 26 50 62 44 4-1 4-6 0-7-26 2-44-12-52-40-2-5-11-4-10 3z" fill="#f4c430"/>
    <path d="M24 34c6 20 22 32 44 34" stroke="#d9a400" strokeWidth="3" fill="none" strokeLinecap="round"/>
    <rect x="16" y="22" width="8" height="10" rx="2" fill="#6b4a2b" transform="rotate(-15 20 27)"/></>),
  tomato: (<>
    <circle cx="50" cy="56" r="30" fill="#e4402f"/>
    <path d="M34 46c4-6 10-8 16-8" stroke="#fff" strokeOpacity=".5" strokeWidth="4" fill="none" strokeLinecap="round"/>
    <path d="M50 28l6 8 10-2-6 8 8 6-10 0-8 6-2-10-10-2 8-6z" fill="#3e9b4f"/></>),
  carrot: (<>
    <path d="M30 30l44 44c4 4-2 10-6 6L24 36c-4-4 2-10 6-6z" fill="#f28c28" transform="rotate(10 50 50)"/>
    <path d="M28 26c-6-8-4-16 2-18 2 8 4 12 8 14-8-2-14 0-16 6 6-4 10-4 12 2" fill="#3e9b4f"/></>),
  bread: (<>
    <path d="M14 50c0-16 16-24 36-24s36 8 36 24c0 6-4 8-8 8v16c0 4-3 6-6 6H28c-3 0-6-2-6-6V58c-4 0-8-2-8-8z" fill="#d89a4e"/>
    <path d="M14 50c0-16 16-24 36-24s36 8 36 24c0 6-4 8-8 8H22c-4 0-8-2-8-8z" fill="#b8722e"/>
    <path d="M36 36l4 10M50 34v12M64 36l-4 10" stroke="#f5d49a" strokeWidth="4" strokeLinecap="round"/></>),
  milk: (<>
    <path d="M34 22h32v10l8 12v38c0 4-3 6-6 6H32c-3 0-6-2-6-6V44l8-12z" fill="#f7f7f2" stroke="#d6d0c2" strokeWidth="2"/>
    <rect x="34" y="14" width="32" height="10" rx="2" fill="#2f7fc1"/>
    <rect x="26" y="52" width="48" height="20" fill="#2f7fc1"/>
    <path d="M36 62c6-6 10 6 16 0s10 6 16 0" stroke="#fff" strokeWidth="3" fill="none"/></>),
  cheese: (<>
    <path d="M14 66L60 26l26 20v20z" fill="#f2c94c"/>
    <path d="M14 66h72v12H14z" fill="#e0b13a"/>
    <circle cx="44" cy="56" r="5" fill="#e0b13a"/><circle cx="62" cy="48" r="4" fill="#e0b13a"/><circle cx="70" cy="60" r="3" fill="#e0b13a"/></>),
  eggs: (<>
    <rect x="12" y="56" width="76" height="24" rx="6" fill="#c9a77c"/>
    <ellipse cx="30" cy="50" rx="12" ry="15" fill="#fbf3e4"/><ellipse cx="52" cy="48" rx="12" ry="15" fill="#f1e2c7"/><ellipse cx="72" cy="50" rx="11" ry="14" fill="#fbf3e4"/>
    <path d="M12 62h76" stroke="#a88456" strokeWidth="3"/></>),
  choc: (<>
    <rect x="22" y="14" width="56" height="72" rx="6" fill="#5a2a1a" transform="rotate(-10 50 50)"/>
    <g transform="rotate(-10 50 50)">{[0, 1, 2].flatMap((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={28 + c * 24} y={20 + r * 20} width="20" height="16" rx="3" fill="#7b3d26"/>))}
      <rect x="22" y="52" width="56" height="34" rx="4" fill="#6b1626"/><rect x="22" y="58" width="56" height="6" fill="#c9a24b"/></g></>),
  crisps: (<>
    <path d="M26 18l6-4 6 4 6-4 6 4 6-4 6 4 6-4 6 4v66l-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4z" fill="#e94b3c"/>
    <ellipse cx="50" cy="52" rx="16" ry="14" fill="#f9d86b"/>
    <path d="M42 50c4-4 12-4 16 0" stroke="#e0a92a" strokeWidth="3" fill="none"/>
    <rect x="30" y="24" width="40" height="8" rx="3" fill="#fff" fillOpacity=".8"/></>),
  can: (<>
    <rect x="30" y="16" width="40" height="70" rx="8" fill="#d63a3a"/>
    <rect x="30" y="16" width="40" height="8" rx="4" fill="#c2c7cc"/><rect x="30" y="78" width="40" height="8" rx="4" fill="#c2c7cc"/>
    <path d="M30 44c14 8 26 0 40 6v10c-14-6-26 2-40-6z" fill="#fff"/>
    <rect x="36" y="28" width="6" height="40" rx="3" fill="#fff" fillOpacity=".35"/></>),
  bottle: (<>
    <path d="M42 10h16v14c8 6 12 14 12 24v34c0 4-3 6-6 6H36c-3 0-6-2-6-6V48c0-10 4-18 12-24z" fill="#2fa36b"/>
    <rect x="42" y="6" width="16" height="8" rx="2" fill="#e94b3c"/>
    <rect x="30" y="50" width="40" height="18" fill="#f7f1e3"/><rect x="36" y="56" width="28" height="6" rx="2" fill="#2fa36b"/>
    <rect x="36" y="28" width="5" height="18" rx="2.5" fill="#fff" fillOpacity=".4"/></>),
  icecream: (<>
    <path d="M34 50l16 40 16-40z" fill="#d9a35b"/><path d="M38 56l24 0M41 64l18 0M44 72l12 0" stroke="#b8802f" strokeWidth="2"/>
    <circle cx="40" cy="42" r="14" fill="#f7b6c2"/><circle cx="60" cy="42" r="14" fill="#fbe8c8"/><circle cx="50" cy="28" r="14" fill="#7b3d26"/></>),
  jar: (<>
    <rect x="28" y="28" width="44" height="58" rx="10" fill="#e4402f"/>
    <rect x="30" y="14" width="40" height="14" rx="3" fill="#c9a24b"/>
    <rect x="28" y="46" width="44" height="22" fill="#f7f1e3"/><rect x="36" y="52" width="28" height="4" rx="2" fill="#6b1626"/><rect x="40" y="59" width="20" height="3" rx="1.5" fill="#6b1626"/></>),
  coffee: (<>
    <path d="M24 36h44v30c0 10-8 18-18 18h-8c-10 0-18-8-18-18z" fill="#f7f1e3" stroke="#6b1626" strokeWidth="4"/>
    <path d="M68 44h6c6 0 8 12 0 14h-6" fill="none" stroke="#6b1626" strokeWidth="4"/>
    <path d="M36 26c-4-6 4-8 0-14M48 26c-4-6 4-8 0-14M60 26c-4-6 4-8 0-14" stroke="#c9a24b" strokeWidth="3" fill="none" strokeLinecap="round"/></>),
  parcel: (<>
    <path d="M18 34l32-14 32 14v36L50 84 18 70z" fill="#d6a96b"/>
    <path d="M18 34l32 14 32-14M50 48v36" stroke="#b8803e" strokeWidth="3" fill="none"/>
    <path d="M34 27l32 14v12" stroke="#e94b3c" strokeWidth="6" fill="none"/>
    <rect x="56" y="56" width="18" height="12" rx="2" fill="#fff" transform="skewY(-20)"/></>),
  envelope: (<>
    <rect x="14" y="28" width="72" height="48" rx="6" fill="#fbf3e4" stroke="#d6c7a8" strokeWidth="2"/>
    <path d="M16 32l34 24 34-24" stroke="#d6c7a8" strokeWidth="3" fill="none"/>
    <rect x="66" y="34" width="12" height="14" rx="1" fill="#e4402f"/><circle cx="72" cy="41" r="3" fill="#fff"/></>),
  card: (<>
    <rect x="22" y="16" width="56" height="70" rx="4" fill="#f7b6c2" transform="rotate(-6 50 50)"/>
    <path d="M50 66c-14-10-20-18-14-26 4-5 10-4 14 2 4-6 10-7 14-2 6 8 0 16-14 26z" fill="#6b1626" transform="rotate(-6 50 50)"/>
    <rect x="30" y="24" width="20" height="4" rx="2" fill="#fff" transform="rotate(-6 50 50)"/></>),
  bone: (<>
    <path d="M28 40a10 10 0 1 1 8-14l28 28a10 10 0 1 1 14 8 10 10 0 1 1-8 14L42 48a10 10 0 1 1-14-8z" fill="#f3e2c3" stroke="#d6bd8f" strokeWidth="2"/></>),
  paw: (<>
    <ellipse cx="50" cy="62" rx="18" ry="15" fill="#6b1626"/>
    <ellipse cx="28" cy="42" rx="8" ry="10" fill="#6b1626"/><ellipse cx="42" cy="30" rx="8" ry="10" fill="#6b1626"/>
    <ellipse cx="58" cy="30" rx="8" ry="10" fill="#6b1626"/><ellipse cx="72" cy="42" rx="8" ry="10" fill="#6b1626"/></>),
  soap: (<>
    <rect x="30" y="36" width="40" height="50" rx="10" fill="#7fc8d9"/>
    <rect x="44" y="20" width="12" height="16" fill="#3d8fb0"/><path d="M44 22h-14v-6h20" fill="#3d8fb0"/>
    <rect x="36" y="52" width="28" height="18" rx="3" fill="#fff" fillOpacity=".8"/>
    <circle cx="74" cy="28" r="5" fill="#bfe6ef"/><circle cx="80" cy="18" r="3" fill="#bfe6ef"/></>),
  roll: (<>
    <rect x="26" y="20" width="48" height="64" rx="6" fill="#fbfaf6" stroke="#d6d0c2" strokeWidth="2"/>
    <ellipse cx="50" cy="20" rx="24" ry="8" fill="#f1ece0" stroke="#d6d0c2" strokeWidth="2"/><ellipse cx="50" cy="20" rx="8" ry="3" fill="#c9b99a"/>
    <path d="M26 50h48M26 66h48" stroke="#e6dfcf" strokeWidth="2" strokeDasharray="3 3"/></>),
  bag: (<>
    <path d="M22 34h56l-4 50H26z" fill="#6b1626"/>
    <path d="M36 36v-6c0-8 6-14 14-14s14 6 14 14v6" stroke="#c9a24b" strokeWidth="5" fill="none"/>
    <rect x="34" y="50" width="32" height="6" rx="3" fill="#c9a24b"/></>),
  glass: (<>
    <path d="M30 16h40l-4 32c-1 10-8 16-16 16s-15-6-16-16z" fill="#f3e6cf" stroke="#c9a24b" strokeWidth="3"/>
    <path d="M33 34h34l-2 14c-1 8-7 12-15 12s-14-4-15-12z" fill="#e3a83a"/>
    <path d="M50 64v16M38 84h24" stroke="#c9a24b" strokeWidth="4" strokeLinecap="round"/></>),
  wine: (<>
    <path d="M42 6h16v20c10 6 14 14 14 26v32c0 4-3 6-6 6H34c-3 0-6-2-6-6V52c0-12 4-20 14-26z" fill="#3b1d2e"/>
    <rect x="42" y="4" width="16" height="10" rx="2" fill="#c9a24b"/>
    <rect x="28" y="50" width="44" height="22" fill="#f3e6cf"/><rect x="36" y="56" width="28" height="4" rx="2" fill="#6b1626"/><rect x="40" y="63" width="20" height="3" rx="1.5" fill="#6b1626"/>
    <rect x="34" y="30" width="5" height="16" rx="2.5" fill="#fff" fillOpacity=".25"/></>),
  beer: (<>
    <rect x="30" y="18" width="40" height="68" rx="8" fill="#e3a83a"/>
    <rect x="30" y="18" width="40" height="8" rx="4" fill="#c2c7cc"/><rect x="30" y="78" width="40" height="8" rx="4" fill="#c2c7cc"/>
    <rect x="30" y="40" width="40" height="22" fill="#6b1626"/><path d="M38 51h24" stroke="#c9a24b" strokeWidth="4" strokeLinecap="round"/>
    <rect x="36" y="28" width="5" height="40" rx="2.5" fill="#fff" fillOpacity=".35"/></>),
  ticket: (<>
    <path d="M14 30h72v12a8 8 0 0 0 0 16v12H14V58a8 8 0 0 0 0-16z" fill="#f4c430" transform="rotate(-8 50 50)"/>
    <path d="M62 30v40" stroke="#d9a400" strokeWidth="3" strokeDasharray="4 4" transform="rotate(-8 50 50)"/>
    <circle cx="38" cy="50" r="10" fill="#6b1626" transform="rotate(-8 50 50)"/><path d="M34 50l3 3 6-6" stroke="#fff" strokeWidth="3" fill="none" transform="rotate(-8 50 50)"/></>),
  terminal: (<>
    <rect x="28" y="12" width="44" height="76" rx="10" fill="#2d3436"/>
    <rect x="34" y="20" width="32" height="22" rx="3" fill="#7fc8d9"/>
    {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={35 + c * 11} y={50 + r * 11} width="8" height="7" rx="2" fill="#dfe6e9"/>))}
    <path d="M40 32h20" stroke="#fff" strokeWidth="3" strokeLinecap="round"/></>),
  globe: (<>
    <circle cx="44" cy="46" r="30" fill="#3d8fb0"/>
    <path d="M22 36c10 4 14 0 20 6s-2 12 4 16 10-2 14 4M50 18c-4 6 2 10 8 10s10 6 8 12" stroke="#a7d8e6" strokeWidth="4" fill="none" strokeLinecap="round"/>
    <circle cx="70" cy="70" r="18" fill="#c9a24b"/><path d="M76 63c-2-4-12-4-12 2s12 4 12 10-10 6-12 2M70 58v24" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round"/></>),
  pencil: (<>
    <path d="M24 76l6-22 40-40 16 16-40 40z" fill="#f4c430"/>
    <path d="M70 14l16 16 6-6c3-3 3-7 0-10l-6-6c-3-3-7-3-10 0z" fill="#e4402f"/>
    <path d="M24 76l6-22 16 16z" fill="#f3d6a8"/><path d="M24 76l3-10 7 7z" fill="#2d3436"/></>),
  clock: (<><circle cx="50" cy="50" r="32" fill="#fff" stroke="currentColor" strokeWidth="6"/><path d="M50 32v20l12 8" stroke="currentColor" strokeWidth="6" fill="none" strokeLinecap="round"/></>),
  pound: (<><circle cx="50" cy="50" r="32" fill="#fff" stroke="currentColor" strokeWidth="6"/><path d="M60 36c-2-6-16-6-16 4v24h18M38 52h16M38 64h24" stroke="currentColor" strokeWidth="6" fill="none" strokeLinecap="round"/></>),
  pin: (<><path d="M50 88S24 62 24 42a26 26 0 0 1 52 0c0 20-26 46-26 46z" fill="#fff" stroke="currentColor" strokeWidth="6"/><circle cx="50" cy="42" r="9" fill="currentColor"/></>),
  heart: (<><path d="M50 82C26 64 14 50 18 36c4-12 20-16 32-2 12-14 28-10 32 2 4 14-8 28-32 46z" fill="#fff" stroke="currentColor" strokeWidth="6" strokeLinejoin="round"/></>),
  leaf: (<><path d="M18 80C18 40 46 18 84 16c0 40-24 66-62 66z" fill="#3e9b4f"/><path d="M22 78C40 60 54 44 74 26" stroke="#2c7a3b" strokeWidth="4" fill="none"/></>),
};

export type GroceryIconName = keyof typeof I;
export const GROCERY_ICONS = Object.keys(I);

export function GroceryIcon({ name, size = 64, className }: { name: string; size?: number; className?: string }) {
  const art = I[name] ?? I.bag;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true">
      {art}
    </svg>
  );
}

/** A representative icon for a shop category (by keyword), so any store's categories get one. */
export function iconForCategory(category: string | null | undefined): string {
  const c = (category ?? "").toLowerCase();
  const rules: [RegExp, string][] = [
    [/fruit|veg/, "apple"], [/chill|dairy|milk|fresh/, "milk"], [/bak|bread/, "bread"], [/frozen|ice/, "icecream"],
    [/cupboard|grocer|tin|pantry/, "jar"], [/biscuit|snack|crisp/, "crisps"], [/chocolate|sweet|confection/, "choc"],
    [/soft drink|drink|juice|water/, "bottle"], [/^spirits?$|whisk|vodka|gin\b|rum\b/, "glass"], [/beer|wine|cider|spirit|alcohol/, "wine"], [/coffee|tea/, "coffee"],
    [/household|clean/, "roll"], [/health|beauty|toilet|baby/, "soap"], [/pet|dog|cat/, "paw"],
    [/post|station|card|gift/, "envelope"],
  ];
  return rules.find(([re]) => re.test(c))?.[1] ?? "bag";
}

/** Soft pastel tile colour per category, stable across visits. */
export function pastelFor(category: string): string {
  const P = ["#fde8e4", "#fdf1d6", "#e4f2e4", "#e3eef8", "#efe6f7", "#fbe5ee", "#e6f4f1", "#f6eddc"];
  let h = 0;
  for (const ch of category) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return P[h % P.length];
}

/** Icon for a specific product: by name keywords first, then by its category. */
export function iconForProduct(name: string, category: string | null | undefined): string {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/milk|latte|yazoo|alpro|oatly|frappuccino|lactofree|custard/, "milk"], [/cheese|cheestring/, "cheese"],
    [/vodka|gin\b|whisky|whiskey|rum\b|bacardi|captain morgan|grouse|jura|glen moray|teacher|martini|schnapps|cream liqueur|carthys|smirnoff|jack daniel|dragon soop|au vodka/, "glass"],
    [/wine|chardonnay|pinot|shiraz|malbec|moscato|sauvignon|lambrini|blush|echo falls|hardys|yellow tail|i heart|isla negra/, "wine"],
    [/lager|beer|carlsberg|stella|heineken|budweiser|foster|peroni|corona|cobra|moretti|asahi|san miguel|cruzcampo|madr|amstel|red stripe|guinness|desperados|cider|kopparberg|thatchers|strongbow|weston/, "beer"],
    [/banana/, "banana"], [/apple(?! ?&)|apples/, "apple"], [/tomato(?! sauce| ketchup| puree| soup)/, "tomato"],
    [/carrot/, "carrot"], [/grape|cucumber|lettuce|garlic|peas|sweetcorn|veg/, "leaf"],
    [/ice cream|haagen|häagen|ice tub|ice cubes/, "icecream"],
    [/bread|loaf|eccles|flapjack|yorkshire|pie\b|cake|cheesecake/, "bread"],
    [/chocolate|choc|cadbury|galaxy|kitkat|kit kat|maltesers|aero|twirl|wispa|lion|kinder|bounty|snickers|mars|rolo|buttons|nutella|terry|daim|flake|picnic|crunchie|boost|double decker|minstrels|munchies|after eight|reese/, "choc"],
    [/crisp|pringles|doritos|walkers|hoops|monster munch|wotsits|discos|skips|squares|cheetos|popcorn|crunchies|space raiders|rashers|wheels/, "crisps"],
    [/coffee|nescaf|coffee mate|hot choc/, "coffee"],
    [/cola|coke|pepsi|fanta|sprite|tango|monster|relentless|red bull|rio|vimto|dr pepper|mountain dew|cream soda|ginger beer|energy|can\b|cans/, "can"],
    [/water|juice|lucozade|powerade|oasis|ribena|robinsons|cordial|tonic|squash|isotonic|lemonade|tizer|volvic|ka |concentrate/, "bottle"],
    [/dog|bakers|cesar|winalot|butcher|dental|chews/, "bone"], [/cat\b|felix|dreamies|go-cat|purina|litter|catsan/, "paw"],
    [/tissue|toilet|kitchen roll|kitchen towel|towel|roll\b|bags|liners|scourer|bleach|capsules|persil|surf/, "roll"],
    [/soap|shampoo|handwash|toothpaste|mouthwash|shower|spray|wipes|nappies|denture|paracetamol|ibuprofen/, "soap"],
    [/sauce|soup|ketchup|puree|purée|jar|dolmio|patak|ben's|colman|spice|turmeric|cinnamon|coriander|ginger|chilli|curry powder|salt|noodle|pot noodle|rice|flour|sugar|beans|mix\b|cornflour|bicarb|condensed|weetabix|fibre|nutri-grain/, "jar"],
    [/card|paper|envelope/, "envelope"],
    [/sweet|haribo|maynard|starburst|skittles|squashies|fruitella|mentos|polo|trebor|mints|werther|riesen|eclairs|fudge|candy|sour|pastilles|pencils|gummy|randoms|chews|biscuit|digestive|cookie|hobnob|bourbon|jaffa|cracker|wafer|teacake|penguin|oreo|wagon wheel|kind |brunch/, "choc"],
  ];
  return rules.find(([re]) => re.test(n))?.[1] ?? iconForCategory(category);
}
