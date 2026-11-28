import {test} from 'node:test'
import assert from 'node:assert/strict'
import {describeEffect, describeItem, describeSpell, isCursed} from '../public/src/lib/describe.js'
import {itemIcon, itemIconNames, spellIcon} from '../public/src/data/icons.js'
import {ITEM_CATEGORIES, SPELL_SCHOOLS} from '../public/src/data/categories.js'

test('describes effects from their numbers', () => {
    assert.equal(describeEffect([12, 0, 8 << 16, 5, 6]), 'Damage: 5d6 fire')
    assert.equal(describeEffect([12, 1, 64 << 16, 1, 4]), 'Damage: 1d4+1 magic')
    assert.equal(describeEffect([12, 1, 2 << 16]), 'Damage: 1 cold')
    assert.equal(describeEffect([0, 3, 16]), 'Armor Class: set to 3')
    assert.equal(describeEffect([0, 1]), 'Armor Class bonus: +1')
    assert.equal(describeEffect([0, 3, 8]), 'Armor Class bonus vs. slashing: +3')
    assert.equal(describeEffect([166, 50]), 'Magic Resistance: +50')
    assert.equal(describeEffect([166, 50, 1]), 'Magic Resistance: set to 50')
    assert.equal(describeEffect([16]), 'State: Haste')
    assert.equal(describeEffect([9999, 2]), 'Effect 9999: 2')
})

test('describes a weapon', () => {
    const {facts, sections} = describeItem(['Test Blade +2', 0x14, 1, 4250, 3], {
        enchantment: 2,
        flags: 0x02,
        lore: 60,
        proficiency: 90,
        requires: [0, 6],
        attack: [1, 1, 3, 2, 1, 8, 2, 3],
        equipped: [[166, 10]],
        onUse: [[12, 1, 2 << 16]],
    })
    assert.deepEqual(Object.fromEntries(facts), {
        'Category': 'Large swords',
        'Enchantment': '+2',
        'Damage': '1d8+2 slashing',
        'THAC0 bonus': '+2',
        'Speed factor': '3',
        'Attack': 'Melee',
        'Proficiency': 'Long sword',
        'Hands': 'Two-handed',
        'Requires': 'Strength 6',
        'Weight': '3',
        'Price': '4250',
        'Lore to identify': '60',
    })
    assert.deepEqual(sections, [
        {title: 'While equipped', lines: ['Magic Resistance: +10']},
        {title: 'On hit', lines: ['Damage: 1 cold']},
    ])
})

test('flags cursed items and names special materials', () => {
    const cursed = describeItem(['Test Morning Star +3', 0x16, 1, 1500, 9], {flags: 0x7c, attack: [1, 1, 4, 3, 2, 4, 3, 2]})
    assert.equal(isCursed({flags: 0x7c}), true)
    assert.equal(isCursed({flags: 0x6c}), false)
    assert.equal(isCursed(undefined), false)
    assert.deepEqual(cursed.facts[1], ['Cursed', 'Yes: cannot be removed once equipped'])

    const silver = describeItem(['Test Sword +1', 0x14, 1, 4000, 8], {flags: 0x36c})
    assert.deepEqual(Object.fromEntries(silver.facts).Material, 'silver, cold iron')
    assert.equal(Object.fromEntries(silver.facts).Cursed, undefined)
})

test('describes items and spells without stats', () => {
    const potion = describeItem(['Test Potion', 0x09, 24, 75, 1, 1])
    assert.deepEqual(potion.facts, [['Category', 'Potions'], ['Weight', '1'], ['Price', '75'], ['Stacks up to', '24'], ['Charges', '1']])
    assert.deepEqual(potion.sections, [])

    const spell = describeSpell(['Test Bolt', 1, 3, 6], 'Wizard', {range: 40, castingTime: 3, effects: [[12, 0, 8 << 16, 5, 6]]})
    assert.deepEqual(spell.facts, [['Type', 'Wizard'], ['Level', '3'], ['School', 'Evocation'], ['Range', '40'], ['Casting time', '3']])
    assert.deepEqual(spell.sections, [{title: 'Effects', lines: ['Damage: 5d6 fire']}])
    assert.deepEqual(describeSpell(['Innate', 4, 0, 0], 'Innate').facts, [['Type', 'Innate'], ['Level', '1'], ['School', 'None']])
})

test('every item category and spell school has an icon', () => {
    const categories = ITEM_CATEGORIES.flatMap(group => group.categories.map(category => category.label))
    assert.deepEqual([...categories].sort(), [...itemIconNames].sort())
    assert.match(itemIcon('Potions', 16), /^<svg class="jsee-icon"[^>]* width="16"/)
    const drawing = svg => svg.replace(/ aria-label="[^"]*"/, '')
    assert.equal(drawing(itemIcon('No such category')), drawing(itemIcon('Miscellaneous')), 'unknown categories fall back')
    for (const school of Object.keys(SPELL_SCHOOLS)) {
        assert.notEqual(spellIcon(Number(school)), Number(school) === 0 ? '' : spellIcon(0), `school ${school}`)
    }
})
