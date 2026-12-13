"use client";

/** The basket icon currently on screen: the phone tab bar's Basket tab, or the header Basket link. */
function basketTarget(): HTMLElement | null {
  for (const sel of ['.tabbar a[href="/cart"] .tab-icon', ".site-header .cart-link"]) {
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
    }
  }
  return null;
}

/**
 * "Fly into the basket": a copy of the product picture arcs from the product to the basket icon,
 * which then gives a little bounce. Skipped for people who prefer reduced motion.
 */
export function flyToBasket(source: Element | null | undefined) {
  if (!source || typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = basketTarget();
  const pic = source.querySelector("img, svg") ?? source;
  if (!target) return;
  const from = pic.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width || !to.width) return;

  const size = Math.min(from.width, from.height, 120);
  const ghost = pic.cloneNode(true) as HTMLElement;
  Object.assign(ghost.style, {
    position: "fixed", left: `${from.left + from.width / 2 - size / 2}px`, top: `${from.top + from.height / 2 - size / 2}px`,
    width: `${size}px`, height: `${size}px`, objectFit: "contain", zIndex: "2000", pointerEvents: "none", margin: "0",
    borderRadius: "16px", background: "#fff", boxShadow: "0 10px 24px rgba(36,22,26,.25)", padding: "6px", boxSizing: "border-box",
  });
  ghost.setAttribute("aria-hidden", "true");
  document.body.appendChild(ghost);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const lift = Math.min(160, Math.abs(dy) * 0.35 + 60); // arc height
  const anim = ghost.animate(
    [
      { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(0.7) rotate(-8deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.18) rotate(-14deg)`, opacity: 0.4 },
    ],
    { duration: 720, easing: "cubic-bezier(.45,.05,.4,1)" },
  );
  anim.onfinish = () => {
    ghost.remove();
    target.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(0.92)" }, { transform: "scale(1)" }],
      { duration: 420, easing: "ease-out" },
    );
  };
}
