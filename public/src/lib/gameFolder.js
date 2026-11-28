import {GameFiles} from './GameFiles.js'

// The game installation the user has pointed the editor at, if any. It is where icons and descriptions
// come from: the editor itself only ships names. Nothing of it is uploaded or kept after the page closes.

let current = null
const listeners = new Set()

/** @returns {GameFiles|null} */
export const getGame = () => current

/** @param {GameFiles|null} game An opened GameFiles */
export function setGame(game) {
    current = game
    listeners.forEach(listener => listener(game))
}

/**
 * @param {Iterable<File>} files The files of a folder picked by the user
 * @returns {Promise<boolean>} False when the folder does not hold a game we can read
 */
export async function useGameFolder(files) {
    const game = GameFiles.fromFiles(files)
    if (!game || !await game.open()) {
        return false
    }
    setGame(game)
    return true
}

/** @returns {Function} Call it to stop listening */
export function onGameChange(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
}
