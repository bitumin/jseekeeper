// Layouts of the variable-length records of a saved game.
// fields: name -> [offset, format, size in bytes (texts only)]
// defaults and fill describe a new record: everything is zero except the listed values and byte ranges.

// EFF V1, as embedded in a CRE whose "effect version" is 0.
export const EFFECT_V1 = {
    size: 48,
    fields: {
        opcode: [0x00, 'u16'],
        target: [0x02, 'u8'],
        power: [0x03, 'u8'],
        param1: [0x04, 'i32'],
        param2: [0x08, 'u32'],
        timing: [0x0c, 'u8'],
        resistance: [0x0d, 'u8'],
        duration: [0x0e, 'u32'],
        probability1: [0x12, 'u8'],
        probability2: [0x13, 'u8'],
        resource: [0x14, 'resref', 8],
        diceThrown: [0x1c, 'u32'],
        diceSides: [0x20, 'u32'],
        saveType: [0x24, 'u32'],
        saveBonus: [0x28, 'i32'],
        special: [0x2c, 'u32'],
    },
    defaults: {timing: 9, probability1: 100},
}

// EFF V2, as embedded in a CRE whose "effect version" is 1: the file format minus its 8 byte header.
export const EFFECT_V2 = {
    size: 264,
    fields: {
        opcode: [0x08, 'u32'],
        target: [0x0c, 'u32'],
        power: [0x10, 'u32'],
        param1: [0x14, 'i32'],
        param2: [0x18, 'u32'],
        timing: [0x1c, 'u16'],
        duration: [0x20, 'u32'],
        probability1: [0x24, 'u16'],
        probability2: [0x26, 'u16'],
        resource: [0x28, 'resref', 8],
        diceThrown: [0x30, 'u32'],
        diceSides: [0x34, 'u32'],
        saveType: [0x38, 'u32'],
        saveBonus: [0x3c, 'i32'],
        special: [0x40, 'u32'],
        resistance: [0x54, 'u32'],
    },
    defaults: {timing: 9, probability1: 100},
    // What the engine writes for an effect that did not come from a spell or item:
    // caster and target coordinates of -1, parent resource slot of -1 and "first apply" set.
    fill: [[0x78, 0x88, 0xff], [0x9c, 0xa0, 0xff], [0xc4, 0xc5, 1]],
}

// The engine only reads and writes the integer value of a variable.
export const VARIABLE = {
    size: 84,
    fields: {
        name: [0x00, 'chars', 32],
        value: [0x28, 'i32'],
    },
}

export const JOURNAL_ENTRY = {
    size: 12,
    fields: {
        text: [0x00, 'u32'], // String reference
        time: [0x04, 'u32'], // Game time, in seconds
        chapter: [0x08, 'u8'],
        readBy: [0x09, 'u8'],
        section: [0x0a, 'u8'],
        location: [0x0b, 'u8'], // 0xFF = dialog.tlk
    },
    defaults: {readBy: 0xff, location: 0xff},
}

// --- Creature inventory and spell book ---

export const ITEM = {
    size: 20,
    fields: {
        resource: [0x00, 'resref', 8],
        expiration: [0x08, 'u16'],
        charges1: [0x0a, 'u16'], // Quantity, for stackable items
        charges2: [0x0c, 'u16'],
        charges3: [0x0e, 'u16'],
        flags: [0x10, 'u32'], // Bit 0 identified, 1 unstealable, 2 stolen, 3 undroppable
    },
    defaults: {flags: 1},
}

// One word per slot: index into the items of the creature, or 0xFFFF when empty.
// The last two words are not slots: they hold the selected weapon and its ability.
export const ITEM_SLOT = {
    size: 2,
    fields: {index: [0x00, 'u16']},
}
export const ITEM_SLOT_COUNT = 38
export const ITEM_SLOT_WORDS = 40
export const EMPTY_SLOT = 0xffff

export const KNOWN_SPELL = {
    size: 12,
    fields: {
        resource: [0x00, 'resref', 8],
        level: [0x08, 'u16'], // Spell level minus one
        type: [0x0a, 'u16'], // 0 priest, 1 wizard, 2 innate
    },
}

// One per spell type and level: how many spells fit, and which slice of the memorized spells belongs to it.
export const MEMORIZATION = {
    size: 16,
    fields: {
        level: [0x00, 'u16'], // Spell level minus one
        slots: [0x02, 'u16'],
        slotsAfterEffects: [0x04, 'u16'],
        type: [0x06, 'u16'],
        first: [0x08, 'u32'],
        count: [0x0c, 'u32'],
    },
}

export const MEMORIZED_SPELL = {
    size: 12,
    fields: {
        resource: [0x00, 'resref', 8],
        flags: [0x08, 'u32'], // Bit 0: memorized (clear once cast)
    },
    defaults: {flags: 1},
}
