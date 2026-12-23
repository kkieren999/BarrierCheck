// Regenerate the offline fallback from the same rules served online.
// Run with --check to detect a mismatched build without modifying files.
const fs = require('node:fs');
const path = require('node:path');
const bank = require('./qld-pool-safety-2024.json');
const script = path.join(__dirname, '..', 'script.js');
const source = fs.readFileSync(script, 'utf8');
const start = source.indexOf('var QLD_RULE_VERSION = ');
const end = source.indexOf('\nfunction loadComplianceRuleBankFromFile()', start);
if (start < 0 || end < 0) throw Error('Cannot locate embedded rule bank');
if (new Set(bank.rules.map(r => r.field)).size !== bank.rules.length ||
    new Set(bank.rules.map(r => r.id)).size !== bank.rules.length) throw Error('Duplicate field or rule ID');
const generated = 'var QLD_RULE_VERSION = ' + JSON.stringify(bank.version) + ';\n' +
  'var COMPLIANCE_RULE_BANK = ' + JSON.stringify(bank.rules, null, 2) + ';\n';
const next = source.slice(0, start) + generated + source.slice(end);
if (process.argv.includes('--check')) {
  if (next !== source) throw Error('Run node rules/sync-bank.cjs to refresh the offline bank');
} else if (next !== source) fs.writeFileSync(script, next);
