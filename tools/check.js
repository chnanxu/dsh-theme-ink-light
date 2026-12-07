(() => {
  const band = document.querySelector('[data-ink-band]');
  const optics = document.getElementById('ink-light-optics');
  const cs = getComputedStyle(document.body);
  const get = (n) => cs.getPropertyValue(n).trim();
  return JSON.stringify({
    entry: window.__DSH_BOOT__.entries.some((e) => e.id === 'dsh-theme-ink-light'),
    style: !!document.getElementById('ink-light-style'),
    optics: optics ? optics.getAttribute('data-ink-optics') : null,
    webgpu: optics ? optics.dataset.inkWebgpu : null,
    webgl2: optics ? optics.dataset.inkWebgl2 : null,
    dark: document.body.hasAttribute('data-ds-dark-theme'),
    tokens: {
      bgBase: get('--dsw-alias-bg-base'),
      brand: get('--dsw-alias-brand-primary'),
      label: get('--dsw-alias-label-primary'),
      sidebar: get('--dsw-specific-sidebar-fill'),
    },
    band: band
      ? {
          phase: band.getAttribute('data-phase'),
          cells: band.querySelectorAll('.ink-cell').length,
          width: Math.round(band.getBoundingClientRect().width),
          radius: getComputedStyle(band).borderRadius,
          backdrop: getComputedStyle(band).backdropFilter,
        }
      : null,
    composers: document.querySelectorAll('[data-ink-band]').length,
  });
})()
