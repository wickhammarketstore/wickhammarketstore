/**
 * Live-site Worker. Static pages come straight from ./out (see wrangler.jsonc);
 * this only runs for /api/* requests.
 */
import { handleSignRequest, type SignEnv } from "../src/lib/cloudinary-sign";

type Env = SignEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/cloudinary-sign") return handleSignRequest(request, env);
    if (pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
