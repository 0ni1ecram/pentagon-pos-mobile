export function formatMoney(amount: number, currency = "Tsh"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return `${currency} ${formatted}`;
}

export function generateSku(category: string, name: string): string {
  // Fixed bug from original site: uppercase BEFORE stripping non-letters
  const cat =
    category
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 4) || "GEN";
  const words = name
    .replace(/[^a-zA-Z0-9]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.slice(0, 2).toUpperCase())
    .join("");
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${cat}-${words || "IT"}-${rand}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
