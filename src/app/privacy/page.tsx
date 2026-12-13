"use client";

import Link from "next/link";
import { useStore, usePageTitle } from "@/lib/store-config";
import { LEGAL_UPDATED } from "@/lib/site";

export default function PrivacyPage() {
  usePageTitle("Privacy policy");
  const { store } = useStore();
  const name = store?.name ?? "the shop";
  const contact = [store?.email, store?.phone].filter(Boolean).join(" or ");
  return (
    <article className="legal card">
      <h1>Privacy policy</h1>
      <p className="muted small">Last updated {LEGAL_UPDATED}</p>

      <h2>Who we are</h2>
      <p>
        This website is run by <strong>{name}</strong>{store?.address ? <>, {store.address}</> : null}. We are the &ldquo;controller&rdquo; of the
        personal information you give us through it. If you have any questions about your information, contact us{contact ? <> at {contact}</> : null}.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your name, email address and a password (stored securely in a scrambled form we can&apos;t read). If you sign in with Google, we receive your name, email address and Google profile picture from Google instead of a password.</li>
        <li><strong>Your orders:</strong> what you ordered, prices, any note you add, when you placed it and its status (placed, packed, collected).</li>
        <li><strong>On your device:</strong> your basket and your signed-in session are kept in your browser&apos;s storage so the site works. We don&apos;t use advertising or tracking cookies, and we don&apos;t use analytics that follow you around the web.</li>
      </ul>
      <p>We don&apos;t take card details online: you pay in the shop when you collect.</p>

      <h2>Why we use it</h2>
      <ul>
        <li>To create and run your account and let you sign in (to provide the service you asked for).</li>
        <li>To prepare your order, show you its progress and hand it over when you collect (to fulfil our agreement with you).</li>
        <li>To keep records the law requires, such as sales records (legal obligation).</li>
        <li>To keep the site secure and prevent misuse (our legitimate interests).</li>
      </ul>
      <p>We don&apos;t sell your information or send you marketing.</p>

      <h2>Age-restricted products</h2>
      <p>
        If you order alcohol, tobacco or nicotine products, we&apos;ll ask to see photo ID when you collect, in line with the law (we follow Challenge 25).
        We look at your ID in the shop; we don&apos;t copy or keep it.
      </p>

      <h2>Who else handles your information</h2>
      <p>We use a small number of trusted services to run the website. They only process your information on our instructions:</p>
      <ul>
        <li><strong>Supabase</strong>: stores your account and orders securely on servers in <strong>London, UK</strong>.</li>
        <li><strong>Cloudflare</strong>: hosts and delivers the website.</li>
        <li><strong>Cloudinary</strong>: stores and delivers product photos (no customer information is sent to it).</li>
        <li><strong>Google</strong>: only if you choose &ldquo;Continue with Google&rdquo; to sign in.</li>
      </ul>
      <p>Some of these companies may process data outside the UK; where they do, they use the legal safeguards the UK requires.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account: until you ask us to close it.</li>
        <li>Order records: up to six years, because we have to keep sales records for tax purposes.</li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask us for a copy of your information, ask us to correct it, or ask us to delete your account. You can also object to how we use it.
        To do any of this, contact us{contact ? <> at {contact}</> : null}. If you&apos;re unhappy with how we&apos;ve handled your information, you can complain to the
        Information Commissioner&apos;s Office (ICO) at <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noreferrer">ico.org.uk</a> or on 0303 123 1113.
      </p>

      <h2>Changes</h2>
      <p>If we change this policy we&apos;ll update the date at the top. See also our <Link href="/terms">terms and conditions</Link>.</p>
    </article>
  );
}
