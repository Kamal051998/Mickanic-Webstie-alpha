export function getCache(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.ttl && Date.now() > parsed.ttl) return null;
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

export function setCache(key, data, ttlMs) {
  try {
    const payload = {
      data,
      ttl: ttlMs ? Date.now() + ttlMs : null,
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // ignore storage issues
  }
}