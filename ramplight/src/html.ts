// Auto-escaping HTML templates. Every interpolated value is escaped unless it is a SafeHtml
// produced by `html` itself or explicitly wrapped with `raw` (only for trusted, static markup).

export class SafeHtml {
  readonly value: string;
  constructor(value: string) {
    this.value = value;
  }
  toString(): string {
    return this.value;
  }
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

export function escapeHtml(input: unknown): string {
  return String(input).replace(/[&<>"'`]/g, (c) => ESCAPES[c]!);
}

function render(value: unknown): string {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return escapeHtml(value);
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0] ?? '';
  for (let i = 0; i < values.length; i++) out += render(values[i]) + (strings[i + 1] ?? '');
  return new SafeHtml(out);
}

export function raw(trusted: string): SafeHtml {
  return new SafeHtml(trusted);
}

/** Only allow http(s) URLs in href/src attributes built from user data. */
export function safeUrl(input: string | null | undefined): string {
  if (!input) return '';
  try {
    const u = new URL(input);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

/** Accepts #rgb / #rrggbb only, so it can be placed in a style attribute safely. */
export function safeColor(input: string | null | undefined, fallback = '#1d3557'): string {
  return input && /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(input) ? input : fallback;
}
