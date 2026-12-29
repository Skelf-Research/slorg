import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

// Create dist directory if it doesn't exist
const distDir = join(process.cwd(), 'dist');
if (!existsSync(distDir)) {
  mkdirSync(distDir, { recursive: true });
}

// Copy the main library file
copyFileSync(
  join(process.cwd(), 'src', 'lib', 'index.js'),
  join(distDir, 'index.js')
);

// Copy the server file, fixing its package.json path for dist/ (one level
// up instead of two from src/lib/); the CLI imports it, so a wrong path
// stops `lorg` from starting at all.
const serverSource = readFileSync(join(process.cwd(), 'src', 'lib', 'server.js'), 'utf8');
const server = serverSource.replace(
  "join(__dirname, '..', '..', 'package.json')", "join(__dirname, '..', 'package.json')");
if (server === serverSource) {
  throw new Error('Could not rewrite src/lib/server.js package.json path for dist/server.js');
}
writeFileSync(join(distDir, 'server.js'), server);

// Ship the CLI inside dist/ (the only code directory in the published
// package): its imports move from ../lib/ to ./ and package.json is one
// level up from dist/ instead of two from src/cli/.
const cliSource = readFileSync(join(process.cwd(), 'src', 'cli', 'lorg.js'), 'utf8');
const cli = cliSource
  .replace("from '../lib/index.js'", "from './index.js'")
  .replace("from '../lib/server.js'", "from './server.js'")
  .replace("join(__dirname, '..', '..', 'package.json')", "join(__dirname, '..', 'package.json')");
if (cli === cliSource || cli.includes('../lib/')) {
  throw new Error('Could not rewrite src/cli/lorg.js imports for dist/cli.js');
}
writeFileSync(join(distDir, 'cli.js'), cli);

console.log('Library built successfully!');
