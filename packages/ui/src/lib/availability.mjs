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

/**
 * Group tools for the status strip: {available: [...], 'in-development': [...], planned: [...]}.
 * `t` is the shared UI translator (useUi(Astro).t): names and notes come from tools.<key> in the UI dictionary.
 */
export function groupTools(data, keys, t) {
  const groups = { available: [], 'in-development': [], planned: [] };
  for (const key of keys ?? Object.keys(data.tools)) {
    if (!data.tools[key]) continue;
    groups[statusOf(data, 'tools', key)].push({ name: t(`tools.${key}.name`), note: t(`tools.${key}.note`) });
  }
  return groups;
}
