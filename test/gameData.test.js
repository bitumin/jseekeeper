import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bestNameTable} from '../public/src/lib/gameData.js'

const NO_STRING = 0xffffffff

// The same string references mean different things in each game.
const second = {100: 'Aerie', 101: 'Haer\'Dalis', 102: 'Imoen', 103: 'Gibberling'}
const first = {100: 'Kivan', 101: 'Coran', 102: 'Xvart', 104: 'Imoen'}

test('picks the name table whose names agree with the script names of the cast', () => {
    const secondGameSave = [
        {strref: NO_STRING, scriptName: 'None'}, // The protagonist has no name reference
        {strref: 100, scriptName: 'Aerie'},
        {strref: 101, scriptName: 'HaerDalis'},
        {strref: 102, scriptName: 'Imoen2'},
    ]
    assert.equal(bestNameTable([first, second], secondGameSave), second)
    assert.equal(bestNameTable([second, first], secondGameSave), second)

    const firstGameSave = [
        {strref: NO_STRING, scriptName: 'None'},
        {strref: 100, scriptName: 'KIVAN'},
        {strref: 101, scriptName: 'coran'},
    ]
    assert.equal(bestNameTable([second, first], firstGameSave), first)
})

test('falls back to the first table when the cast says nothing', () => {
    assert.equal(bestNameTable([first, second], []), first)
    assert.equal(bestNameTable([first, second], [{strref: NO_STRING, scriptName: 'None'}]), first)
    assert.equal(bestNameTable([first, second], [{strref: 999, scriptName: 'Somebody'}]), first)
    // Very short names are not evidence: "Xan" would match too much.
    assert.equal(bestNameTable([first, second], [{strref: 100, scriptName: 'Ae'}]), first)
})
