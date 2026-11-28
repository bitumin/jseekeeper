// Turns the numbers extracted from the games (data/game/itemStats.js and spellStats.js) into the lines
// the pickers show: what an item or spell does, in the editor's own words.

import {opcodes} from '../data/opcodes.js'
import {proficiencies} from '../data/proficiencies.js'
import {SPELL_SCHOOLS, itemCategoryOf} from '../data/categories.js'

const ITEM_FLAG_TWO_HANDED = 0x02
const ITEM_FLAG_CURSED = 0x10
const ITEM_FLAG_SILVER = 0x100
const ITEM_FLAG_COLD_IRON = 0x200

/** @returns {boolean} Whether the game marks the item as cursed: once equipped it cannot simply be taken off. */
export const isCursed = (stats = {}) => Boolean(stats.flags & ITEM_FLAG_CURSED)

const ATTACK_TYPES = {1: 'Melee', 2: 'Ranged', 3: 'Magical', 4: 'Launcher'}
const WEAPON_DAMAGE_TYPES = {
    1: 'piercing', 2: 'crushing', 3: 'slashing', 4: 'missile', 5: 'fist',
    6: 'piercing or crushing', 7: 'piercing or slashing', 8: 'crushing or slashing', 9: 'blunt missile',
}
// Kind of damage of the "damage" effect: the high word of its second parameter.
const EFFECT_DAMAGE_TYPES = {
    0: 'crushing', 1: 'acid', 2: 'cold', 4: 'electricity', 8: 'fire', 16: 'piercing', 32: 'poison', 64: 'magic',
    128: 'missile', 256: 'slashing', 512: 'magic fire', 1024: 'magic cold', 2048: 'stunning',
}
const ARMOR_CLASS_TARGETS = {1: ' vs. crushing', 2: ' vs. missile', 4: ' vs. piercing', 8: ' vs. slashing'}
const REQUIREMENTS = ['Level', 'Strength', 'Strength bonus', 'Intelligence', 'Dexterity', 'Wisdom', 'Constitution', 'Charisma']

const OPCODE_ARMOR_CLASS = 0
const OPCODE_DAMAGE = 12

const signed = value => value >= 0 ? `+${value}` : String(value)
const dice = (count, size, bonus = 0) => `${count}d${size}${bonus ? signed(bonus) : ''}`

/** @returns {string} One line for an effect: [opcode, parameter 1, parameter 2, dice thrown, dice size, resource] */
export function describeEffect([opcode, value = 0, modifier = 0, diceCount = 0, diceSize = 0, resource = '']) {
    const rolled = diceCount && diceSize ? dice(diceCount, diceSize, value) : ''
    if (opcode === OPCODE_DAMAGE) {
        return `Damage: ${rolled || value} ${EFFECT_DAMAGE_TYPES[modifier >>> 16] ?? ''}`.trim()
    }
    if (opcode === OPCODE_ARMOR_CLASS) {
        return modifier === 16 ? `Armor Class: set to ${value}` : `Armor Class bonus${ARMOR_CLASS_TARGETS[modifier] ?? ''}: ${signed(value)}`
    }

    const name = (opcodes[opcode] ?? `Effect ${opcode}`).replace(/^Stat: /, '')
    const parts = []
    if (/Modifier$/.test(name)) {
        // Modifiers add to a value, replace it or scale it, depending on the second parameter.
        parts.push(rolled || (modifier === 1 ? `set to ${value}` : modifier === 2 ? `${value}%` : signed(value)))
    } else if (rolled) {
        parts.push(rolled)
    } else if (value || modifier) {
        parts.push(modifier ? `${value}, ${modifier}` : String(value))
    }
    if (resource) {
        parts.push(`[${resource}]`)
    }
    return parts.length ? `${name.replace(/ Modifier$/, '')}: ${parts.join(' ')}` : name
}

const sections = groups => groups
    .map(([title, effects]) => ({title, lines: (effects ?? []).map(describeEffect)}))
    .filter(section => section.lines.length)

/**
 * @param {Array} item Entry of data/game/items.js: [name, type, stack, price, weight, ...charges]
 * @param {Object} [stats] Entry of data/game/itemStats.js
 * @returns {{facts: [string, string][], sections: {title: string, lines: string[]}[]}}
 */
export function describeItem([, type, stack, price, weight, ...charges], stats = {}) {
    const facts = [['Category', itemCategoryOf(type)]]
    if (isCursed(stats)) {
        facts.push(['Cursed', 'Yes: cannot be removed once equipped'])
    }
    if (stats.enchantment) {
        facts.push(['Enchantment', signed(stats.enchantment)])
    }
    const [attackType, range, speed, thac0, diceCount, diceSize, damageBonus, damageType] = stats.attack ?? []
    const isWeapon = Boolean(diceCount && diceSize)
    if (isWeapon) {
        facts.push(['Damage', `${dice(diceCount, diceSize, damageBonus)} ${WEAPON_DAMAGE_TYPES[damageType] ?? ''}`.trim()])
        facts.push(['THAC0 bonus', signed(thac0)])
        facts.push(['Speed factor', String(speed)])
        facts.push(['Attack', `${ATTACK_TYPES[attackType] ?? 'Other'}${range > 1 ? `, range ${range}` : ''}`])
    } else if (thac0) {
        facts.push(['THAC0 bonus', signed(thac0)])
    }
    if (stats.proficiency && proficiencies[stats.proficiency]) {
        facts.push(['Proficiency', proficiencies[stats.proficiency]])
    }
    if (stats.flags & ITEM_FLAG_TWO_HANDED) {
        facts.push(['Hands', 'Two-handed'])
    }
    const materials = [[ITEM_FLAG_SILVER, 'silver'], [ITEM_FLAG_COLD_IRON, 'cold iron']].filter(([flag]) => stats.flags & flag)
    if (materials.length) {
        // Some creatures can only be hurt by weapons of these.
        facts.push(['Material', materials.map(([, material]) => material).join(', ')])
    }
    const requires = (stats.requires ?? []).map((value, i) => value ? `${REQUIREMENTS[i]} ${value}` : '').filter(Boolean)
    if (requires.length) {
        facts.push(['Requires', requires.join(', ')])
    }
    facts.push(['Weight', String(weight)], ['Price', String(price)])
    if (stats.lore) {
        facts.push(['Lore to identify', String(stats.lore)])
    }
    if (stack > 1) {
        facts.push(['Stacks up to', String(stack)])
    }
    if (charges.some(Boolean)) {
        facts.push(['Charges', charges.join(' / ')])
    }
    return {facts, sections: sections([['While equipped', stats.equipped], [isWeapon ? 'On hit' : 'On use', stats.onUse]])}
}

/**
 * @param {Array} spell Entry of data/game/spells.js: [name, type, level, school]
 * @param {string} typeLabel "Wizard", "Priest" or "Innate"
 * @param {Object} [stats] Entry of data/game/spellStats.js
 */
export function describeSpell([, , level, school], typeLabel, stats = {}) {
    const facts = [
        ['Type', typeLabel],
        ['Level', String(Math.max(1, level))],
        ['School', SPELL_SCHOOLS[school] ?? String(school)],
    ]
    if (stats.range) {
        facts.push(['Range', String(stats.range)])
    }
    if (stats.castingTime !== undefined) {
        facts.push(['Casting time', String(stats.castingTime)])
    }
    return {facts, sections: sections([['Effects', stats.effects]])}
}
