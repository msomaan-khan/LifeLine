// Role dashboard. Donor: availability, eligibility timer, incoming requests, history, profile.
// Requester: my requests with status, accepted donors' phones, fulfil and renew, profile.
document.addEventListener('DOMContentLoaded', async () => {
  const user = await session;
  if (!user) return (location.href = '/login?next=/dashboard');
  if (user.role === 'admin') return (location.href = '/admin');
  const meta = await getMeta();
  const body = $('#dash-body');

  async function render() {
    const p = await api('/api/me/profile');
    const links = p.role === 'donor'
      ? [['overview', 'Dashboard'], ['incoming', 'Incoming requests'], ['history', 'Donation history'], ['profile', 'Edit profile']]
      : [['overview', 'My requests'], ['profile', 'Edit profile']];
    $('#side').innerHTML = links.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('') + (p.role === 'requester' ? '<a href="/post-request">Post request</a>' : '');
    body.innerHTML = (p.role === 'donor' ? await donorView(p) : await requesterView(p)) + profileForm(p);
    wireProfile(p);
  }

  // ---------- Donor ----------
  async function donorView(p) {
    const [inc, hist] = await Promise.all([api('/api/me/incoming'), api('/api/me/history')]);
    const total = p.eligibility_days, left = p.days_until_eligible, C = 326.7;
    const offset = left ? (C * left / total).toFixed(1) : 0;
    const ring = `<svg width="130" height="130" viewBox="0 0 130 130" role="img" aria-label="${left} days left">
      <circle class="ring-bg" cx="65" cy="65" r="52"/><circle class="ring-fg" cx="65" cy="65" r="52" stroke-dasharray="${C}" stroke-dashoffset="${offset}" transform="rotate(-90 65 65)"/>
      <text class="ring-text" x="65" y="74" text-anchor="middle">${left || '✓'}</text></svg>`;
    const hiddenMsg = inc.hidden_reason === 'eligibility' ? `You are in your recovery period, so requests are hidden for ${inc.days_until_eligible} more days.`
      : inc.hidden_reason === 'unavailable' ? 'You are marked as not available, so requests are hidden. Turn on availability to see them.' : '';
    return `<section id="overview"><div class="sec-head first"><h1 class="page-title">Welcome back, ${esc(p.name.split(' ')[0])}</h1>
      <div class="avail"><span id="avail-label">Donation availability</span>
      <button class="switch" id="avail-switch" role="switch" aria-checked="${Boolean(p.available)}" aria-labelledby="avail-label"></button></div></div>
      <div class="card ring-card">${ring}<div><h2>${left ? `Eligible again in ${left} days` : 'You can donate now'}</h2>
      <p class="mute">Blood group ${esc(p.blood_group)} · ${esc(p.area)}, ${esc(p.city)} · Last donation: ${p.last_donation ? fmtDate(p.last_donation) : 'none recorded'}</p></div></div></section>
      ${inc.accepted?.length ? `<section><div class="sec-head"><h2>Requests you accepted</h2></div><div class="grid one">${inc.accepted.map(a => `<article class="card">
        <h3>${esc(a.blood_group)} at ${esc(a.hospital)}, ${esc(a.city)}</h3><p class="mute">Requester: ${esc(a.requester)} · <a href="tel:${esc(a.requester_phone)}">${esc(a.requester_phone)}</a></p>
        <p class="mute">They can also see your phone number now.</p></article>`).join('')}</div></section>` : ''}
      <section id="incoming"><div class="sec-head"><h2>Incoming requests</h2><span class="mute">Matching your group and city</span></div>
      <div class="grid one" id="incoming-list">${hiddenMsg ? `<div class="card empty"><p class="mute">${hiddenMsg}</p></div>`
        : inc.requests.length ? inc.requests.map(r => requestCard(r, `<button class="btn" data-respond="accepted" data-id="${r.id}">Accept</button><button class="btn outline" data-respond="declined" data-id="${r.id}">Decline</button>`)).join('')
        : '<div class="card empty"><p class="mute">No matching requests right now. Thank you for being ready.</p></div>'}</div></section>
      <section id="history"><div class="sec-head"><h2>Donation history</h2></div><div class="card table-wrap">${hist.donations.length
        ? `<table><thead><tr><th scope="col">Date</th><th scope="col">Hospital</th><th scope="col">Units</th></tr></thead><tbody>${hist.donations.map(d => `<tr><td>${fmtDate(d.donated_on)}</td><td>${esc(d.hospital)}</td><td>${d.units}</td></tr>`).join('')}</tbody></table>`
        : '<p class="mute">No donations recorded yet.</p>'}</div></section>`;
  }

  // ---------- Requester ----------
  async function requesterView(p) {
    const { requests } = await api('/api/requests/mine');
    const card = r => `<article class="card"><div class="item"><div class="drop" aria-hidden="true"><b>${esc(r.blood_group)}</b></div>
      <div><h3>${esc(r.hospital)}, ${esc(r.city)}</h3><p class="mute">LL-${1000 + r.id} · ${r.units} ${r.units > 1 ? 'units' : 'unit'} · posted ${fmtDate(r.created_at)}</p>
      <div class="meta"><span class="tag ${r.status}">${STATUS[r.status]}</span><span class="tag ${r.urgency}">${URG[r.urgency]}</span>
      ${['open', 'accepted', 'pending'].includes(r.status) ? `<span class="mute">Expires in ${timeLeft(r.expires_at)}</span>` : ''}</div></div></div>
      ${r.donors.length ? `<h4>Donors who accepted</h4><ul class="donor-list">${r.donors.map(d => `<li>${esc(d.name)} (${esc(d.area)}, ${esc(d.city)}) · <a href="tel:${esc(d.phone)}">${esc(d.phone)}</a></li>`).join('')}</ul>` : ''}
      <div class="item-actions">
      ${r.status === 'accepted' ? `<label class="sr-only" for="don-${r.id}">Donor who gave blood</label><select id="don-${r.id}">${r.donors.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select><button class="btn" data-fulfil="${r.id}">Mark fulfilled</button>` : ''}
      ${['open', 'accepted', 'expired'].includes(r.status) ? `<button class="btn outline" data-renew="${r.id}">Renew ${r.status === 'expired' ? '(needs approval again)' : ''}</button>` : ''}
      </div></article>`;
    return `<section id="overview"><div class="sec-head first"><h1 class="page-title">My requests</h1><a class="btn" href="/post-request">Post a new request</a></div>
      <div class="grid one">${requests.length ? requests.map(card).join('') : '<div class="card empty"><h3>No requests yet</h3><p class="mute">Post a request and it will appear here with its status.</p></div>'}</div></section>`;
  }

  // ---------- Profile (both roles) ----------
  function profileForm(p) {
    const donor = p.role === 'donor';
    return `<section id="profile"><div class="sec-head"><h2>Edit profile</h2></div>
      <form class="card" id="profile-form" novalidate><div class="form-error" id="form-error" role="alert" hidden></div>
      <div class="f2"><div class="field"><label for="name">Full name</label><input id="name" name="name" value="${esc(p.name)}"></div>
      <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" value="${esc(p.phone)}"></div></div>
      ${donor ? `<div class="f2"><div class="field"><label for="blood_group">Blood group</label><select id="blood_group" name="blood_group"></select></div>
      <div class="field"><label for="city">City</label><select id="city" name="city"></select></div></div>
      <div class="f2"><div class="field"><label for="area">Area</label><input id="area" name="area" value="${esc(p.area)}"></div>
      <div class="field"><label for="last_donation">Last donation date</label><input id="last_donation" name="last_donation" type="date" value="${esc(p.last_donation || '')}"></div></div>
      <div class="field"><label class="checkbox"><input type="checkbox" name="available" ${p.available ? 'checked' : ''}>Available to donate</label></div>` : ''}
      <div class="row"><button class="btn" type="submit">Save profile</button><button class="btn outline" type="button" id="delete-account">Delete account</button></div>
      </form></section>`;
  }

  function wireProfile(p) {
    const form = $('#profile-form');
    if (p.role === 'donor') {
      fillSelect(form.blood_group, meta.groups, 'Select'); form.blood_group.value = p.blood_group;
      fillSelect(form.city, meta.cities, 'Select'); form.city.value = p.city;
    }
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const d = formData(form); d.available = !!form.available?.checked;
      try { const r = await api('/api/me/profile', { method: 'PUT', body: d }); toast(r.message); render(); }
      catch (err) { showErrors(form, err); }
    });
    $('#delete-account').addEventListener('click', async () => {
      if (!window.confirm('Delete your account and all your data? This cannot be undone.')) return;
      await api('/api/me/profile', { method: 'DELETE' }); location.href = '/';
    });
  }

  // One click handler for all dashboard buttons.
  body.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.id === 'avail-switch') {
        const on = b.getAttribute('aria-checked') !== 'true';
        await api('/api/me/availability', { method: 'PATCH', body: { available: on } });
        toast(on ? 'You are visible to matching requests' : 'You are hidden from requests');
        await render(); $('#avail-switch')?.focus(); return;
      }
      if (b.dataset.respond) {
        const r = await api(`/api/requests/${b.dataset.id}/respond`, { method: 'POST', body: { action: b.dataset.respond } });
        toast(r.message); return render();
      }
      if (b.dataset.fulfil) {
        const donor_id = Number($('#don-' + b.dataset.fulfil).value);
        await api(`/api/requests/${b.dataset.fulfil}/fulfil`, { method: 'POST', body: { donor_id } });
        toast('Marked fulfilled. Thank you!'); return render();
      }
      if (b.dataset.renew) {
        await api(`/api/requests/${b.dataset.renew}/renew`, { method: 'POST' });
        toast('Request renewed'); return render();
      }
    } catch (err) { toast(err.message); }
  });

  render().catch(err => (body.innerHTML = `<p class="form-error">${esc(err.message)}</p>`));
});