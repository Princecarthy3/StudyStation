/** Holiday branding window: 1 Dec – 6 Jan (covers Christmas & New Year). */
export function isHolidaySeason(date = new Date()): boolean {
  const month = date.getMonth(); // 0-based
  const day = date.getDate();
  if (month === 11) return true; // December
  if (month === 0 && day <= 6) return true; // early January
  return false;
}

export function brandLogoFile(date = new Date()): string {
  return isHolidaySeason(date) ? "logo-christmas.png" : "logo.png";
}

export function brandLogoSrc(date = new Date()): string {
  return `/${brandLogoFile(date)}`;
}
