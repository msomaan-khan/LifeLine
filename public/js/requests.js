// Active Requests page: list, donor "I can donate" (FR-09) and "Report" (FR-14).
document.addEventListener('DOMContentLoaded', async () => {
  const meta = await getMeta(), form = $('#req-filter'), user = await session;
  fillSelect($('#r-group'), meta.groups, 'Any group');
  fillSelect($('#r-city'), meta.cities, 'Any city');

  async function load() {
    const q = new URLSearchParams({ blood_group: form.blood_group.value, city: form.city.value });
    const { requests } = await api('/api/requests?' + q);
    $('#req-count').textContent = `${requests.length} open ${requests.length === 1 ? 'request' : 'requests'}`;
    $('#request-list').innerHTML = requests.length ? requests.map(r => {
      let actions = user?.role === 'donor'
        ? `<button class="btn outline" data-donate="${r.id}">I can donate</button>`
        : user ? '' : `<a class="btn outline" href="/login?next=/requests">Log in to respond</a>`;
      if (user) actions += `<button class="btn outline small" data-report="${r.id}">Report</button>`;
      return requestCard(r, actions);
    }).join('') : `<div class="card empty"><h3>No open requests match</h3><p class="mute">Try another blood group or city.</p></div>`;
  }

  $('#request-list').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.donate) {
        const r = await api(`/api/requests/${b.dataset.donate}/respond`, { method: 'POST', body: { action: 'accepted' } });
        b.textContent = 'Accepted'; b.disabled = true; toast(r.message);
      }
      if (b.dataset.report) {
        const reason = window.prompt('What is wrong with this request?');
        if (!reason) return;
        const r = await api(`/api/requests/${b.dataset.report}/report`, { method: 'POST', body: { reason } });
        toast(r.message);
      }
    } catch (err) { toast(err.message); }
  });
  form.addEventListener('submit', e => { e.preventDefault(); load(); });
  load();
});
