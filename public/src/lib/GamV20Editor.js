import {fields} from '../data/fields.js'
import {
    EFFECT_V1, EFFECT_V2, EMPTY_SLOT, ITEM, ITEM_SLOT, ITEM_SLOT_COUNT, ITEM_SLOT_WORDS,
    JOURNAL_ENTRY, KNOWN_SPELL, MEMORIZATION, MEMORIZED_SPELL, VARIABLE,
} from '../data/structs.js'
import {secondsToDhms} from '../utils/time.js'

const HEADER_SIZE = 0xb4
const SUPPORTED_VERSIONS = ['V2.0', 'V2.1'] // Same layout; V2.1 is written by some ToB saves.
const NPC_STRUCT_SIZE = 352
const NPC_CRE_OFFSET = 0x04
const NPC_CRE_SIZE = 0x08
const CHAR_STATS_OFFSET = 0x00e4
const CRE_HEADER_SIZE = 0x2d4
const FAMILIAR_INFO_SIZE = 400
const MAX_CHARACTERS = 1024 // Sanity bound: the engine allows 6 party members and a save holds some dozens of NPCs.

// Every field of the GAM header that holds an offset from the start of the file.
const GAM_POINTERS = {
    partyStructs: 0x20,
    partyInventory: 0x28,
    otherStructs: 0x30,
    variables: 0x38,
    familiarExtra: 0x48,
    journal: 0x50,
    familiarInfo: 0x68,
    storedLocations: 0x6c,
    pocketPlaneLocations: 0x78,
}
const GAM_COUNTS = {partyStructs: 0x24, otherStructs: 0x34, variables: 0x3c, journal: 0x4c}
const FAMILIAR_INFO_EXTRA_POINTER = 0x48 // The familiar info block points at the "familiar extra" block too.

// Every field of the CRE header that holds an offset from the start of the CRE.
const CRE_POINTERS = {
    knownSpells: 0x2a0,
    memorizationInfo: 0x2a8,
    memorizedSpells: 0x2b0,
    itemSlots: 0x2b8,
    items: 0x2bc,
    effects: 0x2c4,
}
const CRE_EFFECTS_VERSION = 0x33
const EFFECT_LAYOUTS = [EFFECT_V1, EFFECT_V2]

// Lists of records of a creature: where the offset and the count are stored, and the layout of a record.
const CRE_LISTS = {
    knownSpells: {pointer: CRE_POINTERS.knownSpells, counter: 0x2a4, layout: KNOWN_SPELL},
    memorization: {pointer: CRE_POINTERS.memorizationInfo, counter: 0x2ac, layout: MEMORIZATION},
    memorizedSpells: {pointer: CRE_POINTERS.memorizedSpells, counter: 0x2b4, layout: MEMORIZED_SPELL},
    itemSlots: {pointer: CRE_POINTERS.itemSlots, fixedCount: ITEM_SLOT_WORDS, layout: ITEM_SLOT},
    items: {pointer: CRE_POINTERS.items, counter: 0x2c0, layout: ITEM},
    effects: {pointer: CRE_POINTERS.effects, counter: 0x2c8}, // The layout depends on the creature.
}

const OPCODE_PROFICIENCY = 233
const TIMING_PERMANENT_AFTER_DEATH = 9
const DUAL_CLASS_FLAGS = 0x1f8 // Creature flags: "original class was ..."

// format -> [size in bytes, signed]
const INTEGERS = {
    u8: [1, false], i8: [1, true],
    u16: [2, false], i16: [2, true],
    u32: [4, false], i32: [4, true],
}

const textDecoder = new TextDecoder('utf-8')
const textEncoder = new TextEncoder()

/**
 * Reads and edits a GAME V2.0 / V2.1 file (BALDUR.gam), as used by BG2, BG2: ToB and the Enhanced Editions.
 *
 * Fixed-size fields (data/fields.js) are overwritten in place. Lists of records (effects, items and spells
 * of a character, global variables, journal entries) can grow and shrink: the bytes are inserted or removed where the list
 * lives and every offset stored in the file that points past that spot is shifted. Anything this class does
 * not know about is therefore carried over untouched.
 *
 * Characters are numbered party first (0 to partyCount - 1), then the ones that are out of the party.
 */
export class GamV20Editor {
    #bytes
    #view
    #structs = [] // Offset of every NPC struct, valid or not.
    #characters = [] // [{struct, cre, creSize, stats}]
    #partyCount = 0
    #isValid = false

    /**
     * @param {ArrayBuffer|Uint8Array} data Contents of the GAM file. Fixed-size edits are made in place.
     */
    constructor(data) {
        this.#use(data instanceof Uint8Array ? data : new Uint8Array(data))
        this.#isValid = this.#parse()
    }

    /** @returns {boolean} */
    get isValid() {
        return this.#isValid
    }

    /** @returns {number} Number of party members, protagonist included. */
    get partyCount() {
        return this.#partyCount
    }

    /** @returns {number} Party members plus the characters that are out of the party. */
    get characterCount() {
        return this.#characters.length
    }

    /** @returns {string} */
    characterName(characterIdx) {
        // Only player-made characters carry their name in the NPC struct.
        return this.read('name', characterIdx) || this.read('nonPcCharsName', characterIdx)
    }

    /** @returns {boolean} */
    isDualClassed(characterIdx) {
        return (this.read('creatureFlags', characterIdx) & DUAL_CLASS_FLAGS) !== 0
    }

    /** @returns {Uint8Array} The (edited) file contents. */
    toUint8Array() {
        return this.#bytes
    }

    // --- Fixed-size fields ---

    /**
     * @param {string} fieldId Key of data/fields.js
     * @param {number} [characterIdx] Required for every field that is not of type "header"
     * @returns {number|string|boolean}
     */
    read(fieldId, characterIdx) {
        const field = getField(fieldId)
        if (!field.format) {
            throw new Error(`Field ${fieldId} cannot be read`)
        }
        return this.#get(this.#baseOffset(field, characterIdx) + field.offset, field.format, field.size)
    }

    /**
     * Writes a field. Out of range numbers are clamped to what the field can hold.
     * @returns {boolean} False (and nothing written) when the value is not a number, or is a text that does not fit.
     */
    write(fieldId, value, characterIdx) {
        const field = getField(fieldId)
        if (!isWritable(field.format)) {
            throw new Error(`Field ${fieldId} is read only`)
        }
        return this.#set(this.#baseOffset(field, characterIdx) + field.offset, field.format, field.size, value)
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

    // --- Lists of records ---
    // Per character: "effects", "items", "itemSlots" (fixed length), "knownSpells", "memorization", "memorizedSpells".
    // Per game: "variables" and "journal".

    /** @returns {number} */
    count(kind, characterIdx) {
        return this.#list(kind, characterIdx).count
    }

    /** @returns {Object} The fields of the record, as named in data/structs.js */
    readRecord(kind, index, characterIdx) {
        const list = this.#list(kind, characterIdx)
        const base = recordOffset(list, index)
        return Object.fromEntries(Object.entries(list.layout.fields)
            .map(([name, [offset, format, size]]) => [name, this.#get(base + offset, format, size)]))
    }

    /** @returns {Object[]} */
    readRecords(kind, characterIdx) {
        return Array.from({length: this.count(kind, characterIdx)}, (_, index) => this.readRecord(kind, index, characterIdx))
    }

    /**
     * Updates the given fields of a record.
     * @returns {boolean} False when any of the values was refused; the valid ones are written anyway.
     */
    writeRecord(kind, index, values, characterIdx) {
        const list = this.#list(kind, characterIdx)
        return this.#setRecordFields(list.layout, recordOffset(list, index), values)
    }

    /**
     * Adds a record, at the end unless an index is given. Fields that are not given take the defaults of a new record.
     * @returns {number} Index of the new record
     */
    addRecord(kind, values = {}, characterIdx, index) {
        const list = this.#list(kind, characterIdx)
        const {layout} = list
        index ??= list.count
        if (list.counter === undefined || !Number.isInteger(index) || index < 0 || index > list.count) {
            throw new Error(`Cannot add record ${index} to ${kind}`)
        }
        const record = new Uint8Array(layout.size)
        for (const [from, to, byte] of layout.fill ?? []) {
            record.fill(byte, from, to)
        }

        // An empty list may point nowhere: then it starts at the end of whatever contains it.
        const at = list.count === 0 && !list.isPlaced ? list.containerEnd : list.start + index * layout.size
        this.#resize(at, layout.size, list)
        if (list.count === 0 && !list.isPlaced) {
            this.#view.setUint32(list.pointer, at - list.base, true)
        }
        this.#bytes.set(record, at)
        this.#view.setUint32(list.counter, list.count + 1, true)
        this.#setRecordFields(layout, at, {...layout.defaults, ...values})
        return index
    }

    removeRecord(kind, index, characterIdx) {
        const list = this.#list(kind, characterIdx)
        if (list.counter === undefined) {
            throw new Error(`Cannot remove records from ${kind}`)
        }
        const at = recordOffset(list, index)
        this.#resize(at, -list.layout.size, list)
        this.#view.setUint32(list.counter, list.count - 1, true)
    }

    // --- Weapon proficiencies ---

    /**
     * Weapon proficiencies are permanent "proficiency" effects (opcode 233): parameter 2 is the proficiency type
     * and parameter 1 the number of stars. For dual-classed characters parameter 1 packs the stars of the active
     * class (bits 0-2) and of the original class (bits 3-5).
     * @returns {{type: number, stars: number, originalStars: number}[]}
     */
    proficiencies(characterIdx) {
        const isDual = this.isDualClassed(characterIdx)
        return this.#proficiencyEffects(characterIdx).map(({effect}) => ({
            type: effect.param2,
            stars: isDual ? effect.param1 & 7 : effect.param1,
            originalStars: isDual ? (effect.param1 >> 3) & 7 : 0,
        }))
    }

    /**
     * Sets the stars of a proficiency, adding the effect when the character lacks it
     * and removing it when no stars are left.
     * @returns {boolean} False when a value is not a number.
     */
    setProficiency(characterIdx, type, stars, originalStars = 0) {
        const isDual = this.isDualClassed(characterIdx)
        const clamp = (value, max) => Math.min(max, Math.max(0, Math.trunc(toNumber(value))))
        stars = clamp(stars, isDual ? 7 : 255)
        originalStars = isDual ? clamp(originalStars, 7) : 0
        if (Number.isNaN(stars) || Number.isNaN(originalStars)) {
            return false
        }
        const param1 = originalStars * 8 + stars
        const existing = this.#proficiencyEffects(characterIdx).filter(({effect}) => effect.param2 === type)
        if (param1 === 0) {
            existing.reverse().forEach(({index}) => this.removeRecord('effects', index, characterIdx))
        } else if (existing.length) {
            this.writeRecord('effects', existing[0].index, {param1}, characterIdx)
        } else {
            this.addRecord('effects', {opcode: OPCODE_PROFICIENCY, param1, param2: type}, characterIdx)
        }
        return true
    }

    #proficiencyEffects(characterIdx) {
        return this.readRecords('effects', characterIdx)
            .map((effect, index) => ({effect, index}))
            .filter(({effect}) => effect.opcode === OPCODE_PROFICIENCY && effect.timing === TIMING_PERMANENT_AFTER_DEATH)
    }

    // --- Inventory ---

    /**
     * @returns {{slot: number, index: number, item: Object|null}[]} One entry per inventory slot;
     * empty when the creature has no usable slot table.
     */
    inventory(characterIdx) {
        const slots = this.readRecords('itemSlots', characterIdx)
        const items = this.readRecords('items', characterIdx)
        return slots.slice(0, ITEM_SLOT_COUNT).map(({index}, slot) =>
            index < items.length ? {slot, index, item: items[index]} : {slot, index: -1, item: null})
    }

    /**
     * Puts an item in a slot, or updates the one that is there.
     * @param {Object} values Fields of an item record: resource, charges1 to charges3, flags
     * @returns {boolean} False when a value was refused; an empty slot is then left empty.
     */
    setItem(characterIdx, slot, values) {
        const {index} = this.#slot(characterIdx, slot)
        if (index !== -1) {
            return this.writeRecord('items', index, values, characterIdx)
        }
        const added = this.addRecord('items', {}, characterIdx)
        if (!this.writeRecord('items', added, values, characterIdx)) {
            this.removeRecord('items', added, characterIdx)
            return false
        }
        this.writeRecord('itemSlots', slot, {index: added}, characterIdx)
        return true
    }

    /** Empties a slot, removing its item from the creature. */
    clearItem(characterIdx, slot) {
        const {index} = this.#slot(characterIdx, slot)
        if (index === -1) {
            return
        }
        this.removeRecord('items', index, characterIdx)
        // The items after the removed one moved down by one.
        this.readRecords('itemSlots', characterIdx).slice(0, ITEM_SLOT_COUNT).forEach(({index: other}, otherSlot) => {
            if (other === index) {
                this.writeRecord('itemSlots', otherSlot, {index: EMPTY_SLOT}, characterIdx)
            } else if (other > index && other !== EMPTY_SLOT) {
                this.writeRecord('itemSlots', otherSlot, {index: other - 1}, characterIdx)
            }
        })
    }

    #slot(characterIdx, slot) {
        const entry = this.inventory(characterIdx)[slot]
        if (!entry) {
            throw new Error(`Invalid slot ${slot}`)
        }
        return entry
    }

    // --- Spells ---
    // Types: 0 priest, 1 wizard, 2 innate. Levels are stored minus one (0 is a first level spell).

    /**
     * Memorizes one more copy of a spell. The memorized spells of each type and level are stored together,
     * so the new one is inserted at the end of its group and the groups after it are shifted.
     * @returns {boolean} False when the creature has no memorization entry for that type and level.
     */
    memorizeSpell(characterIdx, type, level, resource) {
        const infos = this.readRecords('memorization', characterIdx)
        const target = infos.findIndex(info => info.type === type && info.level === level)
        if (target === -1) {
            return false
        }
        const position = Math.min(infos[target].first + infos[target].count, this.count('memorizedSpells', characterIdx))
        this.addRecord('memorizedSpells', {resource}, characterIdx, position)
        infos.forEach((info, i) => {
            if (i === target) {
                this.writeRecord('memorization', i, {first: position - info.count, count: info.count + 1}, characterIdx)
            } else if (info.first >= position) {
                this.writeRecord('memorization', i, {first: info.first + 1}, characterIdx)
            }
        })
        return true
    }

    /**
     * Forgets one memorized copy of a spell.
     * @returns {boolean} False when no copy of it is memorized at that type and level.
     */
    forgetSpell(characterIdx, type, level, resource) {
        const infos = this.readRecords('memorization', characterIdx)
        const memorized = this.readRecords('memorizedSpells', characterIdx)
        const target = infos.findIndex(info => info.type === type && info.level === level)
        if (target === -1) {
            return false
        }
        const {first, count} = infos[target]
        let position = -1
        for (let i = Math.min(first + count, memorized.length) - 1; i >= first; i--) {
            if (sameResource(memorized[i].resource, resource)) {
                position = i
                break
            }
        }
        if (position === -1) {
            return false
        }
        this.removeRecord('memorizedSpells', position, characterIdx)
        infos.forEach((info, i) => {
            if (i === target) {
                this.writeRecord('memorization', i, {count: info.count - 1}, characterIdx)
            } else if (info.first > position) {
                this.writeRecord('memorization', i, {first: info.first - 1}, characterIdx)
            }
        })
        return true
    }

    /** Removes a known spell and every memorized copy of it. */
    removeKnownSpell(characterIdx, index) {
        const {resource, type, level} = this.readRecord('knownSpells', index, characterIdx)
        while (this.forgetSpell(characterIdx, type, level, resource)) {
            // Keep forgetting.
        }
        this.removeRecord('knownSpells', index, characterIdx)
    }

    // --- Parsing ---

    #use(bytes) {
        this.#bytes = bytes
        this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    }

    #parse() {
        if (this.#bytes.length < HEADER_SIZE
            || this.read('signature') !== 'GAME'
            || !SUPPORTED_VERSIONS.includes(this.read('version'))) {
            return false
        }

        const structs = []
        const characters = []
        let partyCount = 0
        for (const group of ['partyStructs', 'otherStructs']) {
            const offset = this.#view.getUint32(GAM_POINTERS[group], true)
            const count = this.#view.getUint32(GAM_COUNTS[group], true)
            const isParty = group === 'partyStructs'
            if (count > MAX_CHARACTERS || !this.#inFile(offset, count * NPC_STRUCT_SIZE)) {
                if (isParty) {
                    return false
                }
                continue
            }
            for (let i = 0; i < count; i++) {
                const struct = offset + NPC_STRUCT_SIZE * i
                const cre = this.#view.getUint32(struct + NPC_CRE_OFFSET, true)
                const creSize = this.#view.getUint32(struct + NPC_CRE_SIZE, true)
                structs.push(struct)
                if (creSize >= CRE_HEADER_SIZE && this.#inFile(cre, creSize)) {
                    characters.push({struct, cre, creSize, stats: struct + CHAR_STATS_OFFSET})
                } else if (isParty) {
                    return false // A party member without creature data: not a file we can edit safely.
                }
            }
            if (isParty) {
                partyCount = characters.length
            }
        }
        this.#structs = structs
        this.#characters = characters
        this.#partyCount = partyCount
        return true
    }

    #inFile(offset, size) {
        return offset >= 0 && size >= 0 && offset + size <= this.#bytes.length
    }

    #character(characterIdx) {
        const character = this.#characters[characterIdx]
        if (!character) {
            throw new Error(`Invalid character ${characterIdx}`)
        }
        return character
    }

    #baseOffset(field, characterIdx) {
        switch (field.type) {
            case 'header':
                return 0
            case 'npc-struct':
                return this.#character(characterIdx).struct
            case 'cre':
                return this.#character(characterIdx).cre
            case 'char-stats':
                return this.#character(characterIdx).stats
            default:
                throw new Error(`Unknown field type ${field.type}`)
        }
    }

    // --- Lists ---

    /**
     * Describes where a list of records lives.
     * base: what its offset is relative to; pointer and counter: where its offset and count are stored;
     * containerEnd: end of the file or of the creature; isPlaced: whether its offset can be trusted.
     */
    #list(kind, characterIdx) {
        let list
        if (Object.hasOwn(CRE_LISTS, kind)) {
            const character = this.#character(characterIdx)
            const {pointer, counter, fixedCount} = CRE_LISTS[kind]
            const layout = CRE_LISTS[kind].layout ?? EFFECT_LAYOUTS[this.#bytes[character.cre + CRE_EFFECTS_VERSION]]
            if (!layout) {
                throw new Error('Unknown effect structure version')
            }
            list = {
                layout,
                character,
                fixedCount,
                base: character.cre,
                pointer: character.cre + pointer,
                counter: counter === undefined ? undefined : character.cre + counter,
                containerEnd: character.cre + character.creSize,
                minOffset: CRE_HEADER_SIZE,
            }
        } else if (kind === 'variables' || kind === 'journal') {
            list = {
                layout: kind === 'variables' ? VARIABLE : JOURNAL_ENTRY,
                base: 0,
                pointer: GAM_POINTERS[kind],
                counter: GAM_COUNTS[kind],
                containerEnd: this.#bytes.length,
                minOffset: HEADER_SIZE,
            }
        } else {
            throw new Error(`Unknown list ${kind}`)
        }

        const offset = this.#view.getUint32(list.pointer, true)
        list.start = list.base + offset
        list.count = list.fixedCount ?? this.#view.getUint32(list.counter, true)
        list.isPlaced = offset >= list.minOffset && list.start <= list.containerEnd
        if (list.start + list.count * list.layout.size > list.containerEnd || (list.count > 0 && !list.isPlaced)) {
            list.count = 0 // Corrupt: show nothing rather than read out of bounds.
            list.isPlaced = false
        }
        return list
    }

    /**
     * Inserts (delta > 0, zero filled) or removes (delta < 0) bytes at an offset of the file,
     * and shifts every stored offset that points past that spot.
     * @param {number} at Offset from the start of the file
     * @param {number} delta Bytes to insert, or minus the bytes to remove
     * @param {Object} list The list being resized; its own offset stays put even when it points exactly at `at`
     */
    #resize(at, delta, list) {
        const old = this.#bytes
        const removed = Math.max(0, -delta)

        // Where offsets are stored: [position of the field, what the offset is relative to].
        const pointers = Object.values(GAM_POINTERS).map(position => [position, 0])
        const familiarInfo = this.#view.getUint32(GAM_POINTERS.familiarInfo, true)
        if (familiarInfo >= HEADER_SIZE && this.#inFile(familiarInfo, FAMILIAR_INFO_SIZE)) {
            pointers.push([familiarInfo + FAMILIAR_INFO_EXTRA_POINTER, 0])
        }
        for (const struct of this.#structs) {
            pointers.push([struct + NPC_CRE_OFFSET, 0])
        }
        if (list.character) {
            for (const position of Object.values(CRE_POINTERS)) {
                pointers.push([list.character.cre + position, list.character.cre])
            }
        }

        const bytes = new Uint8Array(old.length + delta)
        bytes.set(old.subarray(0, at))
        bytes.set(old.subarray(at + removed), at + removed + delta)

        // Anything that was at or after `moved` is now `delta` bytes further.
        const moved = at + removed
        const shift = position => position >= moved ? position + delta : position
        const view = new DataView(bytes.buffer)
        for (const [position, base] of pointers) {
            const target = base + this.#view.getUint32(position, true)
            // Offsets beyond the file (0xFFFFFFFF marks "none") are left alone.
            if (target >= moved && target <= old.length && position !== list.pointer) {
                view.setUint32(shift(position), target + delta - base, true)
            }
        }
        if (list.character) {
            const sizeField = shift(list.character.struct + NPC_CRE_SIZE)
            view.setUint32(sizeField, list.character.creSize + delta, true)
        }

        this.#use(bytes)
        if (!this.#parse()) {
            this.#use(old)
            this.#parse()
            throw new Error('Could not resize the file')
        }
    }

    #setRecordFields(layout, base, values) {
        let allWritten = true
        for (const [name, value] of Object.entries(values)) {
            if (!Object.hasOwn(layout.fields, name)) {
                throw new Error(`Invalid record field ${name}`)
            }
            const [offset, format, size] = layout.fields[name]
            allWritten = this.#set(base + offset, format, size, value) && allWritten
        }
        return allWritten
    }

    // --- Values ---

    #get(offset, format, size) {
        switch (format) {
            case 'str':
                return String.fromCharCode(...this.#bytes.subarray(offset, offset + size))
            case 'cstr':
            case 'chars':
            case 'resref': {
                const raw = this.#bytes.subarray(offset, offset + size)
                const end = raw.indexOf(0)
                return textDecoder.decode(end === -1 ? raw : raw.subarray(0, end))
            }
            case 'bool':
                return this.#getInt(offset, unsigned(size)) === 1
            case 'x10':
                return this.#getInt(offset, unsigned(size)) / 10
            case 'gameTime':
                return secondsToDhms((this.#getInt(offset, unsigned(size)) - 2100) * 12)
            case 'time15':
                return secondsToDhms(this.#getInt(offset, unsigned(size)) * 15)
            default:
                return this.#getInt(offset, format)
        }
    }

    /** @returns {boolean} Whether the value was accepted (and written). */
    #set(offset, format, size, value) {
        if (format === 'cstr' || format === 'chars' || format === 'resref') {
            const text = encodeText(value, format, size)
            if (!text) {
                return false
            }
            this.#bytes.fill(0, offset, offset + size)
            this.#bytes.set(text, offset)
            return true
        }

        let number = toNumber(value)
        if (format === 'x10') {
            format = unsigned(size)
            number = Math.round(number * 10)
        } else {
            number = Math.trunc(number)
        }
        if (Number.isNaN(number)) {
            return false
        }
        const [bytes, signed] = INTEGERS[format]
        const bits = bytes * 8
        const min = signed ? -(2 ** (bits - 1)) : 0
        const max = signed ? 2 ** (bits - 1) - 1 : 2 ** bits - 1
        this.#setInt(offset, format, Math.min(max, Math.max(min, number)))
        return true
    }

    #getInt(offset, format) {
        switch (format) {
            case 'u8': return this.#view.getUint8(offset)
            case 'i8': return this.#view.getInt8(offset)
            case 'u16': return this.#view.getUint16(offset, true)
            case 'i16': return this.#view.getInt16(offset, true)
            case 'u32': return this.#view.getUint32(offset, true)
            case 'i32': return this.#view.getInt32(offset, true)
            default: throw new Error(`Unknown format ${format}`)
        }
    }

    #setInt(offset, format, value) {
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

const unsigned = size => 'u' + size * 8

// Resource references are not case sensitive.
const sameResource = (a, b) => a.toUpperCase() === b.toUpperCase()

const isWritable = format => format in INTEGERS || ['x10', 'cstr', 'chars', 'resref'].includes(format)

function getField(fieldId) {
    const field = Object.hasOwn(fields, fieldId) ? fields[fieldId] : undefined
    if (!field) {
        throw new Error(`Invalid field ${fieldId}`)
    }
    return field
}

function recordOffset(list, index) {
    if (!Number.isInteger(index) || index < 0 || index >= list.count) {
        throw new Error(`Invalid record ${index}`)
    }
    return list.start + index * list.layout.size
}

/**
 * @returns {Uint8Array|null} The bytes to store, or null when the text does not fit the field.
 * "resref" (resource reference) and "chars" are ASCII and may fill the whole field;
 * "cstr" is free text and keeps a terminating NUL.
 */
function encodeText(value, format, size) {
    const text = String(value)
    if (format === 'resref' || format === 'chars') {
        const allowed = format === 'resref' ? /^[\x21-\x7e]*$/ : /^[\x20-\x7e]*$/
        return text.length <= size && allowed.test(text) ? textEncoder.encode(text) : null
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
