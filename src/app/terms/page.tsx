"use client";

import Link from "next/link";
import { useStore, usePageTitle } from "@/lib/store-config";
import { LEGAL_UPDATED } from "@/lib/site";

export default function TermsPage() {
  usePageTitle("Terms and conditions");
  const { store } = useStore();
  const name = store?.name ?? "the shop";
  const contact = [store?.phone, store?.email].filter(Boolean).join(" or ");
  return (
    <article className="legal card">
      <h1>Terms and conditions</h1>
      <p className="muted small">Last updated {LEGAL_UPDATED}</p>

      <h2>About these terms</h2>
      <p>
        These terms apply when you order through this website for collection from <strong>{name}</strong>
        {store?.address ? <>, {store.address}</> : null}. By placing an order you agree to them. Your legal rights as a consumer are not affected.
      </p>

      <h2>Your account</h2>
      <p>You need an account to order. Keep your sign-in details private; you&apos;re responsible for orders placed from your account.</p>

      <h2>Ordering</h2>
      <ul>
        <li>Placing an order is a request to reserve the items for collection. We&apos;ll prepare it and mark it <strong>Packed &amp; ready</strong> on the website when you can collect.</li>
        <li>Items are subject to availability. If something has run out, we&apos;ll tell you when you collect and you won&apos;t pay for it.</li>
        <li>We may decline or cancel an order (for example, if a price was shown incorrectly or an item is unavailable).</li>
      </ul>

      <h2>Prices and payment</h2>
      <ul>
        <li>Prices are in pounds sterling and include VAT where it applies.</li>
        <li>The price you pay is the price shown when you placed the order, including any offer running at the time.</li>
        <li><strong>You pay in the shop when you collect.</strong> No payment is taken online.</li>
      </ul>

      <h2>Collecting your order</h2>
      <ul>
        <li>Please collect during our opening hours, after your order shows as <strong>Packed &amp; ready</strong>.</li>
        <li>Orders are held until the end of the next day we&apos;re open. After that we may return the items to the shelves.</li>
        <li>Please check your items when you collect. If anything is wrong, tell us there and then.</li>
      </ul>

      <h2>Age-restricted products</h2>
      <p>
        Alcohol, tobacco, nicotine and vape products are only sold to people aged 18 or over. We follow <strong>Challenge 25</strong>: if you look under 25
        you&apos;ll be asked for valid photo ID (passport, photo driving licence or a PASS-card). The person collecting must show it. If they can&apos;t, or if we
        believe the products are being bought for someone under 18, we&apos;ll refuse to sell those items and you won&apos;t be charged for them.
      </p>

      <h2>Changing or cancelling</h2>
      <p>To change or cancel an order before you collect it, contact us{contact ? <> on {contact}</> : null}. There&apos;s nothing to refund, because you haven&apos;t paid yet.</p>

      <h2>Product information</h2>
      <p>
        Photos are for illustration and packaging can change. Always read the label before eating or drinking a product, especially if you have an allergy;
        ask us in the shop if you need ingredient or allergen information before ordering.
      </p>

      <h2>Our responsibility</h2>
      <p>
        We&apos;re responsible for losses you suffer that are a foreseeable result of us breaking these terms or failing to use reasonable care. We don&apos;t
        exclude liability where it would be unlawful to do so. Nothing here affects your statutory rights.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the law of England and Wales.</p>

      <p>How we look after your information is explained in our <Link href="/privacy">privacy policy</Link>.</p>
    </article>
  );
}
