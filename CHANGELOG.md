# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `lorg` search that drafts an LLM answer and knowledge graph first, then extracts keywords, searches the web and ranks results by AI-scored relevance.
- Multi-engine web search (Google, Bing, Yahoo and DuckDuckGo through SearxNG).
- `lorg` CLI, REST API server and Node.js library (`LorgSearch`).
- SvelteKit web app and Dockerfile.
- Documentation site under `documentation/`.

### Fixed

- `tokenCount` no longer counts prompt tokens twice (#10).

[Unreleased]: https://github.com/Skelf-Research/slorg/commits/main
