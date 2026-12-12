// Copied next to a single assignment. Record material delivered, not inferred reasoning.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const name = process.argv[2] || 'brief.txt';
if (name !== 'brief.txt' && !/^(eng|design)\/(SKILL|references\/[\w-]+)\.md$/.test(name)) throw Error('unknown material');
const text = fs.readFileSync(path.join(__dirname, name), 'utf8');
const hash = crypto.createHash('sha256').update(text).digest('hex');
fs.appendFileSync(path.join(__dirname, 'reads.jsonl'), JSON.stringify({ name, hash, at: Date.now() }) + '\n');
process.stdout.write(text);
