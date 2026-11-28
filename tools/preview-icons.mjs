// Writes tools/icon-preview.html, a sheet with every icon of the editor: node tools/preview-icons.mjs
import {writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {itemIcon, itemIconNames, spellIcon, spellIconSchools} from '../public/src/data/icons.js'
import {SPELL_SCHOOLS} from '../public/src/data/categories.js'

const cell = (icon, label) => `<figure>${icon}<figcaption>${label}</figcaption></figure>`
const html = `<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<title>JSEE Keeper icons</title>
<style>
    body { margin: 16px; background: #c0c0c0; font: 12px Tahoma, sans-serif; }
    h1 { font-size: 15px; margin: 16px 0 8px; }
    .sheet { display: grid; grid-template-columns: repeat(auto-fill, 104px); gap: 10px; }
    figure { margin: 0; padding: 8px 4px; background: #fff; border: 1px solid #808080; text-align: center; }
    figure.dark { background: #404040; color: #fff; }
    figcaption { margin-top: 6px; }
    .small { display: flex; gap: 6px; flex-wrap: wrap; padding: 8px; background: #fff; border: 1px solid #808080; }
</style>
<h1>Items (64px)</h1>
<div class="sheet">${itemIconNames.map(name => cell(itemIcon(name, 64), name)).join('')}</div>
<h1>Spell schools (64px)</h1>
<div class="sheet">${spellIconSchools.map(school => cell(spellIcon(school, 64), SPELL_SCHOOLS[school])).join('')}</div>
<h1>As used in lists (16px) and previews (32px)</h1>
<div class="small">${itemIconNames.map(name => itemIcon(name, 16)).join('')}${spellIconSchools.map(school => spellIcon(school, 16)).join('')}</div>
<div class="small" style="margin-top:8px">${itemIconNames.map(name => itemIcon(name, 32)).join('')}${spellIconSchools.map(school => spellIcon(school, 32)).join('')}</div>
</html>
`
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'icon-preview.html'), html)
