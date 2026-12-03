import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('node_modules/stockfish');
const out = path.resolve('public/engine');
fs.mkdirSync(out, { recursive: true });

if (!fs.existsSync(root)) {
  console.error('Stockfish package not found. Run npm install first.');
  process.exit(1);
}

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(full);
  }
}
walk(root);

const js = files.find((f) => /stockfish-19-lite-single\.js$/i.test(f))
  ?? files.find((f) => /lite-single.*\.js$/i.test(f));
const wasm = files.find((f) => /stockfish-19-lite-single\.wasm$/i.test(f))
  ?? files.find((f) => /lite-single.*\.wasm$/i.test(f));

if (!js || !wasm) {
  console.error('Could not locate Stockfish 19 lite single-threaded assets in node_modules/stockfish.');
  console.error('Found candidates:', files.filter((f) => /stockfish|\.wasm$/i.test(f)).slice(0, 30));
  process.exit(1);
}

fs.copyFileSync(js, path.join(out, 'stockfish.js'));
fs.copyFileSync(wasm, path.join(out, 'stockfish.wasm'));

let source = fs.readFileSync(path.join(out, 'stockfish.js'), 'utf8');
source = source.replaceAll(path.basename(wasm), 'stockfish.wasm');
source = source.replaceAll(path.basename(js).replace(/\.js$/i, '.wasm'), 'stockfish.wasm');
fs.writeFileSync(path.join(out, 'stockfish.js'), source);

console.log('Stockfish 19 prepared:', path.relative(process.cwd(), js));
