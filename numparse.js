/* One reader for every number field of the Lab: the valuation page, its drawer, the annual rows, the quick boxes and
   the Buyout form. A number field is a text field with inputmode="decimal" and a data-num mark, so the browser does not
   read the number in its own way (Chrome in English turns "1,5" into 15) and the mouse wheel cannot change it.

   parse(text) gives {ok: true, value} or {ok: false, reason}. A single comma is the decimal sign, as a single point is.
   Spaces at the two ends do not count. Refused: an empty text, a sign or a decimal sign alone, two decimal signs
   ("1.234,5", "1,2,3"), apostrophes ("1'000"), spaces inside the number, any other character, and values that are not
   finite ("1e309"). "-0" gives 0. The exponent form ("1e-7") is accepted, because the page writes small seeds that way.
   check(text, bounds) applies the bounds of the field after the parse. The other functions serve the pages. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LabNum = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const SIGN = /^[+\-−]/;
  const FORM = /^[+\-−]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+\-]?\d+)?$/i;

  function parse(text) {
    if (typeof text === 'number') return finite(text) ? {ok: true, value: text + 0} : {ok: false, reason: 'not finite'};
    const s = String(text == null ? '' : text).trim();
    if (s === '') return {ok: false, reason: 'empty'};
    // What a visitor has typed so far: a sign, a decimal sign, or both, or an exponent without its digits.
    if (/^[+\-−]?[.,]?$/.test(s) || /^[+\-−]?(?:\d+[.,]?\d*|[.,]\d+)e[+\-]?$/i.test(s)) return {ok: false, reason: 'incomplete'};
    if (/\s/.test(s)) return {ok: false, reason: 'space'};
    if (/['’ʼ`]/.test(s)) return {ok: false, reason: 'apostrophe'};
    const marks = s.match(/[.,]/g) || [];
    if (marks.length > 1) return {ok: false, reason: marks.includes('.') && marks.includes(',') ? 'mixed separators' : 'repeated separator'};
    if (!FORM.test(s)) return {ok: false, reason: 'not a number'};
    const value = Number(s.replace(SIGN, sign => sign === '+' ? '' : '-').replace(',', '.'));
    if (!finite(value)) return {ok: false, reason: 'not finite'};
    // value + 0 turns -0 into 0.
    return {ok: true, value: value + 0};
  }

  /* bounds: {min, max, required}. min and max are inclusive, as the min and max attributes of a field.
     An empty text is valid (value null) only when required is false. */
  function check(text, bounds = {}) {
    const r = parse(text);
    if (!r.ok) return r.reason === 'empty' && bounds.required === false ? {ok: true, value: null} : r;
    if (finite(bounds.min) && r.value < bounds.min) return {ok: false, reason: 'below', value: r.value};
    if (finite(bounds.max) && r.value > bounds.max) return {ok: false, reason: 'above', value: r.value};
    return r;
  }

  // A bound as the Lab prints it: the minus sign, no trailing zeros. A tiny positive minimum (0.000001) means "above 0".
  const tiny = v => v > 0 && v < .001;
  const print = (v, unit) => (v < 0 ? '−' : '') + String(Math.abs(v)) + (unit === '%' ? '%' : '');
  /* The limits of a field in words: "above 0", "from −100% to 100%", "−99.99% or more", "100 or less", or "". */
  function limits(bounds = {}, unit = '') {
    const lo = finite(bounds.min) ? bounds.min : null, hi = finite(bounds.max) ? bounds.max : null;
    if (lo != null && tiny(lo)) return hi != null ? 'above 0 and at most ' + print(hi, unit) : 'above 0';
    if (lo != null && hi != null) return 'from ' + print(lo, unit) + ' to ' + print(hi, unit);
    if (lo != null) return print(lo, unit) + ' or more';
    if (hi != null) return print(hi, unit) + ' or less';
    return '';
  }
  /* The message for a refused text. It names the field and its limits. */
  function message(label, result, bounds = {}, unit = '') {
    if (!result || result.ok) return '';
    const range = limits(bounds, unit), wanted = 'a number' + (range ? (/^(above|from)/.test(range) ? ' ' : ' of ') + range : '');
    if (result.reason === 'below' || result.reason === 'above') return label + ' must be ' + range + '.';
    if (result.reason === 'empty' || result.reason === 'incomplete') return label + ': enter ' + wanted + '.';
    return label + ': enter ' + wanted + ', with one decimal sign (2.5 or 2,5) and no thousands separators.';
  }

  /* A number field of a page: its bounds come from its min, max and required attributes, its name from data-label. */
  function bounds(node) {
    const b = {required: !!node.required};
    const lo = node.getAttribute('min'), hi = node.getAttribute('max');
    if (lo != null && lo !== '' && finite(Number(lo))) b.min = Number(lo);
    if (hi != null && hi !== '' && finite(Number(hi))) b.max = Number(hi);
    return b;
  }
  const labelOf = node => node.dataset.label || node.getAttribute('aria-label') || node.name || 'This field';
  /* Read one field and set its validity, so that checkValidity and reportValidity work on a text field.
     A disabled field takes no part. It returns the result of check. */
  /* The iPhone decimal keypad has no minus key: a field that accepts a value below 0 gets the text keyboard (28 Nov 2026). */
  function keypad(node) {
    const b = bounds(node), want = finite(b.min) && b.min >= 0 ? 'decimal' : 'text';
    if (node.getAttribute('inputmode') !== want) node.setAttribute('inputmode', want);
  }
  function field(node) {
    keypad(node);
    const b = bounds(node), r = node.disabled ? {ok: true, value: null} : check(node.value, b);
    const text = r.ok ? '' : message(labelOf(node), r, b, node.dataset.unit || '');
    if (node.validationMessage !== text) node.setCustomValidity(text);
    if (r.ok) node.removeAttribute('aria-invalid'); else node.setAttribute('aria-invalid', 'true');
    return r;
  }
  // The value of a field for a calculation: a number within its bounds, or null.
  const value = node => { const r = check(node.value, bounds(node)); return r.ok ? r.value : null; };
  // The text that a field shows after a valid entry: "1,5" becomes "1.5", "-0" becomes "0", "007" becomes "7".
  const show = text => { const r = parse(text); return r.ok ? String(r.value) : String(text == null ? '' : text); };

  const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  /* A saved draft on load. values: {key: text}. specs: {key: {num, min, max, required, type}}. A value that its field
     would refuse is dropped, so the field keeps its default: a number outside its bounds or that does not parse, an
     empty required number, a date that is not a day, a key that the page does not know, a value that is not text.
     Kept numbers come back in the form the page shows. */
  function cleanDraft(values, specs) {
    const kept = {}, dropped = [];
    for (const [key, raw] of Object.entries(values || {})) {
      const spec = specs[key];
      if (!spec || typeof raw !== 'string') { dropped.push(key); continue; }
      if (spec.num) {
        const r = check(raw, {min: spec.min, max: spec.max, required: spec.required !== false});
        if (!r.ok) { dropped.push(key); continue; }
        kept[key] = r.value == null ? '' : String(r.value);
      } else if (spec.type === 'date') {
        if (raw === '' ? spec.required !== false : !isDay(raw)) { dropped.push(key); continue; }
        kept[key] = raw;
      } else kept[key] = raw;
    }
    return {values: kept, dropped};
  }
  /* A saved draft whose values each pass their field but that together stop the model (a year-10 margin of 0, a
     terminal growth above WACC). q: the values of the draft; defaults: the company defaults; blocks(q): true when the
     model refuses q. It returns the keys to set back to their defaults: the one changed key whose default lets the
     model run, else every changed key when that lets it run, else none (the defaults alone do not run either). */
  function repairDraft(q, defaults, blocks) {
    if (!blocks(q)) return [];
    const changed = Object.keys(q).filter(k => k in defaults && String(q[k] ?? '') !== String(defaults[k] ?? ''));
    for (const key of changed) if (!blocks({...q, [key]: defaults[key]})) return [key];
    const all = {...q};
    changed.forEach(key => { all[key] = defaults[key]; });
    return changed.length && !blocks(all) ? changed : [];
  }

  return {parse, check, limits, message, bounds, field, keypad, value, show, cleanDraft, repairDraft, isDay};
});
