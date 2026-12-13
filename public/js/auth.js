// Login and Register pages (FR-01, FR-03).
document.addEventListener('DOMContentLoaded', async () => {
  const next = new URLSearchParams(location.search).get('next');
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null; // no open redirects
  const goHome = u => (location.href = safeNext || (u.role === 'admin' ? '/admin' : '/dashboard'));

  const login = $('#login-form');
  if (login) login.addEventListener('submit', async e => {
    e.preventDefault();
    const d = formData(login);
    if (!d.email || !d.password) return showErrors(login, { message: 'Enter your email and password.', errors: {} });
    try { goHome(await api('/api/auth/login', { method: 'POST', body: d })); }
    catch (err) { showErrors(login, err); }
  });

  const reg = $('#register-form');
  if (!reg) return;
  const meta = await getMeta();
  fillSelect(reg.blood_group, meta.groups, 'Select');
  fillSelect(reg.city, meta.cities, 'Select');
  const role = new URLSearchParams(location.search).get('role');
  if (role === 'requester') reg.role.value = 'requester';
  const toggle = () => { $('#donor-fields').hidden = reg.role.value !== 'donor'; };
  $$('input[name="role"]', reg).forEach(r => r.addEventListener('change', toggle)); toggle();
  reg.addEventListener('submit', async e => {
    e.preventDefault();
    try { goHome(await api('/api/auth/register', { method: 'POST', body: formData(reg) })); }
    catch (err) { showErrors(reg, err); }
  });
});
