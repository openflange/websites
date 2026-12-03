// Single source of truth for the three OpenFlange sites and shared brand strings.
export const TAGLINE = 'Different pipes. One standard.';

// NOTE: no `openflange` GitHub organisation exists yet (v0.1 is local-only).
// This is the intended home; change it here if the organisation name differs.
export const GITHUB_URL = 'https://github.com/openflange';

export const SITES = {
  org: {
    key: 'org',
    url: 'https://openflange.org',
    label: 'Standard',
    name: 'Standard',
    description: 'The OpenFlange standard: specifications, schemas, governance and conformance.',
  },
  dev: {
    key: 'dev',
    url: 'https://openflange.dev',
    label: 'Developers',
    name: 'Developers',
    description: 'OpenFlange developer hub: quickstart, CLI, Go SDK, concepts and examples.',
  },
  com: {
    key: 'com',
    url: 'https://openflange.com',
    label: 'Registry',
    name: 'Registry',
    description: 'Community-maintained directory of interoperable OpenFlange pipes.',
  },
};

export const SITE_ORDER = ['org', 'dev', 'com'];

/** Absolute canonical URL for a path on a site. Paths always end with a slash unless they name a file. */
export function canonicalUrl(siteKey, path = '/') {
  const base = SITES[siteKey].url;
  let p = path.startsWith('/') ? path : `/${path}`;
  if (!/\.[a-z0-9]+$/i.test(p) && !p.endsWith('/')) p += '/';
  return base + p;
}

export const MATURITY = {
  proposed: { label: 'Proposed', hint: 'Under discussion; may change or be withdrawn.' },
  experimental: { label: 'Experimental', hint: 'Implemented for feedback; breaking changes are possible.' },
  stable: { label: 'Stable', hint: 'Covered by the compatibility policy.' },
  deprecated: { label: 'Deprecated', hint: 'Scheduled for removal; avoid in new work.' },
};

export const AVAILABILITY = {
  available: { label: 'Available', hint: 'Released and verified.' },
  'in-development': { label: 'In development', hint: 'Being built; not yet released.' },
  planned: { label: 'Planned', hint: 'Not built yet.' },
};
