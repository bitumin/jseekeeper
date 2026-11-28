import {fields} from '../data/fields.js'
import {secondsToDhms} from '../utils/time.js'

const HEADER_SIZE = 0xb4
const SUPPORTED_VERSIONS = ['V2.0', 'V2.1'] // Same layout; V2.1 is written by some ToB saves.
const NPC_STRUCT_SIZE = 352
const CHAR_STATS_OFFSET = 0x00e4
const MAX_PARTY_MEMBERS = 64 // Sanity bound, the engine allows 6.

const OPCODE_PROFICIENCY = 233
const TIMING_PERMANENT_AFTER_DEATH = 9

// Layout of the two effect structures a CRE can embed (offsets relative to the start of one effect).
const EFFECT_LAYOUTS = {
    0: {size: 48, opcode: [0x00, 2], param1: 0x04, timing: [0x0c, 1]}, // EFF V1
    1: {size: 264, opcode: [0x08, 4], param1: 0x14, timing: [0x1c, 2]}, // EFF V2 (embedded, no signature)
}

// format -> [size in bytes, signed]
const INTEGERS = {
    u8: [1, false], i8: [1, true],
    u16: [2, false], i16: [2, true],
    u32: [4, false], i32: [4, true],
}

const textDecoder = new TextDecoder('utf-8')
const textEncoder = new TextEncoder()

/**
 * Reads and edits (in place) the fixed-size fields of a GAME V2.0 / V2.1 file (BALDUR.gam),
 * as used by BG2, BG2: ToB and the Enhanced Editions.
 */
export class GamV20Editor {
    #bytes
    #view
    #characters = [] // [{struct, cre, stats, proficiencies: [param1 offset, ...]}]
    #isValid = false

    /**
     * @param {ArrayBuffer|Uint8Array} data Contents of the GAM file. Edited in place.
     */
    constructor(data) {
        this.#bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
        this.#view = new DataView(this.#bytes.buffer, this.#bytes.byteOffset, this.#bytes.byteLength)
        this.#isValid = this.#parse()
    }

    /** @returns {boolean} */
    get isValid() {
        return this.#isValid
    }

    /** @returns {number} Number of party members, protagonist included. */
    get partyCount() {
        return this.#characters.length
    }

    /** @returns {number} */
    proficiencyCount(characterIdx) {
        return this.#characters[characterIdx].proficiencies.length
    }

    /** @returns {string} */
    characterName(characterIdx) {
        // Only player-made characters carry their name in the NPC struct.
        return this.read('name', characterIdx) || this.read('nonPcCharsName', characterIdx)
    }

    /** @returns {Uint8Array} The (edited) file contents. */
    toUint8Array() {
        return this.#bytes
    }

    /**
     * @param {string} fieldId Key of data/fields.js
     * @param {number} [characterIdx] Required for every field that is not of type "header"
     * @param {number} [proficiencyIdx] Required for fields of type "proficiencies"
     * @returns {number|string|boolean}
     */
    read(fieldId, characterIdx, proficiencyIdx) {
        const field = getField(fieldId)
        return this.#decode(field, this.#baseOffset(field, characterIdx, proficiencyIdx) + field.offset, fieldId)
    }

    /**
     * Writes a field. Out of range numbers are clamped to what the field can hold.
     * @returns {boolean} False (and nothing written) when the value is not a number, or is a text that does not fit.
     */
    write(fieldId, value, characterIdx, proficiencyIdx) {
        const field = getField(fieldId)
        let format = field.format
        if (format === 'cstr' || format === 'resref') {
            const text = encodeText(value, field)
            if (!text) {
                return false
            }
            const offset = this.#baseOffset(field, characterIdx, proficiencyIdx) + field.offset
            this.#bytes.fill(0, offset, offset + field.size)
            this.#bytes.set(text, offset)
            return true
        }
        let number = toNumber(value)
        if (format === 'x10') {
            format = 'u' + field.size * 8
            number = Math.round(number * 10)
        } else {
            number = Math.trunc(number)
        }
        if (!(format in INTEGERS)) {
            throw new Error(`Field ${fieldId} is read only`)
        }
        if (Number.isNaN(number)) {
            return false
        }
        const offset = this.#baseOffset(field, characterIdx, proficiencyIdx) + field.offset
        this.#setInt(offset, format, number)
        return true
    }

    /** Sets or clears one bit of a flags field. */
    writeBit(fieldId, bit, on, characterIdx) {
        const flags = this.read(fieldId, characterIdx)
        const mask = 2 ** bit
        const isOn = Math.floor(flags / mask) % 2 === 1
        if (isOn !== Boolean(on)) {
            this.write(fieldId, on ? flags + mask : flags - mask, characterIdx)
        }
    }

    #parse() {
        if (this.#bytes.length < HEADER_SIZE
            || this.read('signature') !== 'GAME'
            || !SUPPORTED_VERSIONS.includes(this.read('version'))) {
            return false
        }

        const structsOffset = this.read('partyMembersStructOffset')
        const count = this.read('partyMembersStructCount')
        if (count > MAX_PARTY_MEMBERS || !this.#inFile(structsOffset, count * NPC_STRUCT_SIZE)) {
            return false
        }

        const characters = []
        for (let i = 0; i < count; i++) {
            const struct = structsOffset + NPC_STRUCT_SIZE * i
            const cre = this.#getInt(struct + fields.creOffset.offset, 'u32')
            const creSize = this.#getInt(struct + fields.creSize.offset, 'u32')
            if (creSize < fields.effectsCount.offset + 4 || !this.#inFile(cre, creSize)) {
                return false
            }
            characters.push({
                struct,
                cre,
                stats: struct + CHAR_STATS_OFFSET,
                proficiencies: this.#locateProficiencies(cre, creSize),
            })
        }
        this.#characters = characters
        return true
    }

    /**
     * Weapon proficiencies are stored as permanent "proficiency" effects (opcode 233) of the creature:
     * parameter 1 holds the number of stars and parameter 2 the proficiency type.
     * TODO: for dual-classed characters parameter 1 packs the stars of both classes (bits 0-2 and 3-5).
     * @returns {number[]} Offsets (from start of file) of parameter 1 of each proficiency effect
     */
    #locateProficiencies(cre, creSize) {
        const layout = EFFECT_LAYOUTS[this.#getInt(cre + fields.effectsVersion.offset, 'u8')]
        const effects = this.#getInt(cre + fields.effectsOffset.offset, 'u32')
        const count = this.#getInt(cre + fields.effectsCount.offset, 'u32')
        if (!layout || effects + count * layout.size > creSize) {
            return []
        }

        const offsets = []
        for (let i = 0; i < count; i++) {
            const effect = cre + effects + i * layout.size
            if (this.#getUint(effect + layout.opcode[0], layout.opcode[1]) === OPCODE_PROFICIENCY
                && this.#getUint(effect + layout.timing[0], layout.timing[1]) === TIMING_PERMANENT_AFTER_DEATH) {
                offsets.push(effect + layout.param1)
            }
        }
        return offsets
    }

    #inFile(offset, size) {
        return offset >= 0 && size >= 0 && offset + size <= this.#bytes.length
    }

    #baseOffset(field, characterIdx, proficiencyIdx) {
        if (field.type === 'header') {
            return 0
        }
        const character = this.#characters[characterIdx]
        if (!character) {
            throw new Error(`Invalid character ${characterIdx}`)
        }
        switch (field.type) {
            case 'npc-struct':
                return character.struct
            case 'cre':
                return character.cre
            case 'char-stats':
                return character.stats
            case 'proficiencies':
                if (!(proficiencyIdx in character.proficiencies)) {
                    throw new Error(`Invalid proficiency ${proficiencyIdx}`)
                }
                return character.proficiencies[proficiencyIdx]
            default:
                throw new Error(`Unknown field type ${field.type}`)
        }
    }

    #decode({format, size}, offset, fieldId) {
        switch (format) {
            case 'str':
                return String.fromCharCode(...this.#bytes.subarray(offset, offset + size))
            case 'cstr':
            case 'resref': {
                const raw = this.#bytes.subarray(offset, offset + size)
                const end = raw.indexOf(0)
                return textDecoder.decode(end === -1 ? raw : raw.subarray(0, end))
            }
            case 'bool':
                return this.#getUint(offset, size) === 1
            case 'x10':
                return this.#getUint(offset, size) / 10
            case 'gameTime':
                return secondsToDhms((this.#getUint(offset, size) - 2100) * 12)
            case 'time15':
                return secondsToDhms(this.#getUint(offset, size) * 15)
            default:
                if (format in INTEGERS) {
                    return this.#getInt(offset, format)
                }
                throw new Error(`Field ${fieldId} cannot be read`)
        }
    }

    #getUint(offset, size) {
        return this.#getInt(offset, 'u' + size * 8)
    }

    #getInt(offset, format) {
        switch (format) {
            case 'u8': return this.#view.getUint8(offset)
            case 'i8': return this.#view.getInt8(offset)
            case 'u16': return this.#view.getUint16(offset, true)
            case 'i16': return this.#view.getInt16(offset, true)
            case 'u32': return this.#view.getUint32(offset, true)
            case 'i32': return this.#view.getInt32(offset, true)
        }
    }

    #setInt(offset, format, value) {
        const [size, signed] = INTEGERS[format]
        const bits = size * 8
        const min = signed ? -(2 ** (bits - 1)) : 0
        const max = signed ? 2 ** (bits - 1) - 1 : 2 ** bits - 1
        value = Math.min(max, Math.max(min, value))
        switch (format) {
            case 'u8': return this.#view.setUint8(offset, value)
            case 'i8': return this.#view.setInt8(offset, value)
            case 'u16': return this.#view.setUint16(offset, value, true)
            case 'i16': return this.#view.setInt16(offset, value, true)
            case 'u32': return this.#view.setUint32(offset, value, true)
            case 'i32': return this.#view.setInt32(offset, value, true)
        }
    }
}

function getField(fieldId) {
    const field = Object.hasOwn(fields, fieldId) ? fields[fieldId] : undefined
    if (!field) {
        throw new Error(`Invalid field ${fieldId}`)
    }
    return field
}

/**
 * @returns {Uint8Array|null} The bytes to store, or null when the text does not fit the field.
 * Resource references are up to 8 printable ASCII characters; other texts keep a terminating NUL.
 */
function encodeText(value, {format, size}) {
    const text = String(value)
    if (format === 'resref') {
        return /^[\x21-\x7e]{0,8}$/.test(text) ? textEncoder.encode(text) : null
    }
    const bytes = textEncoder.encode(text)
    return bytes.length < size && !text.includes('\0') ? bytes : null
}

/** @returns {number} NaN unless the value is (or reads as) a finite decimal number. */
function toNumber(value) {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : NaN
    }
    const text = String(value).trim()
    return /^[+-]?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN
}
