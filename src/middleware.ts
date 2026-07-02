import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk middleware. Establishes the authenticated session (user + active
 * organization) for every request so server code can resolve the tenant via
 * `auth()`. Tenant resolution itself lives in `src/server/tenant.ts`; the client
 * never supplies a tenant id.
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    // Run on everything except Next internals and static assets, unless referenced in a query.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run on API routes.
    "/(api|trpc)(.*)",
  ],
};
