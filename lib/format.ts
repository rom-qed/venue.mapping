export function formatAmount(amount: number | null, currency: string): string | null {
  if (amount === null || amount === undefined) return null;
  const whole = Number.isInteger(Number(amount));
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

export function mapEmbedUrl(lat: number, lng: number): string {
  const d = 0.008;
  const bbox = [lng - d, lat - d * 0.6, lng + d, lat + d * 0.6].join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
}

export function directionsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
