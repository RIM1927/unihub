// Only same-origin relative paths are allowed as post-auth destinations.
// Rejects protocol-relative (`//x`), backslash tricks (`/\x`), and control characters.
export function safeNext(n: string | null | undefined, fallback = '/account'): string {
  if (!n || n.length > 512) return fallback;
  if (!n.startsWith('/') || n.startsWith('//') || n.includes('\\')) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(n)) return fallback;
  return n;
}
