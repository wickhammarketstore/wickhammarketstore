import OrderDetail from "./OrderDetail";

// Static export emits one shell page ("_"); Cloudflare Pages rewrites every
// /admin/orders/<id> to it (public/_redirects) and the client reads the real id.
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page() {
  return <OrderDetail />;
}
