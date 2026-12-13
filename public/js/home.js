// Home page: blood-group chips + city -> Search page; live critical request with countdown; latest requests.
document.addEventListener('DOMContentLoaded', async () => {
  const meta = await getMeta();
  const chips = $('#hero-chips'), hidden = $('#hero-group');
  chips.innerHTML = meta.groups.map(g => `<button type="button" class="chip" data-g="${g}" aria-pressed="false">${g}</button>`).join('');
  chips.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    $$('.chip', chips).forEach(c => c.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', on); hidden.value = on ? b.dataset.g : '';
  });
  fillSelect($('#hero-city'), meta.cities, 'Any city');

  const { requests } = await api('/api/requests?limit=6');
  $('#home-requests').innerHTML = requests.length
    ? requests.slice(0, 3).map(r => requestCard(r, `<a class="btn outline" href="/requests">I can donate</a>`)).join('')
    : `<div class="card empty"><h3>No open requests right now</h3><p class="mute">Good news. Check back later.</p></div>`;

  const top = requests.find(r => r.urgency === 'critical') || requests[0];
  if (!top) return;
  const live = $('#live-card');
  live.innerHTML = `<span class="tag ${top.urgency}">${URG[top.urgency]} request</span>
    <div class="head"><div class="drop" aria-hidden="true"><b>${esc(top.blood_group)}</b></div><div><h2 class="h3">${esc(top.hospital)}</h2>
    <p class="mute">${esc(top.city)}, ${top.units} ${top.units > 1 ? 'units' : 'unit'} of ${esc(top.blood_group)} needed</p></div></div>
    <p class="mute">Expires in</p><p class="countdown" id="countdown">--:--:--</p>
    <a class="btn" href="/requests">See active requests</a>`;
  live.hidden = false;
  const end = new Date(top.expires_at.replace(' ', 'T') + 'Z');
  const pad = n => String(n).padStart(2, '0');
  const tick = () => {
    const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
    $('#countdown').textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`;
  };
  tick(); setInterval(tick, 1000);
});
