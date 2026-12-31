import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const run = (command, args, options = {}) =>
  execFileSync(command, args, { encoding: 'utf8', timeout: 240_000, ...options });

// The published tarball must contain a working `lorg` command: pack it,
// install it into a clean directory and run --version from there.
test('npm pack produces a package whose lorg binary works', { timeout: 300_000 }, (t) => {
  const work = mkdtempSync(join(tmpdir(), 'lorg-package-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const env = { ...process.env, npm_config_cache: join(work, 'npm-cache') };
  run('npm', ['run', 'build'], { cwd: root, env });
  run('npm', ['pack', '--pack-destination', work], { cwd: root, env });
  const tarball = readdirSync(work).find((name) => name.endsWith('.tgz'));
  assert.ok(tarball, 'npm pack produced a tarball');
  const listing = run('tar', ['-tzf', join(work, tarball)]);
  assert.match(listing, /package\/dist\/cli\.js/);
  assert.doesNotMatch(listing, /package\/src\//);
  const prefix = join(work, 'install');
  run('npm', ['install', '--prefix', prefix, '--ignore-scripts', '--no-audit', '--no-fund', join(work, tarball)], { env });
  const version = run(join(prefix, 'node_modules', '.bin', 'lorg'), ['--version'], { env });
  assert.equal(version.trim(), pkg.version);
  const help = run(join(prefix, 'node_modules', '.bin', 'lorg'), ['--help'], { env });
  assert.match(help, /Usage: lorg/);
  assert.doesNotMatch(help, /imported successfully|class is available/);
});
