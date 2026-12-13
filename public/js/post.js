// Post Request page (FR-07). Client-side check for quick feedback; the server validates again.
document.addEventListener('DOMContentLoaded', async () => {
  const user = await session;
  if (!user) { $('#need-login').hidden = false; return; }
  if (user.role !== 'requester') { $('#wrong-role').hidden = false; return; }
  $('#post-area').hidden = false;
  const meta = await getMeta(), form = $('#post-form');
  fillSelect(form.blood_group, meta.groups, 'Select');
  fillSelect(form.city, meta.cities, 'Select');

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = formData(form);
    const errors = {};
    if (!data.blood_group) errors.blood_group = 'Choose the patient’s blood group.';
    if (!data.hospital.trim()) errors.hospital = 'Enter the hospital name.';
    if (!data.city) errors.city = 'Choose a city.';
    if (!(data.units >= 1 && data.units <= 6)) errors.units = 'Units must be between 1 and 6.';
    if (Object.keys(errors).length) return showErrors(form, { message: 'Please fix the highlighted fields.', errors });
    try {
      const r = await api('/api/requests', { method: 'POST', body: { ...data, units: Number(data.units) } });
      $('#post-area').hidden = true; $('#post-done').hidden = false;
      $('#post-ref').textContent = `Reference ${r.reference}. An admin will review it shortly.`;
      scrollTo(0, 0);
    } catch (err) { showErrors(form, err); }
  });
});
