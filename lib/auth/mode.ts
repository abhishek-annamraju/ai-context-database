/** Login is hidden unless REQUIRE_LOGIN=1: visitors get a guest session automatically. */
export const loginRequired = () => process.env.REQUIRE_LOGIN === "1";
export const entryUrl = (next: string) => (loginRequired() ? `/login?next=${encodeURIComponent(next)}` : `/api/auth/auto?next=${encodeURIComponent(next)}`);
