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

/**
 * String references are specific to each game, so the table to use depends on where the save comes from.
 * @returns {Promise<Object>} string reference -> creature name
 */
export function loadCreatureNames(editor) {
    const game = gameOf(editor)
    if (!creatureNames.has(game)) {
        creatureNames.set(game, import(`../data/game/creatureNames.${game}.js`)
            .then(module => module.creatureNames)
            .catch(() => ({})))
    }
    return creatureNames.get(game)
}

/** Areas of Baldur's Gate: Enhanced Edition and Siege of Dragonspear are named BG.... and BD....; BG2 uses AR.... and OH.... */
function gameOf(editor) {
    return /^B[GD]/i.test(editor.read('masterArea')) ? 'bgee' : 'bg2ee'
}
