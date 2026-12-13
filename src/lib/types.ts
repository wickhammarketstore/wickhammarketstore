export type Role = "customer" | "staff";
export type OrderStatus = "placed" | "packed" | "collected";

export interface Store {
  id: string;
  name: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  /** The shop's Facebook page */
  facebook_url?: string | null;
  /** Fixed charge added to every order (0 or missing = none) */
  service_charge?: number | null;
  /** Shown on printed bills, e.g. "481518677" */
  vat_number?: string | null;
  opening_hours: string | null;
  categories: string[];
  logo_url: string | null;
  /** Small mark (e.g. crest) for header, favicon and page watermark */
  icon_url: string | null;
  hero_image_url: string | null;
  cover_image_url: string | null;
  map_url: string | null;
  about: string | null;
  gallery: { url: string; caption?: string }[];
  /** Landing-page lifestyle cards; category links into the shop */
  lifestyle: { image: string; title: string; text?: string; category?: string }[];
  /** "Why shop local" page sections */
  why_shop: { title: string; text: string; image?: string }[];
  /** Decorative background images */
  textures: { paper?: string; waves?: string; /** blurred backdrop for the services band */ counter?: string };
  theme_color: string;
  accent_color: string;
  background_color: string;
  /** Site design: heritage | boutique | market */
  design: "heritage" | "boutique" | "market" | "fresh";
  /** Fresh design: hero slides, trust strip, promo banners, featured category tiles */
  hero_slides: { word: string; title: string; text?: string; bg?: string; items?: string[]; category?: string; href?: string; link?: string }[];
  highlights: { icon?: string; title: string; text?: string }[];
  promos: { title: string; text?: string; note?: string; bg?: string; items?: string[]; category?: string; href?: string; /** photo instead of drawn items */ image?: string }[];
  featured_categories: string[];
  /**
   * Optional image per category for the home "Shop by category" tiles.
   * A string is a full-bleed photo; { image, cutout: true } is a cut-out shown where the icon goes.
   */
  /** Per category: a photo URL, a cut-out, or a few product pack shots (fanned on the tile). */
  category_images: Record<string, string | { image: string; cutout?: boolean } | { products: string[] }>;
  /** Home category cards: short label and one-line note per category */
  category_cards?: Record<string, { label?: string; note?: string }>;
  /** Photo for the home page's "Why shop local?" card (falls back to the first why_shop image) */
  why_image?: string | null;
  /** In-store services (Post Office, lottery, PayPoint...) */
  services: { icon?: string; title: string; text?: string; /** photo tile instead of the icon */ image?: string }[];
  currency: string;
  locale: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  image_url: string | null;
  in_stock: boolean;
  /** Supplier product code (e.g. Booker code); used by the bulk import */
  sku: string | null;
  /** Needs ID (18+) at collection: alcohol, tobacco, vapes */
  age_restricted: boolean;
  /** Pinned by staff into the Best sellers row */
  best_seller: boolean;
  /** Extra photos (side/back of pack), shown after image_url */
  images?: string[];
  /** Supplier product information for the detail view (never hand-written) */
  details?: ProductDetails;
  /** Price after the best live offer (computed in the database; select "*, sale_price") */
  sale_price?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ProductDetails {
  brand?: string;
  pack_size?: string;
  ingredients?: string;
  /** Allergens declared by the supplier (string or list) */
  allergens?: string | string[];
  may_contain?: string;
  serving_size?: string;
  nutrition?: { name: string; per_100?: string; per_serving?: string }[];
  storage?: string;
  country_of_origin?: string;
  dietary?: string[];
  /** Where the information came from, e.g. "Booker" */
  source?: string;
}

/** A discount maintained by staff: a % off a category or a hand-picked list of products. */
export interface Offer {
  id: string;
  title: string;
  subtitle: string | null;
  badge: string | null;
  percent_off: number | null;
  category: string | null;
  product_ids: string[];
  colour: string | null;
  starts_at: string;
  ends_at: string | null;
  active: boolean;
  sort: number;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  price_at_order: number;
  age_restricted: boolean;
  /** Full price when an offer applied */
  was_price: number | null;
}

export interface Order {
  id: string;
  order_number: number;
  customer_id: string;
  customer_name: string | null;
  notes: string | null;
  status: OrderStatus;
  /** Included in total */
  service_charge?: number | null;
  total: number;
  created_at: string;
  packed_at: string | null;
  collected_at: string | null;
  order_items?: OrderItem[];
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Order placed",
  packed: "Packed & ready for pickup",
  collected: "Collected",
};
