export function landingUrl() {
  return process.env.NEXT_PUBLIC_LANDING_URL ?? "http://localhost:3000";
}

export function adminUrl() {
  return process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3003";
}
