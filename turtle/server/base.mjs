// The page finds 'base/...' through its import map; this does the same for Node. Works in the repository and in a packed copy.
import { registerHooks } from 'module';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const here = import.meta.dirname,
  base = ['../../base', '../base', './files/base']
    .map(p => path.resolve(here, p))
    .find(p => fs.existsSync(path.join(p, 'random.js')));
registerHooks({
  resolve(s, c, next) {
    return s.startsWith('base/')
      ? { url: pathToFileURL(path.join(base, s.slice(5))).href, format: 'module', shortCircuit: true }
      : next(s, c);
  },
  load(u, c, next) {
    return next(u, /\/(base|js)\/.*\.js$/.test(u) ? { ...c, format: 'module' } : c);
  },
});
