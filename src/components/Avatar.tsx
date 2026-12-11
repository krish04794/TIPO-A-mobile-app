/** Deterministic monogram tile for a company (identity only — no data encoded in the hue). */
export default function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const words = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
  return (
    <span
      className="avatar"
      aria-hidden
      style={{
        width: size, height: size, fontSize: size * 0.36,
        background: `linear-gradient(140deg, hsl(${hue} 32% 24%), hsl(${(hue + 40) % 360} 30% 15%))`,
        color: `hsl(${hue} 55% 82%)`,
      }}
    >
      {initials}
    </span>
  );
}
