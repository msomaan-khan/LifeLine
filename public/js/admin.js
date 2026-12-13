// Admin panel: stats, approve/reject requests (FR-15), users and reports (FR-16), settings.
document.addEventListener('DOMContentLoaded', async () => {
  const user = await session;
  if (!user) return (location.href = '/login?next=/admin');
  if (user.role !== 'admin') return (location.href = '/dashboard');
  let tab = 'pending';

  async function stats() {
    const s = await api('/api/admin/stats');
    $('#stats').innerHTML = [['Pending approval', s.pending], ['Open requests', s.open], ['Fulfilled', s.fulfilled], ['Donors', s.donors], ['Open reports', s.reports]]
      .map(([t, n]) => `<div class="card"><b>${n}</b><span class="mute">${t}</span></div>`).join('');
  }

  async function requests() {
    $('#req-tabs').innerHTML = ['pending', 'open', 'accepted', 'fulfilled', 'expired', 'rejected']
      .map(s => `<button class="btn outline small" data-tab="${s}" aria-pressed="${s === tab}">${STATUS[s]}</button>`).join('');
    const { requests } = await api('/api/admin/requests?status=' + tab);
    $('#admin-requests').innerHTML = requests.length ? requests.map(r => `<article class="card item">
      <div class="drop" aria-hidden="true"><b>${esc(r.blood_group)}</b></div>
      <div><h3>${esc(r.hospital)}, ${esc(r.city)}</h3><p class="mute">LL-${1000 + r.id} · ${r.units} unit(s) · by ${esc(r.requester)} (${esc(r.requester_email)})</p>
      ${r.reason ? `<p class="mute">Reason: ${esc(r.reason)}</p>` : ''}
      <div class="meta"><span class="tag ${r.urgency}">${URG[r.urgency]}</span><span class="tag ${r.status}">${STATUS[r.status]}</span></div></div>
      ${r.status === 'pending' ? `<div class="item-actions"><button class="btn" data-decide="approve" data-id="${r.id}">Approve</button><button class="btn outline" data-decide="reject" data-id="${r.id}">Reject</button></div>` : ''}
      </article>`).join('') : `<div class="card empty"><p class="mute">No ${STATUS[tab].toLowerCase()} requests.</p></div>`;
  }

  async function users(q = '') {
    const { users } = await api('/api/admin/users?q=' + encodeURIComponent(q));
    $('#user-rows').innerHTML = users.map(u => `<tr><td>${esc(u.name)}<br><span class="mute">${esc(u.email)}</span></td><td>${esc(u.role)}</td>
      <td>${u.blood_group ? esc(u.blood_group) + ' · ' + esc(u.city) : '–'}</td><td><span class="tag ${u.status}">${STATUS[u.status]}</span></td>
      <td>${u.role === 'admin' ? '' : `<button class="btn outline small" data-user="${u.id}" data-act="${u.status === 'active' ? 'suspend' : 'activate'}">${u.status === 'active' ? 'Suspend' : 'Activate'}</button>
      <button class="btn outline small" data-remove="${u.id}">Remove</button>`}</td></tr>`).join('');
  }

  async function reports() {
    const { reports } = await api('/api/admin/reports');
    $('#report-list').innerHTML = reports.length ? reports.map(r => `<article class="card"><h3>${r.hospital ? 'Request LL-' + (1000 + r.request_id) + ' at ' + esc(r.hospital) : 'Removed request'}</h3>
      <p class="mute">“${esc(r.reason)}” – reported by ${esc(r.reporter)} on ${fmtDate(r.created_at)}</p>
      <div class="meta"><span class="tag ${r.status}">${STATUS[r.status]}</span>${r.request_status ? `<span class="tag ${r.request_status}">Request: ${STATUS[r.request_status]}</span>` : ''}</div>
      ${r.status === 'open' ? `<div class="item-actions"><button class="btn outline small" data-resolve="${r.id}">Mark resolved</button></div>` : ''}</article>`).join('')
      : '<div class="card empty"><p class="mute">No reports.</p></div>';
  }

  async function settings() {
    const s = await api('/api/admin/settings'), f = $('#settings-form');
    f.eligibility_days.value = s.eligibility_days; f.request_hours.value = s.request_hours;
  }

  document.querySelector('main').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.tab) { tab = b.dataset.tab; return requests(); }
      if (b.dataset.decide) { await api(`/api/admin/requests/${b.dataset.id}/${b.dataset.decide}`, { method: 'POST' }); toast(b.dataset.decide === 'approve' ? 'Request approved and now public' : 'Request rejected'); requests(); stats(); }
      if (b.dataset.user) { await api(`/api/admin/users/${b.dataset.user}/${b.dataset.act}`, { method: 'POST' }); toast('User updated'); users($('#uq').value); }
      if (b.dataset.remove) { if (!window.confirm('Remove this user and all their data?')) return; await api(`/api/admin/users/${b.dataset.remove}`, { method: 'DELETE' }); toast('User removed'); users($('#uq').value); stats(); }
      if (b.dataset.resolve) { await api(`/api/admin/reports/${b.dataset.resolve}/resolve`, { method: 'POST' }); toast('Report resolved'); reports(); stats(); }
    } catch (err) { toast(err.message); }
  });
  $('#user-search').addEventListener('submit', e => { e.preventDefault(); users($('#uq').value); });
  $('#settings-form').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    try { await api('/api/admin/settings', { method: 'PUT', body: { eligibility_days: Number(f.eligibility_days.value), request_hours: Number(f.request_hours.value) } }); clearErrors(f); toast('Settings saved'); }
    catch (err) { showErrors(f, err); }
  });
  stats(); requests(); users(); reports(); settings();
});
