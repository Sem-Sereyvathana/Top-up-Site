// Client-side half of "you must sign in to buy".
//
// Any purchase button calls requireLogin() when there's no signed-in user;
// components/SignInPopup.tsx (mounted once in the root layout) listens for
// the event and shows the popup. The server returns 401 + LOGIN_REQUIRED
// from the order APIs as the real lock; isLoginRequired() lets a form
// react to that too (e.g. the session expired mid-visit).
//
// Pure data + a window event — safe to import from any client component.

export const LOGIN_REQUIRED_CODE = "LOGIN_REQUIRED";
export const LOGIN_REQUIRED_EVENT = "sharustore:login-required";
// Fired when the visitor picks "Continue as guest" in the sign-in popup —
// the form that called requireLogin() listens for this and resumes its submit.
export const GUEST_CONTINUE_EVENT = "sharustore:guest-continue";
// Fired when the guest popup is dismissed without choosing (backdrop click /
// Escape) — the waiting form stops and does NOT submit.
export const GUEST_CANCEL_EVENT = "sharustore:guest-cancel";

// Master switch, same idea as PAYMENT_SIMULATION_MODE. In .env (and Render):
//   NEXT_PUBLIC_LOGIN_REQUIRED="false"  -> guests can order without signing in
//   anything else / not set             -> sign-in is required (default)
// It's NEXT_PUBLIC_ so the browser and the server both see the same value.
// Next.js reads it when the app starts/builds, so restart `npm run dev`
// (or redeploy on Render) after changing it.
export const LOGIN_REQUIRED =
  process.env.NEXT_PUBLIC_LOGIN_REQUIRED !== "false";

// Opens the sign-in popup. When allowGuest is true (guest-checkout-able
// game), the popup shows a "Continue as guest" button; choosing it fires
// GUEST_CONTINUE_EVENT, which the calling form listens for to resume.
export function requireLogin(options: { allowGuest?: boolean } = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(LOGIN_REQUIRED_EVENT, {
      // Where to send the visitor back to after they sign in.
      detail: {
        next: window.location.pathname + window.location.search,
        allowGuest: !!options.allowGuest,
      },
    })
  );
}

// Resolves true when the visitor chooses "Continue as guest" in the popup,
// false when they dismiss it without choosing. Resolves false immediately on
// the server (no popup there). Never rejects.
export function waitForGuestContinue(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const cleanup = () => {
      window.removeEventListener(GUEST_CONTINUE_EVENT, onContinue);
      window.removeEventListener(GUEST_CANCEL_EVENT, onCancel);
    };
    const onContinue = () => {
      cleanup();
      resolve(true);
    };
    const onCancel = () => {
      cleanup();
      resolve(false);
    };
    window.addEventListener(GUEST_CONTINUE_EVENT, onContinue);
    window.addEventListener(GUEST_CANCEL_EVENT, onCancel);
  });
}

export function isLoginRequired(res: { status: number }, data: unknown): boolean {
  return (
    res.status === 401 &&
    typeof data === "object" &&
    data !== null &&
    (data as { code?: unknown }).code === LOGIN_REQUIRED_CODE
  );
}
