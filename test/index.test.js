import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs'
import {extname, join} from 'node:path'
import {indexPath, publicDir, withPreloads} from '../tools/module-graph.mjs'

const html = readFileSync(indexPath, 'utf8')

test('index.html preloads exactly the modules the page imports', () => {
    assert.equal(html, withPreloads(html), 'run "npm run preloads"')
})

test('every local file index.html refers to exists', () => {
    const urls = [...html.matchAll(/(?:href|src)="(\/[^"#]*)"/g)].map(match => match[1]).filter(url => url !== '/')
    assert.ok(urls.length > 10)
    for (const url of urls) {
        assert.ok(existsSync(join(publicDir, url)), `${url} is missing`)
    }
})

test('structured data is valid JSON and agrees with the page', () => {
    const [, json] = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    const graph = JSON.parse(json)['@graph']
    const version = html.match(/<jsee-app version="([^"]+)"/)[1]
    assert.equal(graph[0].softwareVersion, version)
    assert.equal(version, JSON.parse(readFileSync(join(publicDir, '../package.json'), 'utf8')).version)
    for (const {name} of graph[1].mainEntity) {
        assert.ok(html.includes(`<dt>${name}</dt>`), `FAQ "${name}" must be visible on the page`)
    }
})

test('the page loads nothing from other sites', () => {
    // Everything the editor runs or shows is a file of this repository: a copy that was read once and does not
    // change behind our back. Links a reader may follow, and addresses that only describe the page, are fine.
    const external = /^(?:https?:)?\/\//
    for (const [tag] of html.matchAll(/<(?:link|script|img|iframe|source|audio|video|object|embed)\b[^>]*>/g)) {
        if (/\brel="(?:canonical|license)"/.test(tag)) {
            continue
        }
        const address = tag.match(/\b(?:href|src)="([^"]*)"/)?.[1] ?? ''
        assert.ok(!external.test(address), `index.html loads ${address}`)
    }
    const files = readdirSync(publicDir, {recursive: true}).map(String)
    // A folder can be named like a style sheet: vendor/98.css is one.
    const sources = files.filter(name => ['.css', '.js'].includes(extname(name)) && statSync(join(publicDir, name)).isFile())
    for (const file of sources) {
        const source = readFileSync(join(publicDir, file), 'utf8')
        const loads = extname(file) === '.css'
            ? /@import|url\(\s*['"]?(?:https?:)?\/\//
            : /\bfrom\s*['"](?:https?:)?\/\/|\bimport\s*\(?\s*['"](?:https?:)?\/\/|\b(?:fetch|importScripts)\(\s*['"`](?:https?:)?\/\//
        assert.ok(!loads.test(source), `${file} loads something from another site`)
    }
})
