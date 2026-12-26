const ACTIVE_DOT_COLOR = '#3B82F6';
const INACTIVE_DOT_COLOR = '#71717A';

export function buildKestrelFaviconSvg(active: boolean): string {
  const dotColor = active ? ACTIVE_DOT_COLOR : INACTIVE_DOT_COLOR;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">',
    '<rect width="64" height="64" rx="14" fill="#09090B"/>',
    '<g transform="translate(15 12) scale(1.5)">',
    '<path d="M4 5.5L11.5 12L4 18.5V5.5Z" fill="#FBBF24"/>',
    '<path d="M12.5 12L20 4.5V10.5L15.2 12L20 13.5V19.5L12.5 12Z" fill="#FBBF24" fill-opacity="0.88"/>',
    '</g>',
    '<circle cx="12" cy="52" r="10.5" fill="#09090B"/>',
    `<circle cx="12" cy="52" r="7" fill="${dotColor}"/>`,
    '</svg>',
  ].join('');
}

export function setFaviconActive(active: boolean): void {
  if (typeof document === 'undefined') return;
  const svg = buildKestrelFaviconSvg(active);
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][data-kestrel-favicon]');
  if (!link) {
    // Remove static icon links so browsers immediately pick up the updated data URI
    const existing = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]');
    existing.forEach((el) => el.parentNode?.removeChild(el));
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    link.setAttribute('data-kestrel-favicon', 'true');
    document.head.appendChild(link);
  }

  if (link.href !== dataUri) {
    link.href = dataUri;
  }
}
