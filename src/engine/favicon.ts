/** Draws a small ball in the current color and uses it as the page favicon. */
export function setFavicon(color: string): void {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    if (!x) return;
    x.fillStyle = color;
    x.beginPath();
    x.arc(16, 16, 14, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,0.35)';
    x.beginPath();
    x.arc(11, 10, 4, 0, Math.PI * 2);
    x.fill();
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = c.toDataURL('image/png');
  } catch {
    /* ignore */
  }
}
