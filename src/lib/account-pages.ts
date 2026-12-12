/**
 * Which desk pages each kind of account may open. A clinic, a diagnostic lab and a dental lab
 * never open each other's pages, even from a typed or old link: the menu hides them and the
 * desk sends the account to its own home. (The API refuses the same requests on its side.)
 */
export type AccountKind = "clinic" | "lab" | "dental_lab";

/** Pages only a diagnostic lab has. */
const LAB_ONLY = ["/app/lab"];

/** Pages only a clinic has: doctors' desk, prescriptions, clinic billing and the rest. */
const CLINIC_ONLY = [
  "/app/walk-in",
  "/app/doctor",
  "/app/rx-library",
  "/app/rx-templates",
  "/app/plans",
  "/app/history",
  "/app/billing",
  "/app/lost-revenue",
  "/app/recall",
  "/app/pharmacy",
  "/app/packages",
  "/app/referrals",
];

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** The home an account lands on when it opens a page that is not its own. */
export function homeFor(kind: AccountKind | null | undefined) {
  return kind === "dental_lab" ? "/dental-lab/dashboard" : "/app";
}

/** Whether this kind of account may open this page. */
export function mayOpenPage(kind: AccountKind | null | undefined, pathname: string) {
  const account = kind ?? "clinic";
  if (under(pathname, "/dental-lab")) return account === "dental_lab";
  if (under(pathname, "/app")) {
    if (account === "dental_lab") return false;
    if (account === "clinic") return !LAB_ONLY.some((prefix) => under(pathname, prefix));
    return !CLINIC_ONLY.some((prefix) => under(pathname, prefix));
  }
  return true;
}
