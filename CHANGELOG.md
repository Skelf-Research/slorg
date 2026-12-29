# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `lorg` search that drafts an LLM answer and knowledge graph first, then extracts keywords, searches the web and ranks results by AI-scored relevance.
- Multi-engine web search (Google, Bing, Yahoo and DuckDuckGo through SearxNG).
- `lorg` CLI, REST API server and Node.js library (`LorgSearch`).
- SvelteKit web app and Dockerfile (multi-stage Node 22 image, adapter-node
  production server, non-root user, healthcheck).
- Documentation site under `documentation/`.

### Changed

- Node.js 22 or newer is now required (`engines.node` is `>=22.0.0`), applying to the npm package (CLI and library) as well as the Docker image (#5).

[Unreleased]: https://github.com/Skelf-Research/slorg/commits/main
