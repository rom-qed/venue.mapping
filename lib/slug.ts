import { randomBytes } from "node:crypto";

export function slugify(text: string, max = 48): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

/** Hard-to-guess page address: readable part + 6 random hex characters. */
export function proposalSlug(title: string): string {
  return `${slugify(title) || "venue-mapping"}-${randomBytes(3).toString("hex")}`;
}
