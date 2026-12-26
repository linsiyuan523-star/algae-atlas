# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and releases use [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Give rotifers (2,047 species) and cladocerans (775 species) separate entries under Live feeds, with whole-card details, search and CSV export. The two public catalogues serve 1,269 attributed images on demand. Link-only material remains external.

- Add the public global copepod catalogue under Live feeds with 15,187 entries, field records, search and CSV exports. Keep externally linked figures off the site.
- Serve small preview images in both catalogues and load full-resolution media on demand. The microalgae catalogue now displays references for 6,407 records with 57 additional credited images.

- Publish Compact 12 at the existing uncultured microalgae route with all 8,228 records, evidence, local surveys and downloads. Reference images that require permission remain linked, with a local-only option for readers who have the original file.
- Use a transparent Oocystis illustration based on the team micrograph for the website header, footer and favicon.
- Added the bilingual website, team resource collection and interactive laboratory lessons, including 12 instrument simulations and 120 practice questions. All devices now use the same site. Retired public pages and news links redirect to the new sections. The public sitemap and IndexNow only list the new pages.
- Featured the team's own light micrograph of *Oocystis* sp. on the homepage, with attribution and a full-field view in image credits.

### Fixed

- Carry the latest published records and media into a fresh production website build, even when the clean checkout has no uploads directory. Leave active and previous releases unchanged.
- Update Next.js, React, schema and editor dependencies to address the production audit. Run Ubuntu publishing checks against the same 24.04 environment as the server.

- Allowed team-news drafts to use a localized Chinese byline and publish without a source URL, verified-source approval, or disclosure approval.
- Kept workbench fields focused and editable while background autosave is in progress.
- Removed author-directory, source-verification, disclosure, and approval gates from direct publishing across all content types while retaining structural and media-safety validation.
- Secured uploaded delivery directories and files before invoking the production content controller.
- Added a bounded, tree-verified GitHub API tarball fallback when the production controller cannot shallow-clone the current `main` source.

## [1.0.1] - 2026-07-20

### Added

- Added the verified ICP filing number to the global site footer.
- Added repository maintenance, architecture, content and release process documentation.
- Added a pull request template and maintenance workflow.

### Changed

- Standardized the repository around `main`, short-lived branches, Pull Requests and versioned releases.
- Expanded ignore rules for generated output, secrets, editor files, logs and temporary files.

### Fixed

- No entries.

### Removed

- Removed three unreferenced generic Next.js starter SVG assets.

### Security

- No entries.

## [1.0.0] - 2026-07-20

### Added

- Published the first versioned bilingual production site for the Guangdong Ocean University algae team.
- Added team, research, live-feeds, collaboration, coastal algal-bloom, tutorial, Algae Atlas and public information routes.
- Added unified content-review metadata and rendered regression tests.

[Unreleased]: https://github.com/linsiyuan523-star/algae-atlas/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/linsiyuan523-star/algae-atlas/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/linsiyuan523-star/algae-atlas/releases/tag/v1.0.0
