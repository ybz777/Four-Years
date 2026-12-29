/** Resolve a public asset for both the dev server and a packaged file:// build. */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}${path.replace(/^\//, '')}`;
}
