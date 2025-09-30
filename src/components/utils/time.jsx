
export function timeAgoStrict(rawDate) {
  if (!rawDate) return "1 second ago";
  const d = new Date(rawDate);
  if (isNaN(d)) return "1 second ago";

  const now = Date.now();
  let diffMs = now - d.getTime();

  // If the timestamp is in the future (clock/timezone issues), clamp to 1 minute ago
  if (diffMs < 0) return "1 minute ago";

  const minutes = Math.floor(diffMs / 60000);

  if (minutes < 1) {
    return "1 minute ago";
  }
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"} ago`;
}

// New: TimeSincePost formatter per spec
export function formatElapsed(postTime, nowISO) {
  if (postTime == null || postTime === "") return "—";

  // Normalize input: ISO string or UNIX seconds/ms
  let then;
  if (typeof postTime === "number") {
    then = new Date(postTime > 1e12 ? postTime : postTime * 1000);
  } else {
    const s = String(postTime).trim();
    // If no timezone info present, assume UTC
    then = /Z$/.test(s) || /[+-]\d\d:\d\d$/.test(s) ? new Date(s) : new Date(s + "Z");
  }
  if (isNaN(then)) return "Invalid date";

  const now = nowISO ? new Date(nowISO) : new Date();
  const diffMs = Math.max(0, now - then);

  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 1) return "Just now";
  if (totalMinutes < 60) return `${totalMinutes}m ago`;

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 48) {
    const hours = totalHours;
    const minutes = totalMinutes % 60;
    return minutes ? `${hours}h ${minutes}m ago` : `${hours}h ago`;
  }

  const days = Math.floor(totalHours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
