// Lists the modules the page loads up front (static imports only), so index.html can preload them
// instead of discovering them one request at a time.
import {readFileSync} from 'node:fs'
import {dirname, join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public')
export const indexPath = join(publicDir, 'index.html')

const START = '<!-- modulepreload:start -->'
const END = '<!-- modulepreload:end -->'

/** @returns {string[]} URLs of every module reachable from the entry through static imports, entry excluded. */
export function staticModules(entry = 'src/main.js') {
    const seen = new Set()
    const visit = file => {
        if (seen.has(file)) {
            return
        }
        seen.add(file)
        const source = readFileSync(file, 'utf8')
        for (const [, specifier] of source.matchAll(/^import\s(?:[^'"]*?\sfrom\s)?['"](\.[^'"]+)['"]/gm)) {
            visit(resolve(dirname(file), specifier))
        }
    }
    visit(join(publicDir, entry))
    return [...seen].slice(1).map(file => '/' + relative(publicDir, file)).sort()
}

export function preloadBlock() {
    const links = staticModules().map(url => `\t<link rel="modulepreload" href="${url}">`)
    return [START, ...links, `\t${END}`].join('\n')
}

/** @returns {string} index.html with an up to date preload block */
export function withPreloads(html) {
    const start = html.indexOf(START)
    const end = html.indexOf(END)
    if (start === -1 || end === -1) {
        throw new Error('index.html has no modulepreload markers')
    }
    return html.slice(0, start) + preloadBlock() + html.slice(end + END.length)
}
