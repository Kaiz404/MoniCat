/** An MDI icon by its path from `@mdi/js`. It needs no icon table; `Glyph`'s would bring every category icon onto a public page. */
export function MdiIcon({ path, size = 22, className }: { path: string; size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className={className} style={{ flex: 'none' }}>
      <path d={path} fill="currentColor" />
    </svg>
  );
}
