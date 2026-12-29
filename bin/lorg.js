#!/usr/bin/env node

// Published package: run the CLI shipped in dist/. Source checkout without
// a build: fall back to src/cli/lorg.js.
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const built = join(root, 'dist', 'cli.js');
await import(pathToFileURL(existsSync(built) ? built : join(root, 'src', 'cli', 'lorg.js')).href);
