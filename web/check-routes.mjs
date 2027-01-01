// Fails if nginx would send any API route to the service that doesn't have it.
//   node web/check-routes.mjs <path to forvia-core's server.js>
// nginx.conf.template lists forvia-core's routes by hand, so a new route in either service can end
// up at the other one, as a 404 nobody sees until the feature is used.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TEMPLATE = path.join(ROOT, 'web/nginx.conf.template');
// Paths both services answer, and which one the web is meant to reach.
const SHARED = { '/api/health': 'forvia-core' };

const routesOf = (...files) => new Set([...files.map(f => fs.readFileSync(f, 'utf8')).join('\n').matchAll(/^\s*'(?:GET|POST|PUT|PATCH|DELETE) (\/api\/[^']*)':/gm)].map(m => m[1]));

// The locations, with nginx's own precedence: exact, then the first regex, then the longest prefix.
const conf = fs.readFileSync(TEMPLATE, 'utf8').replace(/^\s*#.*$/gm, '');
const locations = [...conf.matchAll(/location\s+(?:(=|~\*?|\^~)\s+)?(\S+)\s*\{([^}]*)\}/g)].map(([, op = '', match, block]) => ({
  op, match, service: block.includes('$core_up') ? 'forvia-core' : block.includes('$api_up') ? 'api' : 'static files',
}));
function serviceFor(route) {
  const exact = locations.find(l => l.op === '=' && l.match === route);
  if (exact) return exact.service;
  const prefix = locations.filter(l => (l.op === '' || l.op === '^~') && route.startsWith(l.match)).sort((a, b) => b.match.length - a.match.length)[0];
  if (prefix?.op === '^~') return prefix.service;
  const regex = locations.find(l => l.op.startsWith('~') && new RegExp(l.match, l.op === '~*' ? 'i' : '').test(route));
  return (regex || prefix)?.service;
}

const coreFile = process.argv[2];
if (!coreFile) { console.error('usage: node web/check-routes.mjs <forvia-core/server.js>'); process.exit(2); }
const core = routesOf(coreFile), api = routesOf(...fs.readdirSync(path.join(ROOT, 'api')).filter(f => f.endsWith('.js')).map(f => path.join(ROOT, 'api', f)));
// A changed file layout must not turn this into a check of nothing.
if (core.size < 20 || api.size < 20 || locations.length < 10) {
  console.error(`Could not read the routes (forvia-core ${core.size}, api ${api.size}, nginx ${locations.length} locations)`); process.exit(2);
}

const errors = [];
for (const route of new Set([...core, ...api])) {
  const both = core.has(route) && api.has(route);
  if (both && !SHARED[route]) { errors.push(`${route} exists in both services: rename one, or declare it in SHARED (web/check-routes.mjs)`); continue; }
  const expected = both ? SHARED[route] : core.has(route) ? 'forvia-core' : 'api';
  const actual = serviceFor(route);
  if (actual !== expected) errors.push(`${route} is in ${expected}, but nginx sends it to ${actual}: add a location for it in web/nginx.conf.template`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`${core.size} forvia-core and ${api.size} api paths go where they should`);
