// Stable, human-readable string IDs such as "proj-corner-market-site" or
// "req-20261213-a1b2".

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function randomSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

/**
 * Build a new id with the given prefix. When `name` is given the id is
 * prefix-slug (e.g. proj-bakery-app), otherwise prefix-date-random.
 * `existing` is a Set (or array) of ids that must not be reused.
 */
export function newId(prefix, name, existing = []) {
  const taken = existing instanceof Set ? existing : new Set(existing);
  let base;
  if (name && slugify(name)) {
    base = `${prefix}-${slugify(name)}`;
    if (!taken.has(base)) return base;
  } else {
    const now = new Date();
    const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    base = `${prefix}-${d}`;
  }
  let id;
  do id = `${base}-${randomSuffix()}`;
  while (taken.has(id));
  return id;
}

/** All ids currently used anywhere in the dataset (projects, nested records, ...). */
export function allIds(data) {
  const ids = new Set();
  const add = (x) => x && x.id && ids.add(x.id);
  for (const p of data.projects || []) {
    add(p);
    (p.contacts || []).forEach(add);
    (p.blockers || []).forEach(add);
    (p.changelog || []).forEach(add);
  }
  for (const key of ['requests', 'features', 'suggestions', 'gapDecisions', 'portfolio']) {
    (data[key] || []).forEach(add);
  }
  return ids;
}
