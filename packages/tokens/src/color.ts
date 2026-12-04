/**
 * Colour maths. No design values live here — only the conversions that let
 * `brand.ts` hold one hex per brand colour and derive everything else.
 *
 * Why hex is the source and HSL is derived: a brand hex is what a brand book
 * and a Figma file both give you, and it is exact. An HSL triplet is what CSS
 * needs in order to compose an alpha (`bg-primary/90`) and to run the
 * derived-border trick. Rounding the triplet to integers loses the hex: the
 * public website writes `--primary: 324 100% 20%`, which renders `#66003D` —
 * one step of red away from the brand's `#67003D`. One decimal place
 * round-trips exactly, so the generator keeps one.
 */

export type Hsl = { h: number; s: number; l: number };

const round = (n: number, places = 1): number => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

export function hexToHsl(hex: string): Hsl {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const int = parseInt(m[1], 16);
  const r = ((int >> 16) & 255) / 255;
  const g = ((int >> 8) & 255) / 255;
  const b = (int & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;

  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  return { h: round(h), s: round(s * 100), l: round(l * 100) };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sN = s / 100;
  const lN = l / 100;
  const k = (n: number): number => (n + h / 30) % 12;
  const a = sN * Math.min(lN, 1 - lN);
  const f = (n: number): number => lN - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number): string =>
    Math.round(255 * x)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

/** The space-separated form Tailwind and CSS custom properties want. */
export function hslTriplet(hex: string): string {
  const { h, s, l } = hexToHsl(hex);
  return `${h} ${s}% ${l}%`;
}

/**
 * Relative luminance, per WCAG 2.1. Used by the contrast test, which is the
 * only thing standing between a token change and an unreadable screen for a
 * 70-year-old reader.
 */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const int = parseInt(m[1], 16);
  const channel = (c: number): number => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const r = channel((int >> 16) & 255);
  const g = channel((int >> 8) & 255);
  const b = channel(int & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1–21. AA body text needs 4.5, large text and UI need 3. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return round((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05), 2);
}

/**
 * `fg` at `alpha` composited over `bg`, as a solid hex. The website writes
 * `border-marzi-maroon/10`; native has no alpha-over-whatever-is-behind, so the
 * token is the solid colour that alpha produces over the surface it sits on.
 */
export function mix(fg: string, bg: string, alpha: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(fg, i) * alpha + ch(bg, i) * (1 - alpha)));
  return `#${out
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}
