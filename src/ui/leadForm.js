/*
 * Short lead form: inline validation, US phone formatting, loading state and success state.
 * Frontend only. The markup carries data-netlify="true", so on Netlify the same form
 * starts collecting real submissions with no code change: swap fakeSubmit() for the fetch below.
 */
const RULES = {
  name: (v) => (v.trim().length >= 2 ? '' : 'Please enter your name.'),
  phone: (v) => (v.replace(/\D/g, '').length === 10 ? '' : 'Enter a 10-digit phone number.'),
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Enter a valid email address.'),
  type: (v) => (v ? '' : 'Choose a project type.'),
  zip: (v) => (/^\d{5}$/.test(v.trim()) ? '' : 'Enter a 5-digit ZIP code.'),
};

function formatPhone(v) {
  const d = v.replace(/\D/g, '').slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

const fakeSubmit = () => new Promise((res) => setTimeout(res, 1100));
// On Netlify:
// const submit = (form) => fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() });

export function initLeadForm() {
  const form = document.querySelector('[data-lead-form]');
  if (!form) return;
  const submitBtn = form.querySelector('[data-submit]');
  const success = form.querySelector('[data-success]');
  const touched = new Set();

  const phone = form.elements.phone;
  phone.addEventListener('input', () => {
    phone.value = formatPhone(phone.value);
  });
  form.elements.zip.addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 5);
  });

  function check(name) {
    const field = form.elements[name];
    const msg = RULES[name](field.value);
    const out = form.querySelector(`[data-error-for="${name}"]`);
    out.textContent = msg;
    field.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) {
      out.id = `err-${name}`;
      field.setAttribute('aria-describedby', out.id);
    } else field.removeAttribute('aria-describedby');
    field.closest('.field').classList.toggle('is-invalid', !!msg);
    field.closest('.field').classList.toggle('is-valid', !msg && field.value !== '');
    return !msg;
  }

  Object.keys(RULES).forEach((name) => {
    const el = form.elements[name];
    el.addEventListener('blur', () => {
      touched.add(name);
      check(name);
    });
    el.addEventListener('input', () => touched.has(name) && check(name));
    el.addEventListener('change', () => touched.has(name) && check(name));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.elements['bot-field'].value) return;
    const names = Object.keys(RULES);
    names.forEach((n) => touched.add(n));
    const ok = names.map(check).every(Boolean);
    if (!ok) {
      const first = names.find((n) => form.elements[n].getAttribute('aria-invalid') === 'true');
      form.elements[first]?.focus();
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
      return;
    }
    submitBtn.disabled = true;
    form.classList.add('is-loading');
    await fakeSubmit(form);
    form.classList.remove('is-loading');
    const first = form.elements.name.value.trim().split(/\s+/)[0];
    form.querySelector('[data-success-name]').textContent = first || 'there';
    form.classList.add('is-sent');
    success.focus({ preventScroll: true });
  });

  form.querySelector('[data-reset]').addEventListener('click', () => {
    form.reset();
    touched.clear();
    form.querySelectorAll('.field').forEach((f) => f.classList.remove('is-invalid', 'is-valid'));
    form.querySelectorAll('.error').forEach((e) => (e.textContent = ''));
    form.classList.remove('is-sent');
    submitBtn.disabled = false;
    form.elements.name.focus();
  });
}
