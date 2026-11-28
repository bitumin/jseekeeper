// Reads an installed copy of the game: resources through chitin.key and the BIF archives (or the override
// folder), texts from dialog.tlk and icons from BAM files. Everything is read on demand, a few bytes at a
// time, so nothing but what is shown is ever loaded. Runs in the browser and in Node.

const TYPE_BAM = 0x3e8
const TYPE_ITM = 0x3ed
const TYPE_SPL = 0x3ee
const EXTENSIONS = {bam: TYPE_BAM, itm: TYPE_ITM, spl: TYPE_SPL}
const NO_STRING = 0xffffffff

const latin1 = new TextDecoder('latin1')
const utf8 = new TextDecoder('utf-8')

const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const ascii = (bytes, offset, length) => {
    const slice = bytes.subarray(offset, offset + length)
    const end = slice.indexOf(0)
    return latin1.decode(end === -1 ? slice : slice.subarray(0, end))
}

export class GameFiles {
    #source
    #resources = new Map() // "type:NAME" -> {bif, index}
    #override = new Map() // "type:NAME" -> path
    #bifPaths = []
    #bifTables = new Map() // bif index -> Promise<Map<index, [offset, size]>>
    #tlk = null // {path, count, stringsOffset}
    #cache = new Map()

    /**
     * @param {{paths: string[], read: (path: string, offset?: number, length?: number) => Promise<Uint8Array>}} source
     * Paths are relative to the folder that holds chitin.key and use forward slashes.
     */
    constructor(source) {
        this.#source = source
    }

    /**
     * Builds the source from the files of a folder picked with <input type="file" webkitdirectory>.
     * The game may be the picked folder itself or lie somewhere inside it.
     * @param {Iterable<File>} files
     * @returns {GameFiles|null} null when there is no chitin.key among the files
     */
    static fromFiles(files) {
        const all = [...files].map(file => [file.webkitRelativePath || file.name, file])
        const key = all.map(([path]) => path).filter(path => /(^|\/)chitin\.key$/i.test(path))
            .sort((a, b) => a.length - b.length)[0]
        if (key === undefined) {
            return null
        }
        const root = key.slice(0, key.length - 'chitin.key'.length)
        const byPath = new Map(all.filter(([path]) => path.startsWith(root)).map(([path, file]) => [path.slice(root.length), file]))
        return new GameFiles({
            paths: [...byPath.keys()],
            read: async (path, offset = 0, length) => {
                const file = byPath.get(path)
                const blob = file.slice(offset, length === undefined ? undefined : offset + length)
                return new Uint8Array(await blob.arrayBuffer())
            },
        })
    }

    /**
     * Reads the indexes. Must be awaited before anything else.
     * @param {string} [language] Folder under lang/ to take the texts from; English, or the first one found, by default
     * @returns {Promise<boolean>} False when this is not a game folder we can read
     */
    async open(language) {
        const paths = new Map(this.#source.paths.map(path => [path.toLowerCase(), path]))
        const keyPath = paths.get('chitin.key')
        if (!keyPath) {
            return false
        }
        const key = await this.#source.read(keyPath)
        if (ascii(key, 0, 8) !== 'KEY V1  ') {
            return false
        }
        const data = view(key)
        const bifCount = data.getUint32(0x08, true)
        const resourceCount = data.getUint32(0x0c, true)
        const bifsOffset = data.getUint32(0x10, true)
        const resourcesOffset = data.getUint32(0x14, true)
        this.#bifPaths = Array.from({length: bifCount}, (_, i) => {
            const entry = bifsOffset + i * 12
            const name = ascii(key, data.getUint32(entry + 4, true), data.getUint16(entry + 8, true))
            return paths.get(name.replace(/^:/, '').split(/[\\/:]/).join('/').toLowerCase())
        })
        const wanted = new Set(Object.values(EXTENSIONS))
        for (let i = 0; i < resourceCount; i++) {
            const entry = resourcesOffset + i * 14
            const type = data.getUint16(entry + 8, true)
            if (wanted.has(type)) {
                const locator = data.getUint32(entry + 10, true)
                this.#resources.set(`${type}:${ascii(key, entry, 8).toUpperCase()}`, {bif: locator >>> 20, index: locator & 0x3fff})
            }
        }
        for (const [lower, path] of paths) {
            const match = lower.match(/^override\/([^/]+)\.(bam|itm|spl)$/)
            if (match) {
                this.#override.set(`${EXTENSIONS[match[2]]}:${match[1].toUpperCase()}`, path)
            }
        }

        const tlkPath = paths.get(`lang/${(language ?? 'en_US').toLowerCase()}/dialog.tlk`)
            ?? [...paths].find(([lower]) => /^lang\/[^/]+\/dialog\.tlk$/.test(lower))?.[1]
            ?? paths.get('dialog.tlk')
        if (tlkPath) {
            const header = await this.#source.read(tlkPath, 0, 18)
            if (ascii(header, 0, 8) === 'TLK V1  ') {
                this.#tlk = {path: tlkPath, count: view(header).getUint32(0x0a, true), stringsOffset: view(header).getUint32(0x0e, true)}
            }
        }
        return true
    }

    /** @returns {Promise<string>} Text of a string reference; empty when there is none */
    async string(strref) {
        const tlk = this.#tlk
        if (!tlk || strref === NO_STRING || strref >= tlk.count) {
            return ''
        }
        const entry = view(await this.#source.read(tlk.path, 18 + strref * 26, 26))
        const length = entry.getUint32(0x16, true)
        if (length === 0) {
            return ''
        }
        return utf8.decode(await this.#source.read(tlk.path, tlk.stringsOffset + entry.getUint32(0x12, true), length)).trim()
    }

    /** @returns {Promise<Uint8Array|null>} Contents of a resource, from the override folder or the archives */
    async resource(name, type) {
        const id = `${type}:${name.toUpperCase()}`
        const overridden = this.#override.get(id)
        if (overridden) {
            return this.#source.read(overridden)
        }
        const location = this.#resources.get(id)
        const path = location && this.#bifPaths[location.bif]
        if (!path) {
            return null
        }
        if (!this.#bifTables.has(location.bif)) {
            this.#bifTables.set(location.bif, this.#readBifTable(path))
        }
        const entry = (await this.#bifTables.get(location.bif)).get(location.index)
        return entry ? this.#source.read(path, ...entry) : null
    }

    async #readBifTable(path) {
        const table = new Map()
        const header = await this.#source.read(path, 0, 20)
        if (ascii(header, 0, 8) !== 'BIFFV1  ') {
            return table // Compressed archives of the original games are not supported.
        }
        const count = view(header).getUint32(0x08, true)
        const entries = view(await this.#source.read(path, view(header).getUint32(0x10, true), count * 16))
        for (let i = 0; i < count; i++) {
            table.set(entries.getUint32(i * 16, true) & 0x3fff, [entries.getUint32(i * 16 + 4, true), entries.getUint32(i * 16 + 8, true)])
        }
        return table
    }

    /**
     * @returns {Promise<{name: string, description: string, icon: Object|null}|null>}
     * What the game shows for an item; null when the game does not have it.
     */
    item(name) {
        return this.#cached(`item:${name}`, async () => {
            const itm = await this.resource(name, TYPE_ITM)
            if (!itm || ascii(itm, 0, 4) !== 'ITM ') {
                return null
            }
            const data = view(itm)
            return {
                name: await this.string(data.getUint32(0x0c, true)) || await this.string(data.getUint32(0x08, true)),
                description: await this.string(data.getUint32(0x54, true)) || await this.string(data.getUint32(0x50, true)),
                icon: await this.icon(ascii(itm, 0x3a, 8)),
            }
        })
    }

    /** @returns {Promise<{name: string, description: string, icon: Object|null}|null>} */
    spell(name) {
        return this.#cached(`spell:${name}`, async () => {
            const spl = await this.resource(name, TYPE_SPL)
            if (!spl || ascii(spl, 0, 4) !== 'SPL ') {
                return null
            }
            const data = view(spl)
            return {
                name: await this.string(data.getUint32(0x08, true)),
                description: await this.string(data.getUint32(0x50, true)),
                icon: await this.#spellIcon(ascii(spl, 0x3a, 8)),
            }
        })
    }

    /** Spells name their small spell book icon (...C); the button the game shows elsewhere (...B) is nicer. */
    async #spellIcon(name) {
        return (/C$/i.test(name) && await this.icon(name.slice(0, -1) + 'B')) || this.icon(name)
    }

    /**
     * @returns {Promise<{width: number, height: number, data: Uint8ClampedArray}|null>}
     * The largest frame of a BAM, as RGBA pixels; null when it is missing or in a format we do not read.
     */
    icon(name) {
        return this.#cached(`icon:${name}`, async () => {
            const bam = name && await this.resource(name, TYPE_BAM)
            return bam ? decodeBam(bam) : null
        })
    }

    #cached(key, load) {
        key = key.toUpperCase()
        if (!this.#cache.has(key)) {
            this.#cache.set(key, load().catch(() => null))
        }
        return this.#cache.get(key)
    }
}

/** Decodes the largest frame of a BAM V1 file (plain or zlib compressed "BAMC"). */
export async function decodeBam(bytes) {
    if (ascii(bytes, 0, 8) === 'BAMCV1  ') {
        const stream = new Blob([bytes.subarray(12)]).stream().pipeThrough(new DecompressionStream('deflate'))
        bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    }
    if (ascii(bytes, 0, 8) !== 'BAM V1  ') {
        return null
    }
    const data = view(bytes)
    const frameCount = data.getUint16(0x08, true)
    const runIndex = bytes[0x0b] // Colour whose pixels are stored as runs
    const framesOffset = data.getUint32(0x0c, true)
    const paletteOffset = data.getUint32(0x10, true)

    let best = null
    for (let i = 0; i < frameCount; i++) {
        const entry = framesOffset + i * 12
        const frame = {width: data.getUint16(entry, true), height: data.getUint16(entry + 2, true), location: data.getUint32(entry + 8, true)}
        if (frame.width && frame.height && (!best || frame.width * frame.height > best.width * best.height)) {
            best = frame
        }
    }
    if (!best) {
        return null
    }

    // Palette entries are B, G, R, A. The transparent colour is the first pure green one (or the first entry),
    // and an alpha of zero means opaque unless the palette uses alpha at all.
    const palette = bytes.subarray(paletteOffset, paletteOffset + 1024)
    let transparent = 0
    let usesAlpha = false
    for (let i = 0; i < 256; i++) {
        usesAlpha ||= palette[i * 4 + 3] !== 0
    }
    for (let i = 0; i < 256; i++) {
        if (palette[i * 4] === 0 && palette[i * 4 + 1] === 255 && palette[i * 4 + 2] === 0) {
            transparent = i
            break
        }
    }

    const {width, height} = best
    const pixels = new Uint8ClampedArray(width * height * 4)
    const isRunLength = best.location >>> 31 === 0
    let offset = best.location & 0x7fffffff
    const put = (pixel, index) => {
        if (index === transparent) {
            return
        }
        pixels[pixel * 4] = palette[index * 4 + 2]
        pixels[pixel * 4 + 1] = palette[index * 4 + 1]
        pixels[pixel * 4 + 2] = palette[index * 4]
        pixels[pixel * 4 + 3] = usesAlpha && palette[index * 4 + 3] !== 0 ? palette[index * 4 + 3] : 255
    }
    for (let pixel = 0; pixel < width * height && offset < bytes.length;) {
        const index = bytes[offset++]
        if (isRunLength && index === runIndex) {
            for (let run = bytes[offset++] + 1; run > 0 && pixel < width * height; run--) {
                put(pixel++, index)
            }
        } else {
            put(pixel++, index)
        }
    }
    return {width, height, data: pixels}
}
