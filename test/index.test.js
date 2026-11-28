import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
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
