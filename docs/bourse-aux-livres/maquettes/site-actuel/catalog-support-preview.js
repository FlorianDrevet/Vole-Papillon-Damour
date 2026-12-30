// Interactions de la maquette de recherche. Les exemples sont fictifs.
(() => {
  const examples = {
    dvd: [{title: 'La traversée', detail: 'DVD · coffret de 2 disques', available: true}],
    vinyles: [
      {title: 'Lumières de nuit', detail: 'Ensemble du matin · 33⅓ tours · 30 cm', speed: '1', available: true},
      {title: 'Les anciens chemins', detail: 'Orchestre des rives · 78 tours · gomme-laque', speed: '3', available: false},
    ],
  };
  let support = 'livres';
  let speed = '';
  let exhausted = false;
  function render() {
    document.documentElement.dataset.catalogSupport = support;
    document.querySelectorAll('[data-preview-support]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.previewSupport === support)));
    document.querySelectorAll('.media-preview').forEach(node => node.remove());
    if (support === 'livres') return;
    const results = document.querySelector('.results-column');
    if (!results) return;
    const section = document.createElement('section');
    section.className = 'media-preview';
    const heading = document.createElement('h1'); heading.textContent = support === 'dvd' ? 'DVD' : 'Vinyles';
    section.append(heading);
    const filters = document.createElement('div'); filters.className = 'media-preview-filters';
    if (support === 'vinyles') {
      const label = document.createElement('label'); label.textContent = 'Vitesse ';
      const select = document.createElement('select');
      for (const [value, text] of [['', 'Toutes'], ['0', 'Inconnue'], ['1', '33⅓ tours'], ['2', '45 tours'], ['3', '78 tours'], ['4', '16⅔ tours'], ['5', 'Autre']])
        select.add(new Option(text, value, false, value === speed));
      select.addEventListener('change', () => { speed = select.value; render(); });
      label.append(select); filters.append(label);
    }
    const label = document.createElement('label');
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = exhausted;
    check.addEventListener('change', () => { exhausted = check.checked; render(); });
    label.append(check, ' Inclure les épuisés'); filters.append(label); section.append(filters);
    const cards = document.createElement('div'); cards.className = 'media-preview-cards';
    const query = document.querySelector('.search-form input[name="query"]')?.value?.trim().toLocaleLowerCase('fr') || '';
    const items = examples[support].filter(item => (exhausted || item.available) &&
      (!speed || support !== 'vinyles' || item.speed === speed) && (!query || (item.title + ' ' + item.detail).toLocaleLowerCase('fr').includes(query)));
    for (const item of items) {
      const card = document.createElement('button'); card.className = 'media-preview-card';
      const cover = document.createElement('span'); cover.className = 'media-preview-cover'; cover.textContent = support === 'dvd' ? 'DVD' : 'Vinyles';
      const title = document.createElement('h2'); title.textContent = item.title;
      const detail = document.createElement('p'); detail.textContent = item.detail;
      const status = document.createElement('p'); status.textContent = item.available ? 'Disponible' : 'Épuisé';
      card.append(cover, title, detail, status);
      card.addEventListener('click', () => {
        const dialog = document.createElement('dialog');
        const h = document.createElement('h2'); h.textContent = item.title;
        const p = document.createElement('p'); p.textContent = item.detail + ' · ' + status.textContent;
        const close = document.createElement('button'); close.textContent = 'Retour aux résultats';
        close.addEventListener('click', () => dialog.close());
        dialog.addEventListener('close', () => { dialog.remove(); card.focus(); });
        dialog.append(h, p, close); document.body.append(dialog); dialog.showModal();
      });
      cards.append(card);
    }
    if (!items.length) cards.textContent = 'Aucun résultat pour ce support.';
    section.append(cards); results.before(section);
  }
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-preview-support]');
    if (!button) return;
    support = button.dataset.previewSupport; speed = ''; render();
  });
  document.addEventListener('submit', event => {
    if (support !== 'livres' && event.target.matches('.search-form')) { event.preventDefault(); render(); }
  });
  document.addEventListener('input', event => {
    if (!event.target.matches?.('.search-form input[name="query"]')) return;
    document.querySelectorAll('.search-form input[name="query"]').forEach(input => { input.value = event.target.value; });
  });
})();
