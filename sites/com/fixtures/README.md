# Fixtures

`index.sample.json` is **synthetic sample data**. The pipes in it do not exist.

It is used only by the site's tests and for local development, and only when
`REGISTRY_INDEX` does not point at a real file **and** `ALLOW_SAMPLE_INDEX=1` is set.
Sample builds show a banner on every page, mark every page `noindex`, and must never be deployed.
