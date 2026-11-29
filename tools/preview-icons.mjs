// Writes tools/icon-preview.html, a sheet of the editor's icons drawn for real items and spells:
// node tools/preview-icons.mjs
import {writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {categoryIcon, itemIcon, itemIconNames, spellIcon} from '../public/src/data/icons.js'
import {itemCategoryOf} from '../public/src/data/categories.js'
import {items} from '../public/src/data/game/items.js'
import {itemStats} from '../public/src/data/game/itemStats.js'
import {spells} from '../public/src/data/game/spells.js'
import {spellStats} from '../public/src/data/game/spellStats.js'

const escapeHtml = text => String(text).replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`)
const cell = (icon, label) => `<figure>${icon}<figcaption>${escapeHtml(label)}</figcaption></figure>`
const item = resource => cell(itemIcon(resource, items[resource], itemStats[resource], 48), items[resource][0])
const spell = resource => cell(spellIcon(resource, spells[resource], spellStats[resource], 48), spells[resource][0])

// The items a player meets: regular resource names (SW1H06, RING07...), one per name.
const regular = Object.keys(items).filter(resource => /^[A-Z]{3,5}\d{2}$/.test(resource))
const distinct = list => [...new Map(list.map(resource => [items[resource]?.[0] ?? spells[resource]?.[0], resource])).values()]
const ofCategory = (...categories) => distinct(regular.filter(resource => categories.includes(itemCategoryOf(items[resource][1]))))
const wizard = level => distinct(Object.keys(spells).filter(resource => /^SPWI\d{3}$/.test(resource) && spells[resource][2] === level))
const priest = level => distinct(Object.keys(spells).filter(resource => /^SPPR\d{3}$/.test(resource) && spells[resource][2] === level))

const section = (title, cells) => `<h1>${title}</h1><div class="sheet">${cells.join('')}</div>`
const html = `<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<title>JSEE Keeper icons</title>
<style>
    body { margin: 16px; background: #c0c0c0; font: 11px Tahoma, sans-serif; }
    h1 { font-size: 14px; margin: 18px 0 8px; }
    .sheet { display: grid; grid-template-columns: repeat(auto-fill, 92px); gap: 8px; }
    figure { margin: 0; padding: 8px 2px 6px; background: #fff; border: 1px solid #808080; text-align: center; }
    figcaption { margin-top: 5px; line-height: 1.25; }
    .small { display: flex; gap: 5px; flex-wrap: wrap; padding: 8px; background: #fff; border: 1px solid #808080; }
</style>
${section('Large swords', ofCategory('Large swords').slice(0, 40).map(item))}
${section('Small swords and daggers', ofCategory('Small swords', 'Daggers').slice(0, 24).map(item))}
${section('Axes, hammers, maces, flails', ofCategory('Axes', 'Hammers', 'Maces and clubs', 'Morning stars', 'Flails').slice(0, 32).map(item))}
${section('Staves, spears, halberds, bows', ofCategory('Quarterstaves', 'Spears', 'Halberds', 'Bows', 'Crossbows', 'Slings', 'Darts').slice(0, 32).map(item))}
${section('Rings, amulets, cloaks, potions', ofCategory('Rings', 'Amulets', 'Cloaks and robes', 'Potions').slice(0, 40).map(item))}
${section('Wizard spells, levels 1 to 3', [1, 2, 3].flatMap(wizard).map(spell))}
${section('Wizard spells, levels 4 to 9', [4, 5, 6, 7, 8, 9].flatMap(wizard).slice(0, 64).map(spell))}
${section('Priest spells, levels 1 to 4', [1, 2, 3, 4].flatMap(priest).slice(0, 56).map(spell))}
${section('Every item category (plain)', itemIconNames.map(name => cell(categoryIcon(name, 48), name)))}
<h1>As shown in lists (16px)</h1>
<div class="small">${[...ofCategory('Large swords').slice(0, 30), ...ofCategory('Axes', 'Hammers', 'Rings', 'Potions').slice(0, 30)].map(resource => itemIcon(resource, items[resource], itemStats[resource], 16)).join('')}${[1, 2, 3].flatMap(wizard).map(resource => spellIcon(resource, spells[resource], spellStats[resource], 16)).join('')}</div>
</html>
`
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'icon-preview.html'), html)
