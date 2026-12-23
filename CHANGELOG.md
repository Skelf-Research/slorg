# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- `lorg server` now requires a bearer token on `/search` (`LORG_SERVER_TOKEN`, `--token`, or a token generated and printed at startup); `--no-auth` turns this off for trusted local use. CORS is off unless origins are listed in `LORG_CORS_ORIGINS` / `--cors-origin`, and `maxResults` is capped at 10.
- Page fetching (library, server and the web app's `/api/scrape`) only allows public `http`/`https` addresses, checked after DNS resolution and on redirects, with size and time limits.
- The web app's `/api/openai` and `/api/scrape` routes accept same-origin requests (or `LORG_API_TOKEN`), and request inputs are size-limited.
- Visitor IP address, user agent and language are no longer included in model prompts.

### Changed

- There is no default search backend any more: set `LORG_SEARCH_API_URL` (and `PUBLIC_LORG_SEARCH_API_URL` for the web app) to your SearxNG endpoint.

### Added

- `lorg` search that drafts an LLM answer and knowledge graph first, then extracts keywords, searches the web and ranks results by AI-scored relevance.
- Multi-engine web search (Google, Bing, Yahoo and DuckDuckGo through SearxNG).
- `lorg` CLI, REST API server and Node.js library (`LorgSearch`).
- SvelteKit web app and Dockerfile.
- Documentation site under `documentation/`.

[Unreleased]: https://github.com/Skelf-Research/slorg/commits/main
