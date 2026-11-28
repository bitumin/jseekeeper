import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GameFiles, decodeBam} from '../public/src/lib/GameFiles.js'

const ascii = text => [...text].map(char => char.charCodeAt(0))
const u16 = value => [value & 0xff, value >> 8]
const u32 = value => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, value >>> 24]
const resref = name => [...ascii(name), ...Array(8 - name.length).fill(0)]

/** A BAM V1 with one 3x2 frame: green is transparent, red and blue are colours 1 and 2. */
function buildBam({runLength}) {
    const pixels = runLength
        ? [0, 1, 1, 2, 0, 0] // "0, 1" is a run of two transparent pixels
        : [0, 0, 1, 2, 0, 1]
    const palette = Array(1024).fill(0)
    palette.splice(0, 12, 0, 255, 0, 0, /* red */ 0, 0, 255, 0, /* blue */ 255, 0, 0, 0)
    const framesOffset = 0x18
    const paletteOffset = framesOffset + 12 + 4
    const dataOffset = paletteOffset + 1024 + 2
    return new Uint8Array([
        ...ascii('BAM V1  '), ...u16(1), 1, 0, ...u32(framesOffset), ...u32(paletteOffset), ...u32(paletteOffset + 1024),
        ...u16(3), ...u16(2), ...u16(0), ...u16(0), ...u32(runLength ? dataOffset : (dataOffset | 0x80000000) >>> 0),
        ...u16(1), ...u16(0), // One cycle
        ...palette,
        ...u16(0), // Frame lookup table
        ...pixels,
    ])
}

test('decodes plain and run-length encoded BAM frames', async () => {
    const expected = [0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0, 255, 0, 0, 255]
    for (const runLength of [false, true]) {
        const icon = await decodeBam(buildBam({runLength}))
        assert.equal(icon.width, 3)
        assert.equal(icon.height, 2)
        assert.deepEqual([...icon.data], runLength
            ? [0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0]
            : expected)
    }
    assert.equal(await decodeBam(new Uint8Array(ascii('BAM V2  '))), null)
})

test('finds resources through chitin.key, the archives and the override folder', async () => {
    // One archive holding an item whose name is string 1 and whose description is string 2.
    const item = new Uint8Array(0x72)
    item.set(ascii('ITM V1  '))
    item.set(u32(0xffffffff), 0x08)
    item.set(u32(1), 0x0c)
    item.set(u32(0xffffffff), 0x50)
    item.set(u32(2), 0x54)
    const bif = new Uint8Array([...ascii('BIFFV1  '), ...u32(1), ...u32(0), ...u32(20), ...u32(5), ...u32(36), ...u32(item.length), ...u16(0x3ed), ...u16(0), ...item])
    const bifName = ascii('data\\Items.bif\0')
    const key = new Uint8Array([
        ...ascii('KEY V1  '), ...u32(1), ...u32(1), ...u32(24), ...u32(24 + 12 + bifName.length),
        ...u32(bif.length), ...u32(36), ...u16(bifName.length), ...u16(1),
        ...bifName,
        ...resref('SW1H01'), ...u16(0x3ed), ...u32(5),
    ])
    const strings = ['zero', 'Bastard Sword', 'A sword.\nIt is sharp.']
    let offset = 0
    const entries = strings.flatMap(text => {
        const entry = [...u16(1), ...resref(''), ...u32(0), ...u32(0), ...u32(offset), ...u32(text.length)]
        offset += text.length
        return entry
    })
    const tlk = new Uint8Array([...ascii('TLK V1  '), ...u16(0), ...u32(strings.length), ...u32(18 + entries.length), ...entries, ...ascii(strings.join(''))])

    const files = {'chitin.key': key, 'Data/Items.bif': bif, 'lang/en_US/dialog.tlk': tlk}
    const reads = []
    const source = extra => ({
        paths: Object.keys({...files, ...extra}),
        read: async (path, start = 0, length) => {
            reads.push(path)
            const bytes = {...files, ...extra}[path]
            return bytes.subarray(start, length === undefined ? undefined : start + length)
        },
    })

    const game = new GameFiles(source())
    assert.equal(await game.open(), true)
    assert.deepEqual(await game.item('sw1h01'), {name: 'Bastard Sword', description: 'A sword.\nIt is sharp.', icon: null})
    assert.equal(await game.item('NOPE'), null)
    assert.equal(await game.string(0xffffffff), '')
    assert.equal(await game.string(99), '')
    const readsSoFar = reads.length
    await game.item('SW1H01')
    assert.equal(reads.length, readsSoFar, 'results are cached')

    // A file in the override folder wins over the archive.
    const overridden = item.slice()
    overridden.set(u32(0), 0x0c)
    const modded = new GameFiles(source({'override/SW1H01.itm': overridden}))
    await modded.open()
    assert.equal((await modded.item('SW1H01')).name, 'zero')

    assert.equal(await new GameFiles({paths: ['readme.txt'], read: async () => new Uint8Array()}).open(), false)
})
