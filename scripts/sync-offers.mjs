import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const jsonPath = path.join(rootDir, 'content', 'custom-offers.json');
const outPath = path.join(rootDir, 'src', 'data', 'custom-offers.js');

const data = fs.existsSync(jsonPath)
  ? JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  : [];

const content = `// Auto-generated from content/custom-offers.json by scripts/sync-offers.mjs\nexport default ${JSON.stringify(data, null, 2)};\n`;
fs.writeFileSync(outPath, content, 'utf8');
console.log(`Synced ${data.length} custom offer(s) to src/data/custom-offers.js`);
