// Rewrites the modulepreload links of public/index.html. Run it after adding or removing a module: npm run preloads
import {readFileSync, writeFileSync} from 'node:fs'
import {indexPath, withPreloads} from './module-graph.mjs'

writeFileSync(indexPath, withPreloads(readFileSync(indexPath, 'utf8')))
