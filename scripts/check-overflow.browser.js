// Page-level horizontal scroll and header height check (W2). Paste into the browser console on a
// page of the built site (npm run build && npm run preview), or run it with a browser tool. It loads
// every page from the sitemap plus the noindex pages in a hidden iframe at each width and reports
// any page whose document scrolls sideways, and the tallest header per width (the goal: <= 72 px
// at 390). An iframe with a classic scrollbar has a viewport 15 px narrower than its width, which
// makes the check stricter than a phone.
(async () => {
  const extra = ['/404.html', '/buy/thank-you/', '/download/'];
  const sitemap = await fetch('/sitemap-0.xml').then((r) => r.text());
  const pages = [...[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname), ...extra];
  const widths = [320, 360, 390, 768, 900, 1024, 1280, 1440];
  const overflow = [], header = {};
  for (const w of widths) {
    for (const p of pages) {
      const f = document.createElement('iframe');
      f.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:844px;border:0;visibility:hidden`;
      f.src = `${p}?w=${w}`;
      await new Promise((r) => { f.onload = r; document.body.appendChild(f); });
      await f.contentDocument.fonts.ready;
      const d = f.contentDocument.documentElement;
      if (d.scrollWidth > d.clientWidth) overflow.push({ width: w, page: p, scrollWidth: d.scrollWidth, clientWidth: d.clientWidth });
      const h = f.contentDocument.querySelector('header.top')?.getBoundingClientRect().height ?? 0;
      header[w] = Math.max(header[w] ?? 0, Math.round(h));
      f.remove();
    }
  }
  const result = { pages: pages.length, widths, overflow, maxHeaderHeight: header };
  console.log(JSON.stringify(result, null, 1));
  return result;
})();
