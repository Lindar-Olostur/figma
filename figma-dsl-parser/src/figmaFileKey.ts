export function parseFigmaFileKey(input: string): string | null {
  const s = input.trim();
  if (!s) return null;

  if (/^[A-Za-z0-9]{10,80}$/.test(s) && !s.includes("/") && !s.includes("?")) {
    return s;
  }

  let urlString = s;
  if (!/^https?:\/\//i.test(urlString)) {
    urlString = `https://${urlString}`;
  }

  try {
    const u = new URL(urlString);
    const parts = u.pathname.split("/").filter(Boolean);
    const kindIdx = parts.findIndex((p) =>
      ["design", "file", "proto", "make"].includes(p)
    );
    if (kindIdx >= 0 && parts[kindIdx + 1]) {
      const key = parts[kindIdx + 1];
      if (/^[A-Za-z0-9]+$/.test(key)) return key;
    }
  } catch {
    return null;
  }

  return null;
}

export function parseNodeIdFromFigmaUrl(input: string): string | null {
  let urlString = input.trim();
  if (!urlString) return null;
  if (!/^https?:\/\//i.test(urlString)) {
    urlString = `https://${urlString}`;
  }
  try {
    const u = new URL(urlString);
    const raw = u.searchParams.get("node-id");
    if (!raw) return null;
    const decoded = decodeURIComponent(raw);
    return decoded.replace(/-/g, ":");
  } catch {
    return null;
  }
}
