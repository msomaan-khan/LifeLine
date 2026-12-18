// Shared helpers used on every page: API calls, escaping, header login state, menu, toast, form errors.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Escape text before putting it into HTML (prevents XSS from user-entered data).
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// fetch wrapper: sends/receives JSON and throws an Error carrying the server's message and field errors.
async function api(url, options = {}) {
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
  });
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed.');
    err.status = res.status; err.errors = data.errors || {};
    throw err;
  }
  return data;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3000);
}

const fillSelect = (sel, items, placeholder) => {
  sel.innerHTML = `<option value="">${esc(placeholder)}</option>` + items.map(i => `<option>${esc(i)}</option>`).join('');
};

let metaCache;
const getMeta = async () => (metaCache ||= await api('/api/meta'));

// Show server validation errors next to each field and in a summary box.
function showErrors(form, err) {
  clearErrors(form);
  const box = $('#form-error', form);
  if (box) { box.textContent = err.message; box.hidden = false; }
  Object.entries(err.errors || {}).forEach(([name, msg]) => {
    const input = form.elements[name];
    if (!input || !input.id) return;
    input.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p');
    p.className = 'field-error'; p.id = input.id + '-err'; p.textContent = msg;
    input.setAttribute('aria-describedby', p.id);
    input.insertAdjacentElement('afterend', p);
  });
  const first = $('[aria-invalid="true"]', form);
  (first || box)?.focus?.();
}
function clearErrors(form) {
  $$('.field-error', form).forEach(e => e.remove());
  $$('[aria-invalid]', form).forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
  const box = $('#form-error', form); if (box) box.hidden = true;
}

const formData = form => Object.fromEntries(new FormData(form).entries());

const URG = { critical: 'Critical', urgent: 'Urgent', planned: 'Planned' };
const STATUS = { pending: 'Pending approval', open: 'Open', accepted: 'Accepted', fulfilled: 'Fulfilled', expired: 'Expired', rejected: 'Rejected', active: 'Active', suspended: 'Suspended', resolved: 'Resolved' };

function timeLeft(iso) {
  const ms = new Date(iso.replace(' ', 'T') + 'Z') - Date.now();
  if (ms <= 0) return 'Expired';
  const h = Math.floor(ms / 3600000);
  return h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} hours` : `${Math.ceil(ms / 60000)} minutes`;
}
const fmtDate = d => new Date(d.replace(' ', 'T')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// Card used on Home, Active Requests and dashboards. `actions` is trusted HTML built by our own code.
function requestCard(r, actions = '') {
  return `<article class="card item"><div class="drop" aria-hidden="true"><b>${esc(r.blood_group)}</b></div>
    <div><h3>${esc(r.hospital)}</h3><p class="mute"><span class="sr-only">Blood group ${esc(r.blood_group)}, </span>${esc(r.city)}, ${r.units} ${r.units > 1 ? 'units' : 'unit'}</p>
    <div class="meta"><span class="tag ${esc(r.urgency)}">${URG[r.urgency]}</span><span class="mute">Expires in ${timeLeft(r.expires_at)}</span></div></div>
    ${actions ? `<div class="item-actions">${actions}</div>` : ''}</article>`;
}

// Current user, loaded once per page.
const session = api('/api/auth/me').then(d => d.user).catch(() => null);

document.addEventListener('DOMContentLoaded', async () => {
  const menu = $('#menu-btn'), nav = $('#main-nav');
  const compact = window.matchMedia('(max-width: 1060px)');
  function setOpen(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.addEventListener('click', () => {
    const open = !nav.classList.contains('open');
    setOpen(open);
    // The navigation precedes its toggle in the document.
    if (open) nav.querySelector('a')?.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      setOpen(false);
      menu.focus();
    }
  });
  function dismissOutside(event) {
    if (!nav.contains(event.target) && !menu.contains(event.target)) setOpen(false);
  }
  document.addEventListener('focusin', dismissOutside);
  document.addEventListener('click', dismissOutside);
  compact.addEventListener('change', () => {
    const focused = nav.contains(document.activeElement);
    setOpen(false);
    if (compact.matches && focused) menu.focus();
  });
  const user = await session;
  if (user) {
    $('#auth-out').hidden = true; $('#auth-in').hidden = false;
    $('#user-link').textContent = user.name.split(' ')[0];
    $('#admin-link').hidden = user.role !== 'admin';
  } else {
    // Reuse the signed-out actions hidden by the compact header.
    for (const link of $$('#auth-out a.wide-only')) {
      const item = link.cloneNode(true);
      item.className = 'compact-auth';
      nav.append(item);
    }
  }
  $('#logout-btn').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; });
});
