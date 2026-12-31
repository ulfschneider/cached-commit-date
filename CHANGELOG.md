# Changelog

All notable changes to cached-commit-date are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). For this package, the numbers mean:

- **Major:** projects that use the package need changes, for example because a function is removed or a newer version of Node.js is required
- **Minor:** something new that does not require changes, like another function
- **Patch:** only bug fixes

Versions 0.2.0 to 0.5.0, which only changed the documentation and the wording of a message, are not listed.

## [Unreleased]

## [1.0.0] - 2026-12-31

### Changed

- **Breaking:** require Node.js 20.19 or later
- **Breaking:** a file that has no commit when the dates are read gives `null` until you call `clearCache()`, even when you commit it in the meantime
- read the dates of all files with a single call of git, instead of one call per file, which is a lot faster for many files
- give a new `Date` with every call, so that changing it does not change the cache
- log a message when git can not be used, for example because it is not installed

### Removed

- remove all dependencies

## [0.5.1] - 2022-06-24

### Fixed

- give `null` instead of an invalid date for files that are not committed

## [0.1.0] - 2022-05-16

### Added

- get the date of the latest commit of a file with `commitDate()`, and forget the dates with `clearCache()`

[unreleased]: https://github.com/ulfschneider/cached-commit-date/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ulfschneider/cached-commit-date/compare/e2e5601...v1.0.0
[0.5.1]: https://github.com/ulfschneider/cached-commit-date/compare/af1b6f0...e2e5601
[0.1.0]: https://github.com/ulfschneider/cached-commit-date/commits/73a4398
