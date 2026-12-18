// Browser side of the contact and partner forms (markup: src/lib/forms.ts). Posts with fetch and asks
// for JSON, so a bad or undelivered submission never leaves the page: what the visitor typed stays in
// the fields, each error shows next to its field, the summary is announced (aria-live) and focus moves
// to the first invalid field. On success the form gives way to the thanks message, which stays.
// Without this script the form posts normally and the function answers with HTML (same markup).

export function enhanceForm(form: HTMLFormElement, sent: HTMLElement, contactEmail: string) {
  const status = form.querySelector<HTMLElement>('.form-status');
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  form.noValidate = true; // the server's messages, shown in place, rather than the browser's bubbles
  let busy = false;

  const control = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`);
  const errorEl = (name: string) => form.querySelector<HTMLElement>(`#${name}-error`);

  function clearField(name: string) {
    control(name)?.removeAttribute('aria-invalid');
    const p = errorEl(name);
    if (p) { p.textContent = ''; p.hidden = true; }
  }
  function clearAll() {
    form.querySelectorAll<HTMLElement>('[aria-invalid]').forEach((el) => clearField(el.getAttribute('name') ?? ''));
    if (status) { status.textContent = ''; status.hidden = true; }
  }
  function show(message: string, errors: Record<string, string>) {
    if (status) { status.hidden = false; status.textContent = message; }
    let first: HTMLElement | null = null;
    // Document order, so focus lands on the first bad field the visitor sees.
    form.querySelectorAll<HTMLInputElement>('input[name], select[name], textarea[name]').forEach((el) => {
      const msg = errors[el.name];
      if (!msg) return;
      el.setAttribute('aria-invalid', 'true');
      const p = errorEl(el.name);
      if (p) { p.textContent = msg; p.hidden = false; }
      first ??= el;
    });
    ((first ?? status) as HTMLElement | null)?.focus();
  }

  // A corrected field loses its error as soon as the visitor changes it.
  form.addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t?.name && t.getAttribute('aria-invalid')) clearField(t.name);
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (busy) return;
    busy = true;
    button?.setAttribute('aria-disabled', 'true');
    clearAll();
    let data: { ok?: boolean; message?: string; errors?: Record<string, string> } = {};
    try {
      const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' } });
      data = await r.json();
    } catch {
      data = { ok: false, message: `We could not send your message. Check your connection and try again, or email ${contactEmail}. What you typed is still in the form.` };
    }
    busy = false;
    button?.removeAttribute('aria-disabled');
    if (data.ok) {
      form.hidden = true;
      sent.classList.add('show');
      sent.focus();
      return;
    }
    show(data.message || `We could not send your message. Please email ${contactEmail}.`, data.errors ?? {});
  });
}
