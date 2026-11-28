import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GamV20Editor} from '../public/src/lib/GamV20Editor.js'

const HEADER_SIZE = 0xb4
const NPC_STRUCT_SIZE = 352
const CRE_HEADER_SIZE = 0x2d4
const EFFECT_V2_SIZE = 264
// Every test creature has memorization entries for wizard spells of level 1 and 2 and an empty slot table,
// followed by its effects. It has no items, known or memorized spells: those lists point nowhere.
const MEMORIZATION_SIZE = 2 * 16
const SLOTS_SIZE = 40 * 2
const CRE_FIXED_SIZE = CRE_HEADER_SIZE + MEMORIZATION_SIZE + SLOTS_SIZE

/** Builds a minimal GAME V2.0 file: one party member per entry, each with the given proficiencies. */
function buildGam(party) {
    const creSizes = party.map(member => CRE_FIXED_SIZE + member.proficiencies.length * EFFECT_V2_SIZE)
    const structsOffset = HEADER_SIZE
    const size = structsOffset + party.length * NPC_STRUCT_SIZE + creSizes.reduce((a, b) => a + b, 0)
    const bytes = new Uint8Array(size)
    const view = new DataView(bytes.buffer)
    const ascii = (offset, text) => [...text].forEach((char, i) => bytes[offset + i] = char.charCodeAt(0))

    ascii(0, 'GAMEV2.0')
    view.setUint32(0x18, 1234, true) // Party gold
    view.setUint32(0x20, structsOffset, true)
    view.setUint32(0x24, party.length, true)
    view.setUint32(0x54, 125, true) // Party reputation * 10

    let cre = structsOffset + party.length * NPC_STRUCT_SIZE
    party.forEach((member, i) => {
        const struct = structsOffset + i * NPC_STRUCT_SIZE
        view.setUint32(struct + 0x04, cre, true)
        view.setUint32(struct + 0x08, creSizes[i], true)
        ascii(struct + 0xc0, member.name ?? '')

        ascii(cre, 'CRE V1.0')
        bytes[cre + 0x33] = 1 // EFF V2
        ascii(cre + 0x34, member.portrait ?? '')
        bytes[cre + 0x52] = 0xfb // THAC0 -5
        view.setInt16(cre + 0x46, -3, true) // Natural AC
        bytes[cre + 0x238] = 18 // Strength
        ascii(cre + 0x280, member.scriptName ?? '')
        view.setUint32(cre + 0x2a8, CRE_HEADER_SIZE, true)
        view.setUint32(cre + 0x2ac, 2, true)
        for (const level of [0, 1]) {
            const info = cre + CRE_HEADER_SIZE + level * 16
            view.setUint16(info, level, true)
            view.setUint16(info + 2, 3, true) // Slots
            view.setUint16(info + 6, 1, true) // Wizard
        }
        view.setUint32(cre + 0x2b8, CRE_HEADER_SIZE + MEMORIZATION_SIZE, true)
        bytes.fill(0xff, cre + CRE_HEADER_SIZE + MEMORIZATION_SIZE, cre + CRE_HEADER_SIZE + MEMORIZATION_SIZE + 38 * 2)
        view.setUint32(cre + 0x2c4, CRE_FIXED_SIZE, true)
        view.setUint32(cre + 0x2c8, member.proficiencies.length, true)
        member.proficiencies.forEach(([type, stars, timing = 9], p) => {
            const effect = cre + CRE_FIXED_SIZE + p * EFFECT_V2_SIZE
            view.setUint32(effect + 0x08, 233, true)
            view.setUint32(effect + 0x14, stars, true)
            view.setUint32(effect + 0x18, type, true)
            view.setUint16(effect + 0x1c, timing, true)
        })
        cre += creSizes[i]
    })
    return bytes
}

const party = [
    {name: 'Abdel', portrait: 'MAN1M', proficiencies: [[90, 2], [104, 1]]},
    {scriptName: 'imoen2', portrait: 'NIMOENM', proficiencies: [[91, 1], [105, 1, 2], [96, 1]]},
]

test('rejects anything that is not a GAME V2.0 file', () => {
    assert.equal(new GamV20Editor(new Uint8Array(0)).isValid, false)
    assert.equal(new GamV20Editor(new Uint8Array(4096)).isValid, false)
    const wrongVersion = buildGam(party)
    wrongVersion[5] = '1'.charCodeAt(0) // V1.0
    assert.equal(new GamV20Editor(wrongVersion).isValid, false)
})

test('accepts V2.1 files, which share the V2.0 layout', () => {
    const bytes = buildGam(party)
    bytes[7] = '1'.charCodeAt(0)
    assert.equal(new GamV20Editor(bytes).isValid, true)
})

test('rejects truncated files instead of reading out of bounds', () => {
    const bytes = buildGam(party)
    assert.equal(new GamV20Editor(bytes.slice(0, bytes.length - 10)).isValid, false)
    assert.equal(new GamV20Editor(bytes.slice(0, HEADER_SIZE + 10)).isValid, false)
})

test('reads header, character and proficiency fields', () => {
    const editor = new GamV20Editor(buildGam(party))
    assert.equal(editor.isValid, true)
    assert.equal(editor.partyCount, 2)
    assert.equal(editor.read('partyGold'), 1234)
    assert.equal(editor.read('partyReputation'), 12.5)
    assert.equal(editor.characterName(0), 'Abdel')
    assert.equal(editor.characterName(1), 'imoen2')
    assert.equal(editor.read('mediumPortrait', 1), 'NIMOENM')
    assert.equal(editor.read('strength', 0), 18)
    assert.equal(editor.read('thac0', 0), -5)
    assert.equal(editor.read('acNatural', 1), -3)
    assert.deepEqual(editor.proficiencies(0), [
        {type: 90, stars: 2, originalStars: 0},
        {type: 104, stars: 1, originalStars: 0},
    ])
    assert.deepEqual(editor.proficiencies(1).map(p => p.type), [91, 96], 'non permanent proficiency effects are skipped')
})

test('writes values in place and leaves the rest of the file untouched', () => {
    const original = buildGam(party)
    const editor = new GamV20Editor(original.slice())
    assert.equal(editor.write('strength', '25', 1), true)
    assert.equal(editor.write('thac0', '-10', 0), true)
    assert.equal(editor.write('acNatural', -7, 0), true)
    assert.equal(editor.write('partyGold', '99999'), true)
    assert.equal(editor.write('partyReputation', '18.5'), true)
    assert.equal(editor.setProficiency(0, 104, '5'), true)

    assert.equal(editor.read('strength', 1), 25)
    assert.equal(editor.read('strength', 0), 18)
    assert.equal(editor.read('thac0', 0), -10)
    assert.equal(editor.read('acNatural', 0), -7)
    assert.equal(editor.read('partyGold'), 99999)
    assert.equal(editor.read('partyReputation'), 18.5)
    assert.equal(editor.proficiencies(0)[1].stars, 5)

    const edited = editor.toUint8Array()
    assert.equal(edited.length, original.length)
    const changed = edited.reduce((count, byte, i) => count + (byte !== original[i]), 0)
    assert.equal(changed, 8) // strength 1, THAC0 1, AC 1, gold 3, reputation 1, proficiency 1
})

test('clamps out of range values and refuses non numbers', () => {
    const editor = new GamV20Editor(buildGam(party))
    editor.write('strength', '999', 0)
    assert.equal(editor.read('strength', 0), 255)
    editor.write('thac0', '-999', 0)
    assert.equal(editor.read('thac0', 0), -128)
    editor.write('resistFire', '-200', 0)
    assert.equal(editor.read('resistFire', 0), -128)
    editor.write('acNatural', '40000', 0)
    assert.equal(editor.read('acNatural', 0), 32767)

    for (const junk of ['', 'abc', '12abc', '0x10', NaN, Infinity]) {
        assert.equal(editor.write('strength', junk, 0), false)
    }
    assert.equal(editor.read('strength', 0), 255)
})

test('refuses unknown or read only fields and invalid indexes', () => {
    const editor = new GamV20Editor(buildGam(party))
    assert.throws(() => editor.read('nope'))
    assert.throws(() => editor.read('toString'))
    assert.throws(() => editor.read('strength', 7))
    assert.throws(() => editor.readRecord('effects', 9, 0))
    assert.throws(() => editor.readRecord('variables', 0))
    assert.throws(() => editor.count('nope'))
    assert.throws(() => editor.write('signature', 'GAME'))
})

test('writes texts that fit and refuses the ones that do not', () => {
    const editor = new GamV20Editor(buildGam(party))
    assert.equal(editor.write('mediumPortrait', 'NAERIEM', 0), true)
    assert.equal(editor.read('mediumPortrait', 0), 'NAERIEM')
    assert.equal(editor.write('mediumPortrait', 'M', 0), true)
    assert.equal(editor.read('mediumPortrait', 0), 'M', 'the rest of the field is cleared')
    assert.equal(editor.write('scriptOverride', 'TOOLONGNAME', 0), false)
    assert.equal(editor.write('scriptOverride', 'bad name', 0), false)
    assert.equal(editor.write('scriptOverride', 'DPLAYER3', 0), true, 'a resource reference may use all 8 bytes')
    assert.equal(editor.read('scriptOverride', 0), 'DPLAYER3')
    assert.equal(editor.read('scriptClass', 0), '', 'the next field is untouched')

    assert.equal(editor.write('name', 'Gorion\u2019s Ward', 0), true)
    assert.equal(editor.read('name', 0), 'Gorion\u2019s Ward')
    assert.equal(editor.write('name', 'x'.repeat(32), 0), false, 'needs room for the terminator')
    assert.equal(editor.write('name', 'x'.repeat(31), 0), true)
})

test('sets and clears single flag bits', () => {
    const editor = new GamV20Editor(buildGam(party))
    editor.writeBit('creatureFlags', 11, true, 0)
    editor.writeBit('creatureFlags', 31, true, 0)
    editor.writeBit('creatureFlags', 11, true, 0)
    assert.equal(editor.read('creatureFlags', 0), 0x80000800)
    editor.writeBit('creatureFlags', 31, false, 0)
    editor.writeBit('creatureFlags', 3, false, 0)
    assert.equal(editor.read('creatureFlags', 0), 0x800)
    assert.equal(editor.read('creatureFlags', 1), 0)
})

test('adds and removes effects, keeping every other offset consistent', () => {
    const original = buildGam(party)
    const editor = new GamV20Editor(original.slice())

    // Grow the first creature: the second one moves, and must read the same.
    assert.equal(editor.addRecord('effects', {opcode: 126, param1: -2, resource: 'SPCL812'}, 0), 2)
    assert.equal(editor.toUint8Array().length, original.length + EFFECT_V2_SIZE)
    assert.equal(editor.count('effects', 0), 3)
    assert.deepEqual(
        (({opcode, param1, timing, probability1, resource}) => ({opcode, param1, timing, probability1, resource}))(editor.readRecord('effects', 2, 0)),
        {opcode: 126, param1: -2, timing: 9, probability1: 100, resource: 'SPCL812'},
    )
    assert.equal(editor.read('creSize', 0), CRE_FIXED_SIZE + 3 * EFFECT_V2_SIZE)
    assert.equal(editor.read('creOffset', 1), new GamV20Editor(original).read('creOffset', 1) + EFFECT_V2_SIZE)
    assert.equal(editor.characterName(1), 'imoen2')
    assert.deepEqual(editor.proficiencies(1).map(p => p.type), [91, 96])
    assert.equal(new GamV20Editor(editor.toUint8Array().slice()).isValid, true)

    assert.equal(editor.writeRecord('effects', 2, {param1: 7, resource: 'not a resref'}, 0), false)
    assert.equal(editor.readRecord('effects', 2, 0).param1, 7, 'valid fields are still written')
    assert.equal(editor.readRecord('effects', 2, 0).resource, 'SPCL812')

    editor.removeRecord('effects', 2, 0)
    assert.deepEqual(editor.toUint8Array(), original)

    // Removing from the middle keeps the order of the rest.
    editor.removeRecord('effects', 0, 1)
    assert.deepEqual(editor.readRecords('effects', 1).map(e => e.param2), [105, 96])
})

test('adds proficiencies as effects and drops them at zero stars', () => {
    const original = buildGam(party)
    const editor = new GamV20Editor(original.slice())
    editor.setProficiency(0, 115, 3)
    assert.deepEqual(editor.proficiencies(0).at(-1), {type: 115, stars: 3, originalStars: 0})
    editor.setProficiency(0, 115, 0)
    assert.deepEqual(editor.toUint8Array(), original)
    assert.equal(editor.setProficiency(0, 115, 'x'), false)

    // Dual-classed: parameter 1 packs both classes.
    editor.writeBit('creatureFlags', 3, true, 0)
    assert.deepEqual(editor.proficiencies(0)[0], {type: 90, stars: 2, originalStars: 0})
    editor.setProficiency(0, 90, 1, 4)
    assert.deepEqual(editor.proficiencies(0)[0], {type: 90, stars: 1, originalStars: 4})
    assert.equal(editor.readRecord('effects', 0, 0).param1, 4 * 8 + 1)
})

test('adds variables and journal entries to a file that has none', () => {
    const original = buildGam(party)
    const editor = new GamV20Editor(original.slice())
    assert.equal(editor.count('variables'), 0)
    assert.equal(editor.addRecord('variables', {name: 'CHAPTER', value: 3}), 0)
    assert.equal(editor.addRecord('journal', {text: 1000, chapter: 3}), 0)
    assert.equal(editor.addRecord('variables', {name: 'SPRITE_IS_DEADIMOEN', value: -1}), 1)
    assert.equal(editor.toUint8Array().length, original.length + 84 + 12 + 84)
    assert.deepEqual(editor.readRecords('variables'), [{name: 'CHAPTER', value: 3}, {name: 'SPRITE_IS_DEADIMOEN', value: -1}])
    assert.deepEqual(editor.readRecord('journal', 0), {text: 1000, time: 0, chapter: 3, readBy: 255, section: 0, location: 255})
    assert.equal(editor.writeRecord('variables', 0, {value: '7'}), true)
    assert.equal(editor.writeRecord('variables', 0, {name: 'x'.repeat(33)}), false)

    const reopened = new GamV20Editor(editor.toUint8Array().slice())
    assert.deepEqual(reopened.readRecord('variables', 0), {name: 'CHAPTER', value: 7})
    assert.equal(reopened.characterName(1), 'imoen2')

    editor.removeRecord('variables', 0)
    assert.deepEqual(editor.readRecords('variables'), [{name: 'SPRITE_IS_DEADIMOEN', value: -1}])
    assert.equal(editor.count('journal'), 1)
})

test('lists characters that are out of the party after the party', () => {
    const bytes = buildGam(party)
    const view = new DataView(bytes.buffer)
    // Reuse the second party struct as the only non-party one.
    view.setUint32(0x24, 1, true)
    view.setUint32(0x30, HEADER_SIZE + NPC_STRUCT_SIZE, true)
    view.setUint32(0x34, 1, true)
    const editor = new GamV20Editor(bytes)
    assert.equal(editor.partyCount, 1)
    assert.equal(editor.characterCount, 2)
    assert.equal(editor.characterName(1), 'imoen2')
    editor.addRecord('effects', {opcode: 1}, 0)
    assert.equal(editor.characterName(1), 'imoen2')
    assert.equal(editor.count('effects', 1), 3)
})

test('puts items in slots and keeps the slot table consistent when one is removed', () => {
    const editor = new GamV20Editor(buildGam(party))
    assert.equal(editor.inventory(0).length, 38)
    assert.ok(editor.inventory(0).every(slot => slot.item === null))

    assert.equal(editor.setItem(0, 9, {resource: 'SW1H01'}), true)
    assert.equal(editor.setItem(0, 18, {resource: 'POTN08', charges1: 5}), true)
    assert.equal(editor.setItem(0, 21, {resource: 'AROW01', charges1: 40, flags: 0}), true)
    assert.equal(editor.setItem(0, 22, {resource: 'not a resref'}), false)
    assert.equal(editor.count('items', 0), 3, 'a refused item leaves nothing behind')
    assert.deepEqual(editor.inventory(0)[18], {
        slot: 18,
        index: 1,
        item: {resource: 'POTN08', expiration: 0, charges1: 5, charges2: 0, charges3: 0, flags: 1},
    })
    assert.equal(editor.setItem(0, 18, {charges1: 9}), true, 'an occupied slot is updated')
    assert.equal(editor.count('items', 0), 3)

    editor.clearItem(0, 9)
    assert.equal(editor.count('items', 0), 2)
    assert.equal(editor.inventory(0)[9].item, null)
    assert.equal(editor.inventory(0)[18].item.charges1, 9)
    assert.equal(editor.inventory(0)[21].item.resource, 'AROW01')
    assert.deepEqual(editor.readRecords('itemSlots', 0).slice(38), [{index: 0}, {index: 0}], 'selected weapon words are untouched')

    // The other creature and the effects of this one are where they were.
    assert.deepEqual(editor.proficiencies(0).map(p => p.type), [90, 104])
    assert.equal(editor.characterName(1), 'imoen2')
    assert.throws(() => editor.setItem(0, 38, {resource: 'SW1H01'}))
    assert.throws(() => editor.addRecord('itemSlots', {}, 0))
})

test('memorizes and forgets spells, keeping each level in its own group', () => {
    const original = buildGam(party)
    const editor = new GamV20Editor(original.slice())
    const groups = () => {
        const memorized = editor.readRecords('memorizedSpells', 0).map(spell => spell.resource)
        return editor.readRecords('memorization', 0).map(({first, count}) => memorized.slice(first, first + count))
    }

    assert.equal(editor.memorizeSpell(0, 1, 1, 'SPWI211'), true)
    assert.equal(editor.memorizeSpell(0, 1, 0, 'SPWI112'), true)
    assert.equal(editor.memorizeSpell(0, 1, 1, 'SPWI211'), true)
    assert.equal(editor.memorizeSpell(0, 1, 0, 'SPWI102'), true)
    assert.equal(editor.memorizeSpell(0, 0, 0, 'SPPR101'), false, 'no priest spells for this creature')
    assert.deepEqual(groups(), [['SPWI112', 'SPWI102'], ['SPWI211', 'SPWI211']])
    assert.equal(editor.readRecord('memorizedSpells', 0, 0).flags, 1)

    assert.equal(editor.forgetSpell(0, 1, 0, 'spwi112'), true, 'resource names are not case sensitive')
    assert.deepEqual(groups(), [['SPWI102'], ['SPWI211', 'SPWI211']])
    assert.equal(editor.forgetSpell(0, 1, 0, 'SPWI112'), false)

    const known = editor.addRecord('knownSpells', {resource: 'SPWI211', level: 1, type: 1}, 0)
    editor.removeKnownSpell(0, known)
    assert.deepEqual(groups(), [['SPWI102'], []], 'removing a known spell forgets its copies')
    assert.equal(editor.count('knownSpells', 0), 0)
    assert.equal(editor.characterName(1), 'imoen2')
    assert.deepEqual(editor.proficiencies(1).map(p => p.type), [91, 96])
})
