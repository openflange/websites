// Helpers over the availability data file (sites/dev/src/data/availability.json is the single source).
const ALLOWED = new Set(['available', 'in-development', 'planned']);

export function statusOf(data, section, key) {
  const s = data?.[section]?.[key]?.status;
  return ALLOWED.has(s) ? s : 'planned';
}

/** Optional custom pill text for an entry (the status still drives the colour). */
export function labelOf(data, section, key) {
  const l = data?.[section]?.[key]?.label;
  return typeof l === 'string' && l.trim() ? l : undefined;
}

/** Group tools for the status strip: {available: [...], 'in-development': [...], planned: [...]} */
export function groupTools(data, keys) {
  const groups = { available: [], 'in-development': [], planned: [] };
  for (const key of keys ?? Object.keys(data.tools)) {
    const t = data.tools[key];
    if (!t) continue;
    groups[statusOf(data, 'tools', key)].push({ name: t.name, note: t.note });
  }
  return groups;
}
