# Changelog

All notable changes to `tiny_dblab` are documented in this file.

## [1.5.0] - 2026-12-27

### Changed
- Lazy-load the TinyMCE dialog (`ui-lazy.js`) and lazy `filter_dblab` dataset/preset modules so they are no longer bundled in Moodle's global `first.js` (requires `filter_dblab` 1.9.0).
- Updated Marketplace description to cover NoSQL engines and `assignsubmission_dblab`.

## [1.4.0] - 2026-12-22

### Added
- The databases and examples in English or Serbian: the dialog offers first those of the language set in filter_dblab, and the examples follow the chosen database (needs filter_dblab 1.8.0).

## [1.3.0] - 2026-12-12

### Added
- The engine list offers Documents (MongoDB), Key-value (Redis) and Graph (Cypher) with their datasets and presets (needs filter_dblab 1.5.0).

## [1.2.1] - 2026-12-10

### Fixed
- The titles of the presets in the dialog come from the language files of filter_dblab 1.4.2 (reviewer issue: hard-coded language strings).

## [1.2.0] - 2026-12-06

### Added
- Engine selector in the dialog: SQLite (in browser), MariaDB / MySQL (CodeLab runner) and Conceptual ER editor (Chen).
- Presets grouped by Databases II and Databases III, covering all 49 presets of `filter_dblab` 1.3.0 including conceptual ER tasks and the four-phase library project.

## 1.1.0 - 2026-12-06 (stable)
- The dialog sets the editor language (SQL, relational algebra, normalization) and can switch off algebra, normalization, the query plan, the second session and backups. It offers all 39 presets of DBLab Viewer 1.2.0.

## 1.0.2 - 2026-12-05 (stable)
- The embed card styles are in editor_styles.css, the only stylesheet Moodle loads into the editor, so the card shows. The toolbar icon is drawn as an outline: Moodle CSS filled the shapes.

## 1.0.1 - 2026-12-05 (stable)
- The embed in the editor is shown as a card with a header, as in CodeLab.

## [1.0.0] - 2026-12-02

### Added
- Stable 1.0.0 release verified on Moodle 4.5–5.3 CI and live demo.

## [0.1.0] - 2026-12-02

### Added
- TinyMCE 6/7 toolbar button and Insert menu item for DBLab SQLite sandboxes.
- Mustache configuration modal with 25 presets, 6 built-in datasets, display modes (`sandbox`, `readonly`, `er-only`), custom schema SQL and UI toggles.
- Double-click and selection-aware editing of existing `.dblab-embed` blocks.
- English, Serbian Latin (ekavian) and Serbian Cyrillic translations.
