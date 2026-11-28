import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GamV20Editor} from '../public/src/lib/GamV20Editor.js'

const HEADER_SIZE = 0xb4
const NPC_STRUCT_SIZE = 352
const CRE_HEADER_SIZE = 0x2d4
const EFFECT_V2_SIZE = 264

/** Builds a minimal GAME V2.0 file: one party member per entry, each with the given proficiencies. */
function buildGam(party) {
    const creSizes = party.map(member => CRE_HEADER_SIZE + member.proficiencies.length * EFFECT_V2_SIZE)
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
        view.setUint32(cre + 0x2c4, CRE_HEADER_SIZE, true)
        view.setUint32(cre + 0x2c8, member.proficiencies.length, true)
        member.proficiencies.forEach(([type, stars, timing = 9], p) => {
            const effect = cre + CRE_HEADER_SIZE + p * EFFECT_V2_SIZE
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
    assert.equal(editor.proficiencyCount(0), 2)
    assert.equal(editor.proficiencyCount(1), 2, 'non permanent proficiency effects are skipped')
    assert.deepEqual([editor.read('proficiencyType', 1, 1), editor.read('weaponProficiency', 1, 1)], [96, 1])
})

test('writes values in place and leaves the rest of the file untouched', () => {
    const original = buildGam(party)
    const editor = new GamV20Editor(original.slice())
    assert.equal(editor.write('strength', '25', 1), true)
    assert.equal(editor.write('thac0', '-10', 0), true)
    assert.equal(editor.write('acNatural', -7, 0), true)
    assert.equal(editor.write('partyGold', '99999'), true)
    assert.equal(editor.write('partyReputation', '18.5'), true)
    assert.equal(editor.write('weaponProficiency', '5', 0, 1), true)

    assert.equal(editor.read('strength', 1), 25)
    assert.equal(editor.read('strength', 0), 18)
    assert.equal(editor.read('thac0', 0), -10)
    assert.equal(editor.read('acNatural', 0), -7)
    assert.equal(editor.read('partyGold'), 99999)
    assert.equal(editor.read('partyReputation'), 18.5)
    assert.equal(editor.read('weaponProficiency', 0, 1), 5)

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
    assert.throws(() => editor.read('weaponProficiency', 0, 9))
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
