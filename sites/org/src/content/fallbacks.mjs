// Website fallbacks, shown only while the authoritative document is missing from the spec repository.
// They summarise the approved project baseline; they are not the governing documents themselves.
export const DOCS = {
  governance: {
    title: 'Governance',
    lead: 'Who decides what goes into the standard, and how you can change it.',
    candidates: ['GOVERNANCE.md', 'governance.md', 'docs/governance.md', 'governance/README.md'],
    next: [{ href: '/rfcs/', label: 'RFCs', desc: 'Propose a change to the standard.' }, { href: '/licensing/', label: 'Licensing', desc: 'What you may do with the text, schemas and code.' }],
    fallback: `
## How decisions are made

OpenFlange is **founder-led** during the v0.1 drafts. Decisions are made in public: substantial changes go through a written RFC, and every change to a specification is a pull request that anyone can read and comment on.

## How to change the standard

1. Open an issue describing the problem — the problem first, not the solution.
2. For anything that changes behaviour, write an RFC as a pull request to the specification repository.
3. Accepted RFCs are implemented as changes to the versioned specification, its JSON Schemas and its conformance fixtures, and recorded in the changelog.

## Maturity and compatibility

Every specification and feature is labelled **proposed**, **experimental**, **stable** or **deprecated**. The v0.1 contracts are experimental: breaking changes are possible and will be listed in the changelog. Runners must reject mandatory features they do not understand rather than guess.

## What is not decided yet

- A contribution policy and a brand policy exist only as drafts for review.
- Trademark clearance for the name has **not** been obtained.
- There is no foundation or steering committee; the governance model will be revisited before a 1.0 release.
`,
  },
  conformance: {
    title: 'Conformance',
    lead: 'How an implementation shows that it follows the specifications — with tests anyone can run.',
    candidates: ['CONFORMANCE.md', 'conformance.md', 'conformance/README.md', 'docs/conformance.md'],
    next: [{ href: '/test/v0.1/', label: 'Portable test format', desc: 'The file format the fixtures use.' }, { href: '/specs/', label: 'Specifications' }],
    fallback: `
## What conformance means

An implementation conforms to a specification when it passes that specification's portable fixtures and rejects what the specification says must be rejected. Conformance is claimed per specification and per version — for example “pipe v0.1 and pipeline v0.1” — never as a single badge.

## What the fixtures cover

The conformance suite is being written alongside the v0.1 drafts. It is planned to cover:

- manifests and safe parsing, including the required attribution link
- pipeline graphs: branching, joins, nested composition, optional ports
- lossless conversion, ordering, cancellation and backpressure
- errors and explicit error routing, permissions, lockfiles
- the CLI protocol and the HTTP Pipe Protocol

## How to run it

Fixtures are ordinary portable test files (\`tests/*.test.yaml\`) that any runner can execute. With the reference CLI, once it is released:

\`\`\`bash
openflange test ./conformance
\`\`\`

## Honest status

No implementation has been certified, and there is no certification programme. The suite and the reference runner are in development; this page will list real results when they exist.
`,
  },
  changelog: {
    title: 'Changelog',
    lead: 'Every change to a published specification, newest first.',
    candidates: ['CHANGELOG.md', 'changelog.md', 'docs/changelog.md'],
    next: [{ href: '/specs/', label: 'Specifications' }, { href: '/rfcs/', label: 'RFCs', desc: 'Changes under discussion.' }],
    fallback: `
## v0.1 — draft

The first drafts of the pipe, pipeline, CLI, HTTP and registry specifications are being written. Nothing has been released, so there are no changes to list yet.

Once drafts are published, each entry here will say which specification changed, whether the change is breaking, and which RFC introduced it.
`,
  },
  brand: {
    title: 'Brand policy',
    draft: true,
    lead: 'How the OpenFlange name and mark may be used. This is a draft for review, not a legal grant.',
    candidates: ['BRAND.md', 'brand.md', 'BRAND-POLICY.md', 'TRADEMARK.md', 'TRADEMARKS.md', 'docs/brand.md', 'policies/brand.md'],
    next: [{ href: '/licensing/', label: 'Licensing' }, { href: '/governance/', label: 'Governance' }],
    fallback: `
> [!WARNING]
> **Trademark status: not yet cleared.** “OpenFlange” is a working name. No trademark search or registration has been completed, and this draft grants no trademark rights.

## Intent of the policy

- Anyone may say truthfully that their software **implements** or **is compatible with** a named version of an OpenFlange specification.
- The mandatory attribution link in every pipe manifest — a visible Markdown link to \`https://openflange.org/\` — is always permitted and never implies endorsement.
- The name and mark should not be used in a way that suggests a product *is* OpenFlange, or is endorsed or certified by the project.

## The mark

The mark is a flange face: a bolt circle around one shared bore. It is original artwork made for this project. Until the brand policy is approved, please do not redistribute modified versions of it.

## What is still open

The final policy, the licence for the artwork and the name itself all depend on trademark clearance, which has not happened.
`,
  },
  licensing: {
    title: 'Licensing',
    lead: 'Different kinds of material carry different licences, so that each can be reused the way it needs to be.',
    candidates: ['LICENSING.md', 'licensing.md', 'LICENSES.md', 'docs/licensing.md'],
    next: [{ href: '/brand/', label: 'Brand policy (draft)' }, { href: '/governance/', label: 'Governance' }],
    fallback: `
| Material | Licence | Why |
|---|---|---|
| Software, JSON Schemas, code examples | Apache-2.0 | Use it in anything, with a patent grant. |
| Specifications and documentation | CC BY 4.0 | Quote, translate and build on the text with attribution. |
| Metadata contributed to the registry | CC0-1.0 | An index anyone can copy without asking. |

## Pipes keep their own licences

The registry lists pipes; it does not relicense them. Each pipe author chooses a licence, and the registry shows it. CC0 applies only to the registry entry (the metadata), not to third-party documentation or code that an entry points to.

## Trademarks

Licences for text and code do not grant trademark rights. Trademark clearance has not been obtained; see the [draft brand policy](/brand/).
`,
  },
  compatibility: {
    title: 'Compatibility policy',
    lead: 'What may change between versions of a specification, and what a runner must do with features it does not know.',
    candidates: ['COMPATIBILITY.md', 'compatibility.md', 'docs/compatibility.md'],
    next: [{ href: '/changelog/', label: 'Changelog' }, { href: '/specs/', label: 'Specifications' }],
    fallback: `
## Versions

Each specification is versioned on its own and identified by a string such as \`openflange.org/pipe/v0.1\`. A file always states which version it was written for.

## Maturity

Features are labelled **proposed**, **experimental**, **stable** or **deprecated**. Everything in v0.1 is experimental unless stated otherwise, and window framing is proposed. Experimental features can change in a breaking way; such changes are listed in the changelog.

## Unknown features

A runner rejects a mandatory feature it does not understand instead of guessing. Namespaced \`x-\` extensions are allowed and ignored by runners that do not know them.
`,
  },
  contributing: {
    title: 'Contributing',
    lead: 'How to report a problem with the standard or propose a change to it.',
    candidates: ['CONTRIBUTING.md', 'contributing.md', 'docs/contributing.md'],
    next: [{ href: '/rfcs/', label: 'RFCs' }, { href: '/governance/', label: 'Governance' }],
    fallback: `
## Start with the problem

Open an issue that describes what you were trying to do and where the specification got in the way. Changes that alter behaviour then go through an [RFC](/rfcs/).

## Licences for contributions

Specification text is contributed under CC BY 4.0; schemas and code under Apache-2.0; registry metadata under CC0-1.0. The contribution policy itself is a draft for review.
`,
  },
};
