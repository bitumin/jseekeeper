// Generates the name tables of public/src/data/game/ from installed copies of the games:
//
//     node tools/extract-game-data.mjs bg2ee="/path/to/Baldur's Gate II Enhanced Edition" bgee="/path/to/Baldur's Gate Enhanced Edition"
//
// For each game it reads chitin.key, the BIF archives it points to, the override folder and dialog.tlk
// (set LANGUAGE to use another one than en_US), and writes:
//   items.js               item resource -> [name, item type, maximum stack, price, weight, charges of each ability]
//   spells.js              spell resource -> [name, spell type, level, school]
//   itemStats.js           item resource -> numbers the game shows about it: enchantment, requirements,
//                          attack of its first ability, effects while equipped and on use
//   spellStats.js          spell resource -> range, casting time and effects of its first ability
//   creatureNames.<id>.js  string reference -> creature name, one file per game
// Items and spells of all the games are merged; when two games define the same resource the first one
// listed wins. String references differ between games, hence one creature table each.
// Only names and numbers are extracted: no descriptions and no images. The editor loads these tables on demand.
import {closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, writeFileSync} from 'node:fs'
import {basename, dirname, extname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {opcodes} from '../public/src/data/opcodes.js'

const TYPE_ITM = 0x3ed
const TYPE_SPL = 0x3ee
const TYPE_CRE = 0x3f1
const EXTENSIONS = {'.itm': TYPE_ITM, '.spl': TYPE_SPL, '.cre': TYPE_CRE}
const NO_STRING = 0xffffffff

const language = process.env.LANGUAGE || 'en_US'
const games = process.argv.slice(2).map(argument => argument.split(/=(.*)/s).slice(0, 2))
if (!games.length || games.some(([id, dir]) => !/^[a-z0-9]+$/.test(id) || !dir || !existsSync(join(dir, 'chitin.key')))) {
    console.error('Usage: node tools/extract-game-data.mjs <id>=<game directory with chitin.key> ...')
    process.exit(1)
}
const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public/src/data/game')

const ascii = (buffer, offset, length) => {
    const end = buffer.indexOf(0, offset)
    return buffer.toString('latin1', offset, end === -1 || end > offset + length ? offset + length : end)
}

// --- dialog.tlk: string reference -> text ---

function readStrings(path) {
    const tlk = readFileSync(path)
    if (tlk.toString('latin1', 0, 8) !== 'TLK V1  ') {
        throw new Error(`${path} is not a TLK V1 file`)
    }
    const count = tlk.readUInt32LE(0x0a)
    const stringsOffset = tlk.readUInt32LE(0x0e)
    return strref => {
        if (strref >= count) {
            return ''
        }
        const entry = 0x12 + strref * 26
        const offset = stringsOffset + tlk.readUInt32LE(entry + 0x12)
        return tlk.toString('utf8', offset, offset + tlk.readUInt32LE(entry + 0x16)).trim()
    }
}

// --- chitin.key and BIF archives: every resource of the types we want ---

function* readResources(gameDir, types) {
    const seen = new Set()

    // Files in the override folder win over the archives.
    const override = join(gameDir, 'override')
    if (existsSync(override)) {
        for (const file of readdirSync(override)) {
            const type = EXTENSIONS[extname(file).toLowerCase()]
            if (types.includes(type)) {
                const name = basename(file, extname(file)).toUpperCase()
                seen.add(`${type}:${name}`)
                yield {name, type, data: readFileSync(join(override, file))}
            }
        }
    }

    const key = readFileSync(join(gameDir, 'chitin.key'))
    if (key.toString('latin1', 0, 8) !== 'KEY V1  ') {
        throw new Error('chitin.key is not a KEY V1 file')
    }
    const bifCount = key.readUInt32LE(0x08)
    const resourceCount = key.readUInt32LE(0x0c)
    const bifsOffset = key.readUInt32LE(0x10)
    const resourcesOffset = key.readUInt32LE(0x14)

    const bifPaths = Array.from({length: bifCount}, (_, i) => {
        const entry = bifsOffset + i * 12
        const path = ascii(key, key.readUInt32LE(entry + 4), key.readUInt16LE(entry + 8))
        return join(gameDir, ...path.replace(/^:/, '').split(/[\\/:]/))
    })

    const wanted = new Map() // bif index -> [{name, type, index}]
    for (let i = 0; i < resourceCount; i++) {
        const entry = resourcesOffset + i * 14
        const type = key.readUInt16LE(entry + 8)
        const name = ascii(key, entry, 8).toUpperCase()
        if (!types.includes(type) || seen.has(`${type}:${name}`)) {
            continue
        }
        seen.add(`${type}:${name}`)
        const locator = key.readUInt32LE(entry + 10)
        const bif = locator >>> 20
        wanted.set(bif, [...(wanted.get(bif) ?? []), {name, type, index: locator & 0x3fff}])
    }

    for (const [bif, resources] of wanted) {
        if (!existsSync(bifPaths[bif])) {
            console.warn(`Skipping missing archive ${bifPaths[bif]}`)
            continue
        }
        const file = openSync(bifPaths[bif], 'r')
        try {
            const read = (offset, length) => {
                const buffer = Buffer.alloc(length)
                readSync(file, buffer, 0, length, offset)
                return buffer
            }
            const header = read(0, 20)
            if (header.toString('latin1', 0, 8) !== 'BIFFV1  ') {
                console.warn(`Skipping ${bifPaths[bif]}: not an uncompressed BIFF V1 archive`)
                continue
            }
            const entries = read(header.readUInt32LE(0x10), header.readUInt32LE(0x08) * 16)
            const byIndex = new Map()
            for (let offset = 0; offset < entries.length; offset += 16) {
                byIndex.set(entries.readUInt32LE(offset) & 0x3fff, [entries.readUInt32LE(offset + 4), entries.readUInt32LE(offset + 8)])
            }
            for (const {name, type, index} of resources) {
                const location = byIndex.get(index)
                if (location) {
                    yield {name, type, data: read(...location)}
                }
            }
        } finally {
            closeSync(file)
        }
    }
}

// --- Extraction ---

const items = {}
const spells = {}
const itemStats = {}
const spellStats = {}

const FEATURE_SIZE = 48

// Effects that only change how things look or sound, or that are plumbing for scripts, say nothing a player
// would read in the stats of an item or spell: they are left out.
const HIDDEN_EFFECT_KINDS = ['Colour', 'Graphics', 'Text', 'Script', 'Overlay', 'Empty', 'Button', 'Animation', 'Removal']
const HIDDEN_EFFECTS = new Set([61, 174, 206, 328])
const isShownEffect = opcode => !HIDDEN_EFFECTS.has(opcode)
    && !HIDDEN_EFFECT_KINDS.some(kind => opcodes[opcode]?.startsWith(`${kind}:`))

/** Drops the zeros (and empty texts) at the end of a list, to keep the generated files small. */
function trim(values) {
    const result = [...values]
    while (result.length && (result.at(-1) === 0 || result.at(-1) === '')) {
        result.pop()
    }
    return result
}

/**
 * Effects ("feature blocks") of an item or spell, as [opcode, parameter 1, parameter 2, dice thrown, dice size, resource].
 * @param {number} table Offset of the feature block table
 */
function readEffects(data, table, index, count) {
    const effects = []
    for (let i = index; i < index + count && table + (i + 1) * FEATURE_SIZE <= data.length; i++) {
        const effect = table + i * FEATURE_SIZE
        if (!isShownEffect(data.readUInt16LE(effect))) {
            continue
        }
        effects.push(trim([
            data.readUInt16LE(effect),
            data.readInt32LE(effect + 0x04),
            data.readUInt32LE(effect + 0x08),
            data.readUInt32LE(effect + 0x1c),
            data.readUInt32LE(effect + 0x20),
            ascii(data, effect + 0x14, 8).toUpperCase(),
        ]))
    }
    return effects
}
const creatureNames = {} // game id -> table

for (const [id, gameDir] of games) {
    const stringOf = readStrings(join(gameDir, 'lang', language, 'dialog.tlk'))
    const nameOf = strref => strref === NO_STRING ? '' : stringOf(strref)
    creatureNames[id] = {}

    for (const {name, type, data} of readResources(gameDir, [TYPE_ITM, TYPE_SPL, TYPE_CRE])) {
        const signature = data.toString('latin1', 0, 8)
        if (type === TYPE_ITM && signature === 'ITM V1  ') {
            const itemName = nameOf(data.readUInt32LE(0x0c)) || nameOf(data.readUInt32LE(0x08))
            if (!itemName || Object.hasOwn(items, name)) {
                continue
            }
            // Charges of each ability (extended header), as a new copy of the item would have.
            const abilitiesOffset = data.readUInt32LE(0x64)
            const abilityCount = Math.min(3, data.readUInt16LE(0x68))
            const charges = []
            for (let i = 0; i < abilityCount && abilitiesOffset + (i + 1) * 56 <= data.length; i++) {
                charges.push(data.readUInt16LE(abilitiesOffset + i * 56 + 0x22))
            }
            while (charges.length && charges.at(-1) === 0) {
                charges.pop()
            }
            items[name] = [itemName, data.readUInt16LE(0x1c), data.readUInt16LE(0x38), data.readUInt32LE(0x34), data.readUInt32LE(0x4c), ...charges]

            const features = data.readUInt32LE(0x6a)
            const stats = {
                enchantment: data.readUInt32LE(0x60),
                flags: data.readUInt32LE(0x18),
                lore: data.readUInt16LE(0x42),
                proficiency: data.readUInt8(0x31),
                // Minimum level, strength, strength bonus, intelligence, dexterity, wisdom, constitution, charisma
                requires: trim([data.readUInt16LE(0x24), data.readUInt8(0x26), data.readUInt8(0x28), data.readUInt8(0x2a),
                    data.readUInt8(0x2c), data.readUInt8(0x2e), data.readUInt8(0x30), data.readUInt8(0x32)]),
                equipped: readEffects(data, features, data.readUInt16LE(0x6e), data.readUInt16LE(0x70)),
            }
            if (abilityCount > 0 && abilitiesOffset + 56 <= data.length) {
                const ability = abilitiesOffset
                // Attack type, range, speed factor, THAC0 bonus, dice thrown, dice size, damage bonus, damage type
                stats.attack = [data.readUInt8(ability), data.readUInt16LE(ability + 0x0e), data.readUInt8(ability + 0x12),
                    data.readInt16LE(ability + 0x14), data.readUInt8(ability + 0x18), data.readUInt8(ability + 0x16),
                    data.readInt16LE(ability + 0x1a), data.readUInt16LE(ability + 0x1c)]
                stats.onUse = readEffects(data, features, data.readUInt16LE(ability + 0x20), data.readUInt16LE(ability + 0x1e))
            }
            itemStats[name] = Object.fromEntries(Object.entries(stats).filter(([, value]) => Array.isArray(value) ? value.length : value))
        } else if (type === TYPE_SPL && signature === 'SPL V1  ') {
            const spellName = nameOf(data.readUInt32LE(0x08))
            if (spellName && !Object.hasOwn(spells, name)) {
                spells[name] = [spellName, data.readUInt16LE(0x1c), data.readUInt32LE(0x34), data.readUInt8(0x25)]
                const abilities = data.readUInt32LE(0x64)
                if (data.readUInt16LE(0x68) > 0 && abilities + 40 <= data.length) {
                    spellStats[name] = {
                        range: data.readUInt16LE(abilities + 0x0e),
                        castingTime: data.readUInt16LE(abilities + 0x12),
                        effects: readEffects(data, data.readUInt32LE(0x6a), data.readUInt16LE(abilities + 0x20), data.readUInt16LE(abilities + 0x1e)),
                    }
                }
            }
        } else if (type === TYPE_CRE && signature === 'CRE V1.0') {
            for (const offset of [0x08, 0x0c]) {
                const strref = data.readUInt32LE(offset)
                const creatureName = nameOf(strref)
                if (creatureName) {
                    creatureNames[id][strref] = creatureName
                }
            }
        }
    }
}

// --- Output ---

function write(file, exportName, comment, table, key = name => JSON.stringify(name)) {
    const lines = Object.keys(table).sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
        .map(name => `    ${key(name)}: ${JSON.stringify(table[name])},`)
    const source = [
        '// Generated by tools/extract-game-data.mjs from installed copies of the games. Do not edit by hand.',
        `// ${comment}`,
        `export const ${exportName} = {`,
        ...lines,
        '}',
        '',
    ].join('\n')
    writeFileSync(join(outDir, file), source)
    console.log(`${file}: ${lines.length} entries, ${(source.length / 1024).toFixed(0)} KB`)
}

mkdirSync(outDir, {recursive: true})
write('items.js', 'items', 'Item resource -> [name, item type, maximum stack, price, weight, charges of each ability...]', items)
write('spells.js', 'spells', 'Spell resource -> [name, spell type (1 wizard, 2 priest, 4 innate), level, school]', spells)
write('itemStats.js', 'itemStats', 'Item resource -> {enchantment, flags, lore, proficiency, requires, attack, equipped, onUse} (see tools/extract-game-data.mjs)', itemStats)
write('spellStats.js', 'spellStats', 'Spell resource -> {range, castingTime, effects} of its first ability', spellStats)
for (const [id] of games) {
    write(`creatureNames.${id}.js`, 'creatureNames', `String reference -> creature name (${id})`, creatureNames[id], name => name)
}
