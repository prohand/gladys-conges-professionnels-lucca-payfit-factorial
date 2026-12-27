# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the Congés professionnels integration, created from the Gladys JavaScript template.
- Leave read from Lucca, PayFit or Factorial (cloud), or from a manual list typed in the configuration (local, no account).
- One device per employee: on leave today / tomorrow, working day today / tomorrow, days until the next leave, next leave.
- National public holidays computed locally (France, Alsace-Moselle, Germany, Spain) and configurable working days.
- Scene triggers `leave_added`, `leave_starting` and `back_to_work` (the last two the evening before, once, even across a restart).
- Scene actions `refresh_leaves` and `check_day`, and a "Test the connection" button in the configuration.
- "Leave overview" dashboard widget: today, tomorrow, upcoming leave and a refresh button.
- Documentation in English, French, German and Spanish, and a cover image drawn for the integration.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template's demonstration devices, Open-Meteo weather driver and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/releases/tag/v1.1.0
