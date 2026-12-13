// Search Donors page (FR-06). Filters come from the URL so results can be bookmarked and shared.
document.addEventListener('DOMContentLoaded', async () => {
  const meta = await getMeta(), form = $('#search-form');
  fillSelect($('#s-group'), meta.groups, 'Any group');
  fillSelect($('#s-city'), meta.cities, 'Any city');
  const params = new URLSearchParams(location.search);
  form.blood_group.value = params.get('blood_group') || '';
  form.city.value = params.get('city') || '';

  async function run() {
    const q = new URLSearchParams({ blood_group: form.blood_group.value, city: form.city.value });
    history.replaceState(null, '', '?' + q);
    const list = $('#donor-list');
    try {
      const { count, donors } = await api('/api/donors?' + q);
      $('#result-count').textContent = `${count} ${count === 1 ? 'donor' : 'donors'} found`;
      list.innerHTML = donors.length ? donors.map(d => `<article class="card item">
        <div class="drop" aria-hidden="true"><b>${esc(d.blood_group)}</b></div>
        <div><h3>${esc(d.name)} <span class="sr-only">blood group ${esc(d.blood_group)}</span></h3><p class="mute">${esc(d.area)}, ${esc(d.city)}</p>
        <div class="meta">${d.available ? '<span class="tag ok">Available</span>'
          : d.days_until_eligible ? `<span class="tag wait">Eligible in ${d.days_until_eligible} days</span>` : '<span class="tag expired">Not available</span>'}</div></div>
        </article>`).join('')
        : `<div class="card empty"><h3>No donors match yet</h3><p class="mute">Post a request and matching donors in your city will see it.</p><a class="btn" href="/post-request">Post a request</a></div>`;
      if (donors.some(d => d.available)) list.insertAdjacentHTML('beforeend',
        `<div class="card empty"><h3>Need one of these donors?</h3><p class="mute">Post a request. Matching donors see it and their phone is shared when they accept.</p><a class="btn" href="/post-request">Post a request</a></div>`);
    } catch (e) { $('#result-count').textContent = e.message; list.innerHTML = ''; }
  }
  form.addEventListener('submit', e => { e.preventDefault(); run(); });
  run();
});
