// Name tables generated from the games (see tools/extract-game-data.mjs). They are large, so they are
// only fetched when a view needs them, and the editor works without them: names are simply not shown.

let itemsAndSpells
let stats
const creatureNames = new Map()

/** @returns {Promise<{items: Object, spells: Object}>} resource -> [name, ...] (see the generated files) */
export function loadItemsAndSpells() {
    itemsAndSpells ??= Promise.all([import('../data/game/items.js'), import('../data/game/spells.js')])
        .then(([{items}, {spells}]) => ({items, spells}))
        .catch(() => ({items: {}, spells: {}}))
    return itemsAndSpells
}

/**
 * What items and spells do: larger than the name tables, and only the pickers need it.
 * @returns {Promise<{itemStats: Object, spellStats: Object}>}
 */
export function loadStats() {
    stats ??= Promise.all([import('../data/game/itemStats.js'), import('../data/game/spellStats.js')])
        .then(([{itemStats}, {spellStats}]) => ({itemStats, spellStats}))
        .catch(() => ({itemStats: {}, spellStats: {}}))
    return stats
}

const GAMES = ['bg2ee', 'bgee']
const NO_STRING = 0xffffffff

/**
 * String references are specific to each game, so the table to use depends on which game the save is from.
 * Nothing in the header says so (both games name their areas alike), but the cast does: each character
 * carries a reference to its name, and only in the table of the right game does that reference give the
 * name the character goes by in scripts.
 * @returns {Promise<Object>} string reference -> creature name
 */
export function loadCreatureNames(editor) {
    const characters = Array.from({length: editor.characterCount}, (_, index) => ({
        strref: editor.read('longName', index),
        scriptName: editor.read('nonPcCharsName', index),
    }))
    return Promise.all(GAMES.map(loadTable)).then(tables => bestNameTable(tables, characters))
}

function loadTable(game) {
    if (!creatureNames.has(game)) {
        creatureNames.set(game, import(`../data/game/creatureNames.${game}.js`)
            .then(module => module.creatureNames)
            .catch(() => ({})))
    }
    return creatureNames.get(game)
}

const letters = text => String(text).toLowerCase().replace(/[^a-z]/g, '')

/**
 * @param {Object[]} tables Candidate tables, in order of preference
 * @param {{strref: number, scriptName: string}[]} characters
 * @returns {Object} The table that names most characters the way their script name does; the first one on a tie
 */
export function bestNameTable(tables, characters) {
    const score = table => characters.filter(({strref, scriptName}) => {
        const name = strref === NO_STRING ? '' : letters(table[strref] ?? '')
        const script = letters(scriptName)
        // "Haer'Dalis" is HaerDalis in scripts and "Imoen" may be Imoen2: one has to start with the other.
        return name.length > 2 && script.length > 2 && (name.startsWith(script) || script.startsWith(name))
    }).length
    return tables.reduce((best, table) => score(table) > score(best) ? table : best, tables[0])
}
