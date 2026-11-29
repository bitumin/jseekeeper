// The editor's own icons: pixel-style drawings on a 16x16 grid, generated from what is known about each
// item or spell (its kind, material, enchantment, effects), so every one gets its own. They are original
// artwork for this project and are not derived from the games' images.

import {itemCategoryOf} from './categories.js'

const STEEL = '#d4d7dc'
const STEEL_DARK = '#7d838c'
const WOOD = '#9a6634'
const LEATHER = '#6b4423'
const GOLD = '#e6b53c'
const RED = '#c8402f'
const BLUE = '#3b78c4'
const GREEN = '#3c9a5f'
const PURPLE = '#8a4fb5'
const PARCHMENT = '#f1e3b4'
const INK = '#2a2a2e'
const WHITE = '#ffffff'

const ITEM_FLAG_CURSED = 0x10
const ITEM_FLAG_SILVER = 0x100
const ITEM_FLAG_COLD_IRON = 0x200

// Colour of each kind of damage or harm an item or spell deals.
const ELEMENTS = {
    fire: '#ff8a1f', cold: '#7fd4ff', electricity: '#ffe14d', acid: '#8fd43a', poison: '#9acb3f', magic: '#d58cff', physical: WHITE,
}
const DAMAGE_ELEMENTS = {1: 'acid', 2: 'cold', 4: 'electricity', 8: 'fire', 32: 'poison', 64: 'magic', 512: 'fire', 1024: 'cold'}

// What varies from one item to the next of the same kind.
const GRIPS = [LEATHER, '#3d3d45', '#7a2f2f', '#2f4f7a', '#3f6b3f', '#5a3d7a']
const GUARDS = [GOLD, '#c98b3a', STEEL_DARK, '#b0b7c0', '#d9c27a']
const ACCENTS = [RED, BLUE, GREEN, PURPLE, GOLD, '#2aa7a7', '#d0589a', '#d98a2b']
const WOODS = [WOOD, '#7d5230', '#b07d45', '#5f4028']

const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`
const rect = (x, y, width, height, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`
const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`
const line = (path, stroke, width = 1) => `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const shape = (path, fill) => `<path d="${path}" fill="${fill}"/>`

/**
 * A stable number for a text: the same resource always gets the same variations. The bits are mixed well,
 * so names that differ in one character (RING06, RING07) still get unrelated colours.
 */
function hash(text) {
    let value = 2166136261
    for (const char of String(text)) {
        value = Math.imul(value ^ char.charCodeAt(0), 16777619)
    }
    value ^= value >>> 16
    value = Math.imul(value, 0x85ebca6b)
    value ^= value >>> 13
    value = Math.imul(value, 0xc2b2ae35)
    value ^= value >>> 16
    return value >>> 0
}
const pick = (list, seed) => list[seed % list.length]

/** @returns {string} A darker (amount < 0) or lighter (amount > 0) version of a #rrggbb colour */
function shade(colour, amount) {
    const target = amount < 0 ? 0 : 255
    const mix = Math.abs(amount)
    return '#' + [1, 3, 5].map(i => {
        const channel = parseInt(colour.slice(i, i + 2), 16)
        return Math.round(channel + (target - channel) * mix).toString(16).padStart(2, '0')
    }).join('')
}

/** The element of the first effect that deals elemental damage or poisons, if any. */
function elementOf(effects = []) {
    for (const [opcode, , modifier = 0] of effects) {
        if (opcode === 12 && DAMAGE_ELEMENTS[modifier >>> 16]) {
            return DAMAGE_ELEMENTS[modifier >>> 16]
        }
        if (opcode === 25) {
            return 'poison'
        }
    }
    return null
}

// --- Items ---

/** Colours of one item: metal from its material, a glow from what it does, the rest from its name. */
function paletteOf(resource, stats = {}) {
    const seed = hash(resource)
    const flags = stats.flags ?? 0
    const element = elementOf([...(stats.onUse ?? []), ...(stats.equipped ?? [])])
    return {
        metal: flags & ITEM_FLAG_SILVER ? '#f2f6fa' : flags & ITEM_FLAG_COLD_IRON ? '#8e959f' : STEEL,
        glow: flags & ITEM_FLAG_CURSED ? '#8e2fa8' : element ? ELEMENTS[element] : stats.enchantment ? '#6fb1f2' : null,
        grip: pick(GRIPS, seed),
        guard: pick(GUARDS, seed >>> 3),
        gem: pick(ACCENTS, seed >>> 6),
        accent: pick(ACCENTS, seed >>> 9),
        wood: pick(WOODS, seed >>> 12),
        variant: (seed >>> 15) % 2,
        enchantment: Math.min(5, stats.enchantment ?? 0),
    }
}

/** A metal part, with the glow of the item around it. */
const GLOW = 1.2 // Width of the outline; slim shapes take a thinner one, or the glow is all one sees.
const metal = (p, points, colour = p.metal, width = GLOW) =>
    (p.glow ? `<polygon points="${points}" fill="${p.glow}" stroke="${p.glow}" stroke-width="${width}" stroke-linejoin="round"/>` : '') + poly(points, colour)
const metalPath = (p, path, colour = p.metal, width = GLOW) =>
    (p.glow ? `<path d="${path}" fill="${p.glow}" stroke="${p.glow}" stroke-width="${width}" stroke-linejoin="round"/>` : '') + shape(path, colour)
const metalDot = (p, x, y, radius, colour = p.metal) => (p.glow ? dot(x, y, radius + 0.6, p.glow) : '') + dot(x, y, radius, colour)

// Weapons point from the grip at the bottom left to the tip at the top right.
const shaft = p => poly('1,14 2,15 14,3 13,2', p.wood)
const hilt = p => poly('2,9 3,8 8,13 7,14', p.guard) + poly('2,12 4,14 3,15 1,13', p.grip) + dot(1.7, 14.3, 1, p.gem)
const spikes = (x, y, reach, colour) => line(`M${x - reach} ${y}H${x + reach}M${x} ${y - reach}V${y + reach}M${x - reach * 0.7} ${y - reach * 0.7}L${x + reach * 0.7} ${y + reach * 0.7}M${x - reach * 0.7} ${y + reach * 0.7}L${x + reach * 0.7} ${y - reach * 0.7}`, colour)

const SWORDS = {
    long: p => metal(p, '12,1 15,1 15,4 7,12 4,9') + line('M14 2L6 10', WHITE, 0.6) + hilt(p),
    bastard: p => metal(p, '11,1 15,1 15,5 7,13 3,9') + line('M14 2L5.5 10.5', WHITE, 0.6) + line('M12.5 3.5L6.5 9.5', STEEL_DARK, 0.5)
        + poly('1,8 2.5,6.5 9.5,13.5 8,15', p.guard) + poly('2,12 4,14 3,15 1,13', p.grip) + dot(1.7, 14.3, 1, p.gem),
    great: p => metal(p, '11,0 16,0 16,5 9,12 4,7') + line('M15 1L7 9', WHITE, 0.7)
        + poly('2,6 3.5,4.5 11.5,12.5 10,14', p.guard) + poly('4,10 6,12 2,16 0,14', p.grip) + dot(1, 15, 1.1, p.gem),
    short: p => (p.variant
        ? metal(p, '9,4 13,2 12,7 8,11 5,8')
        : metal(p, '10,3 13,3 13,6 7,12 4,9')) + line('M12 4L6.5 9.5', WHITE, 0.6) + hilt(p),
    katana: p => metalPath(p, 'M5.5 9.5Q10 7 14.5 1Q15 7 7 11Z') + line('M13.5 3Q11 7 7 9.5', WHITE, 0.5)
        + dot(5.6, 10.4, 1.7, p.guard) + poly('3.8,10.6 5.4,12.2 2,15.6 0.4,14', p.grip) + line('M2 13L3.4 14.4M3.2 11.8L4.6 13.2', GOLD, 0.5),
    scimitar: p => metalPath(p, 'M4.5 9.5C8 9 12 6 13.5 1C16.5 6 13 11.5 7 12.5Z') + line('M13 3.5C12.5 7 10 9.5 6.5 10.5', WHITE, 0.5) + hilt(p),
}
const SWORD_OF_PROFICIENCY = {89: 'bastard', 90: 'long', 91: 'short', 93: 'great', 94: 'katana', 95: 'scimitar'}

const ITEM_ICONS = {
    'Large swords': (p, stats) => (SWORDS[SWORD_OF_PROFICIENCY[stats.proficiency]] ?? (stats.flags & 0x02 ? SWORDS.great : SWORDS.long))(p),
    'Small swords': (p, stats) => (SWORDS[SWORD_OF_PROFICIENCY[stats.proficiency]] ?? SWORDS.short)(p),
    'Daggers': p => (p.variant ? metal(p, '8,6 12,4 10,8 7,11 5,9', p.metal, 0.8) : metal(p, '9,5 11,5 11,7 7,11 5,9', p.metal, 0.8))
        + poly('3,9 4,8 8,12 7,13', p.guard) + poly('3,12 4,13 3,14 2,13', p.grip),
    'Axes': p => shaft(p) + (p.variant
        ? metal(p, '8,2 13,0 16,3 14,8 11,5') + metal(p, '5,7 7,5 9,7 8,10')
        : metal(p, '8,2 13,0 16,3 14,8 11,5')) + line('M13 1L15 3', WHITE, 0.6),
    'Hammers': p => shaft(p) + (p.variant ? metal(p, '7,4 11,0 16,5 12,9', STEEL_DARK) : metal(p, '8,3 11,0 16,5 13,8', STEEL_DARK)) + line('M11 1L15 5', p.metal, 0.8),
    'Maces and clubs': (p, stats) => stats.proficiency === 115
        ? poly('1,14 2,15 9,9 7,7', p.wood) + (p.glow ? poly('7,7 10,2 15,3 14,8 9,9', p.glow) : '') + poly('7.5,7 10.5,2.6 14.4,3.4 13.6,7.6 9,8.6', shade(p.wood, -0.15)) + line('M10 5L12 6M11.5 3.5L13 4.5', shade(p.wood, -0.4), 0.6)
        : shaft(p) + metalDot(p, 12, 4, 3.4, STEEL_DARK) + dot(11, 3, 1.2, p.metal) + line('M12 0V1M16 4H15M9 1L10 2M15 7L14 6', STEEL_DARK),
    'Morning stars': p => shaft(p) + spikes(12, 4, 4, p.glow ?? STEEL_DARK) + metalDot(p, 12, 4, 2.8) + dot(11, 3, 0.9, WHITE),
    'Flails': p => poly('1,14 2,15 7,10 6,9', p.wood) + line('M7 9L9 8L9 6L11 5', STEEL_DARK) + spikes(12, 4, 3.4, p.glow ?? STEEL_DARK) + metalDot(p, 12, 4, 2.3),
    'Quarterstaves': p => (p.glow ? line('M1.5 14.5L14.5 1.5', p.glow, 3) : '') + poly('1,14 2,15 15,2 14,1', p.wood)
        + poly('3,12 4,13 5,12 4,11', p.guard) + poly('11,4 12,5 13,4 12,3', p.guard) + (p.variant ? dot(14.5, 1.5, 1.5, p.gem) : ''),
    'Spears': p => shaft(p) + metal(p, '16,0 10,2 14,6') + line('M15 1L12 4', WHITE, 0.6) + (p.variant ? poly('9,5 11,7 10,8 8,6', p.accent) : ''),
    'Halberds': p => shaft(p) + metal(p, '16,0 12,1 15,4') + metal(p, '7,5 10,1 12,3 13,6 10,8') + line('M10 2L12 4', WHITE, 0.6),
    'Bows': (p, stats) => {
        // Short bows are smaller; some bows are recurved; limb tips, grip and wood change from bow to bow.
        const isShort = stats.proficiency === 105
        const [top, bottom] = isShort ? [3, 13] : [1, 15]
        const limb = p.variant
            ? `M5 ${top}Q9 ${top + 1} 11 ${(top + 8) / 2 + 1}Q12.5 8 11 ${(bottom + 8) / 2 - 1}Q9 ${bottom - 1} 5 ${bottom}`
            : `M5 ${top}Q${isShort ? 13 : 15} 8 5 ${bottom}`
        return (p.glow ? line(limb, p.glow, 2.4) : '') + line(limb, p.wood, 1.5)
            + line(`M5 ${top}V${bottom}`, PARCHMENT, 0.6)
            + dot(5, top, 0.9, p.accent) + dot(5, bottom, 0.9, p.accent)
            + rect(p.variant ? 10.6 : (isShort ? 8.2 : 9.2), 7, 1.6, 2, p.grip)
            + ((hash(p.wood + p.accent + p.grip) & 1) ? line('M5.5 8H13.5', STEEL_DARK, 0.6) + poly('15,8 13,7 13,9', p.metal) : '')
    },
    'Crossbows': p => rect(7, 3, 2, 12, p.wood) + (p.glow ? line('M2 7Q8 0 14 7', p.glow, 3) : '') + line('M2 7Q8 0 14 7', LEATHER, 1.5) + line('M2 7H14', PARCHMENT, 0.6) + rect(7.5, 1, 1, 6, p.metal),
    'Slings': p => line('M3 1Q5 13 8 13Q11 13 13 1', LEATHER, 1.2) + poly('5,11 11,11 10,14 6,14', p.wood) + metalDot(p, 8, 11, 1.7, STEEL_DARK),
    'Darts': p => line('M3 13L11 5', p.wood, 1.2) + metal(p, '15,1 9,4 12,7') + poly('1,12 4,12 4,15 1,15', p.accent),
    'Hand-to-hand': p => (p.glow ? rect(3.2, 2.2, 10.6, 7.6, p.glow) : '') + rect(4, 3, 9, 6, p.metal) + line('M6.5 3V7M9 3V7M11 3V7', STEEL_DARK, 0.6)
        + rect(2, 6, 3, 4, p.metal) + rect(5, 9, 7, 5, STEEL_DARK) + rect(5, 13, 7, 1, p.guard),

    'Arrows': p => line('M2 14L13 3', p.wood, 1) + metal(p, '16,0 10,2 14,6') + poly('1,11 4,12 5,15 2,14', p.accent),
    'Bolts': p => line('M3 13L12 4', LEATHER, 1.8) + metal(p, '15,1 10,3 13,6') + poly('2,11 5,12 4,15 1,14', p.accent),
    'Bullets': p => metalDot(p, 5, 10, 3, STEEL_DARK) + metalDot(p, 11, 10, 3, STEEL_DARK) + metalDot(p, 8, 5, 3) + dot(7, 4, 1, WHITE),

    'Armor': p => metal(p, '3,2 6,2 8,4 10,2 13,2 15,6 12,7 12,14 4,14 4,7 1,6') + line('M8 4V14M4 10H12', STEEL_DARK, 0.7) + rect(4, 13, 8, 1, p.accent),
    'Shields': p => metal(p, '2,2 14,2 14,8 8,15 2,8') + (p.variant
        ? poly('4,4 12,4 12,8 8,12 4,8', p.accent) + dot(8, 7, 1.6, p.guard)
        : poly('4,4 8,4 8,12 4,8', p.accent) + poly('8,4 12,4 12,8 8,12', shade(p.accent, -0.3))),
    'Helmets': p => metalPath(p, 'M3 13V8Q3 2 8 2Q13 2 13 8V13H10V8H6V13Z') + line('M8 2V8', STEEL_DARK, 0.8) + poly('7,0 9,0 8,3', p.accent),
    'Cloaks and robes': p => (p.glow ? poly('4.4,0.4 11.6,0.4 15.8,14.6 0.2,14.6', p.glow) : '') + poly('5,1 11,1 15,14 1,14', p.accent)
        + line('M8 2V14', shade(p.accent, -0.35), 0.8) + (p.variant ? line('M1.5 13.2H14.5', p.guard, 0.8) : '') + dot(8, 2, 1.3, p.guard),
    'Bracers and gauntlets': p => metal(p, '2,3 7,3 6,13 3,13') + metal(p, '9,3 14,3 13,13 10,13') + rect(2, 5, 5, 1, p.accent) + rect(9, 5, 5, 1, p.accent)
        + rect(3, 11, 3, 1, STEEL_DARK) + rect(10, 11, 3, 1, STEEL_DARK),
    'Belts': p => (p.glow ? rect(0, 5.2, 16, 5.6, p.glow) : '') + rect(0, 6, 16, 4, p.grip) + rect(5, 4, 6, 8, p.guard) + rect(6.5, 5.5, 3, 5, p.grip) + rect(8, 7.5, 3, 1, p.guard),
    'Boots': p => (p.glow ? poly('4.2,0.2 10.8,0.2 10.8,8.4 15.8,10.4 15.8,14.8 4.2,14.8', p.glow) : '') + poly('5,1 10,1 10,9 15,11 15,14 5,14', p.grip)
        + rect(5, 14, 10, 1, INK) + rect(5, 2, 5, 1, p.accent),

    'Amulets': p => line('M3 1Q8 13 13 1', p.guard, 0.9) + (p.glow ? poly('8,6 12,10 8,16 4,10', p.glow) : '')
        + (p.variant ? poly('8,7 11,10 8,15 5,10', p.accent) : dot(8, 11, 3, p.accent)) + line('M8 8.5L6.8 10', WHITE, 0.6),
    'Rings': p => (p.glow ? `<circle cx="8" cy="10" r="4.2" fill="none" stroke="${p.glow}" stroke-width="3.2"/>` : '')
        + `<circle cx="8" cy="10" r="4.2" fill="none" stroke="${p.guard}" stroke-width="1.8"/>`
        + (p.variant ? poly('8,1 11,4 8,7 5,4', p.accent) : dot(8, 4.4, 2.4, p.accent)) + line('M7 3.4L8 2.4', WHITE, 0.6),

    'Potions': p => rect(7, 0, 2, 1.5, WOOD) + rect(6.5, 1.5, 3, 4, '#b9d9e8') + (p.variant
        ? poly('3,14 13,14 9.5,5 6.5,5', '#b9d9e8') + poly('3.6,13.4 12.4,13.4 10.6,9 5.4,9', p.accent)
        : dot(8, 10, 5, '#b9d9e8') + shape('M3.2 9H12.8A5 5 0 0 1 3.2 9Z', p.accent)) + dot(6.4, 10.6, 0.8, WHITE),
    'Scrolls': p => rect(3, 3, 10, 10, PARCHMENT) + rect(2, 2, 12, 2, p.wood) + rect(2, 12, 12, 2, p.wood) + line('M5 6H11M5 8H11M5 10H8', INK, 0.6) + dot(10.5, 10.2, 1.4, p.accent),
    'Wands': p => line('M2 14L11 5', p.wood, 1.6) + (p.glow ? dot(12, 4, 3.2, p.glow) : '') + dot(12, 4, 2.2, p.accent) + line('M12 0V1M15 1L14.3 1.7M16 4H15M9 1L9.7 1.7', p.accent, 0.7),
    'Food and drinks': p => dot(8, 9, 5.4, pick([RED, '#7fb23a', '#e2b93b', '#b5651d'], hash(p.grip + p.accent))) + line('M8 4Q8 2 10 1', LEATHER, 1) + poly('10,2 14,1 12,4', GREEN) + dot(6, 7, 1, WHITE),

    'Gems': p => (p.variant
        ? poly('4,2 12,2 15,6 8,15 1,6', p.accent) + poly('4,2 8,6 12,2', shade(p.accent, 0.4)) + line('M1 6H15M8 6V15', WHITE, 0.5)
        : poly('8,1 14,8 8,15 2,8', p.accent) + poly('8,1 11,8 8,15', shade(p.accent, 0.35)) + line('M2 8H14', WHITE, 0.5)),
    'Keys': p => `<circle cx="5" cy="5" r="3.2" fill="none" stroke="${p.guard}" stroke-width="1.8"/>` + line('M7.5 7.5L14 14M11 11L13 9M13 13L15 11', p.guard, 1.6),
    'Containers': p => poly('4,5 12,5 15,12 12,15 4,15 1,12', p.grip) + poly('5,2 11,2 10,5 6,5', p.wood) + line('M4 5H12', p.accent, 1),
    'Books': p => rect(3, 2, 11, 12, p.accent) + rect(3, 2, 2, 12, shade(p.accent, -0.35)) + rect(12, 7, 2, 2, p.guard) + line('M7 5H11M7 7H10', p.guard, 0.6) + rect(4, 13, 10, 1, PARCHMENT),
    'Familiars': p => dot(8, 11, 3.2, p.grip) + dot(3.5, 7.5, 1.6, p.grip) + dot(6.5, 4.5, 1.6, p.grip) + dot(9.5, 4.5, 1.6, p.grip) + dot(12.5, 7.5, 1.6, p.grip),
    'Miscellaneous': p => rect(2, 4, 12, 10, p.wood) + line('M2 7H14M2 11H14M6 4V14M10 4V14', shade(p.wood, -0.35), 0.7) + rect(2, 3, 12, 1.5, shade(p.wood, -0.35)) + rect(7, 6, 2, 2, p.accent),
}

/** Gold pips in the corner: one per point of enchantment. */
const enchantmentPips = count => Array.from({length: count}, (_, i) => dot(14.8 - i * 2, 14.9, 0.85, GOLD)).join('')

// --- Spells: a symbol for what the spell does, on a tablet in the colour of its school ---

const SCHOOL_COLOURS = {
    0: '#6f7680', 1: BLUE, 2: GREEN, 3: '#2f9c9c', 4: '#c44d8f', 5: PURPLE, 6: '#b8382b', 7: '#4a4f57', 8: '#c97a22', 9: '#6f7680',
}

// Effect opcodes behind each symbol. Damage is handled apart: its symbol is its element.
const MOTIFS = {
    skull: [13, 55, 209, 238, 134, 216, 211, 213],
    cross: [17, 11, 79, 75, 77, 81, 32, 43, 2, 46, 48, 4, 98, 18],
    paw: [67, 127, 151],
    blade: [111, 122],
    spiral: [5, 128, 175, 109, 185, 39, 217, 45, 210, 24, 74, 38, 40, 76, 80, 3, 60, 154, 157, 158],
    hidden: [20, 119, 159, 65, 69],
    eye: [115, 116, 117, 63],
    gate: [124],
    key: [125],
    dispel: [58, 172, 321, 230, 220, 221],
    shield: [0, 33, 34, 35, 36, 37, 166, 218, 314, 101, 102, 201, 200, 197, 83, 153, 155, 156, 27, 28, 29, 30, 31, 84, 85, 86, 87, 88, 89, 120, 204],
    rise: [16, 317, 44, 6, 10, 15, 19, 49, 54, 1, 22, 129, 130, 131, 132, 250, 233, 248, 59, 90, 91, 92, 275, 276, 277],
}
const MOTIF_OF_OPCODE = new Map(Object.entries(MOTIFS).flatMap(([motif, opcodes]) => opcodes.map(opcode => [opcode, motif])))
// Protections and bonuses come with all sorts of spells: they only decide the symbol when nothing else does.
const GENERIC_MOTIFS = new Set(['shield', 'rise'])
// What a spell of each school most likely does, for the ones whose effects say nothing we can draw.
const SCHOOL_MOTIFS = {1: 'shield', 2: 'paw', 3: 'eye', 4: 'spiral', 5: 'hidden', 6: 'magic', 7: 'skull', 8: 'rise'}

const GLYPHS = {
    fire: c => shape('M8 2.5Q12.5 6.5 11 10.5Q10 13.5 8 13.5Q6 13.5 5 10.5Q4.4 8.6 6 7Q6.2 9 7.4 9Q6.6 5.6 8 2.5Z', c) + dot(8, 11.2, 1.3, WHITE),
    cold: c => line('M8 3V13M3.7 5.5L12.3 10.5M12.3 5.5L3.7 10.5M8 3L6.8 4.2M8 3L9.2 4.2M8 13L6.8 11.8M8 13L9.2 11.8', c, 1.1),
    electricity: c => poly('9.5,2.5 4.5,9 7.5,9 6,13.5 11.5,6.5 8.5,6.5', c),
    acid: c => shape('M8 3Q12 8.5 11 11Q10 13.2 8 13.2Q6 13.2 5 11Q4 8.5 8 3Z', c) + dot(6.8, 10.4, 0.9, WHITE),
    poison: c => shape('M8 3Q12 8.5 11 11Q10 13.2 8 13.2Q6 13.2 5 11Q4 8.5 8 3Z', c) + line('M6.6 9.4L9.4 12.2M9.4 9.4L6.6 12.2', INK, 0.8),
    magic: c => poly('8,2.5 9.5,6.5 13.5,8 9.5,9.5 8,13.5 6.5,9.5 2.5,8 6.5,6.5', c),
    physical: c => poly('8,2.5 9.2,6.2 13,5 10.4,8 13,11 9.2,9.8 8,13.5 6.8,9.8 3,11 5.6,8 3,5 6.8,6.2', c),
    skull: c => shape('M4 8Q4 3 8 3Q12 3 12 8V10H10.5V12.5H5.5V10H4Z', c) + dot(6.4, 7.6, 1.2, INK) + dot(9.6, 7.6, 1.2, INK) + line('M7 11V12.5M9 11V12.5', INK, 0.6),
    cross: c => rect(6.5, 3, 3, 10, c) + rect(3, 6.5, 10, 3, c),
    paw: c => dot(8, 10.6, 2.6, c) + dot(4.4, 7.6, 1.3, c) + dot(6.6, 5, 1.3, c) + dot(9.4, 5, 1.3, c) + dot(11.6, 7.6, 1.3, c),
    blade: c => poly('11,2.5 13.5,2.5 13.5,5 7,11.5 4.5,9', c) + poly('3.5,9 4.5,8 8,11.5 7,12.5', c) + poly('3.4,11.4 4.6,12.6 3.4,13.8 2.2,12.6', c),
    spiral: c => line('M8 8Q9.6 8 9.6 6.6Q9.6 5 8 5Q5.4 5 5.4 8Q5.4 11.2 8.4 11.2Q12.4 11.2 12.4 7.6Q12.4 3.4 8 3.4', c, 1.2),
    hidden: c => `<circle cx="8" cy="8" r="4.4" fill="none" stroke="${c}" stroke-width="1.2" stroke-dasharray="1.6 1.4"/>` + dot(8, 8, 1.3, c),
    shield: c => poly('4,3.5 12,3.5 12,8 8,13 4,8', c) + poly('6,5.5 8,5.5 8,10.6 6,8', INK),
    rise: c => poly('8,2.5 12.5,7.5 9.6,7.5 9.6,13.5 6.4,13.5 6.4,7.5 3.5,7.5', c),
    eye: c => shape('M2.5 8Q8 2.5 13.5 8Q8 13.5 2.5 8Z', c) + dot(8, 8, 2.1, INK) + dot(8, 8, 0.8, c),
    gate: c => `<circle cx="8" cy="8" r="4.2" fill="none" stroke="${c}" stroke-width="1.4"/>` + dot(8, 8, 1.6, c),
    key: c => `<circle cx="5.6" cy="5.6" r="2.4" fill="none" stroke="${c}" stroke-width="1.4"/>` + line('M7.4 7.4L12.6 12.6M10.4 10.4L12 8.8M12 12L13.4 10.6', c, 1.3),
    dispel: c => line('M4 4L12 12M12 4L4 12', c, 1.6) + `<circle cx="8" cy="8" r="5" fill="none" stroke="${c}" stroke-width="0.8"/>`,
    star: c => poly('8,3 9.4,6.4 13,6.6 10.2,9 11.2,12.6 8,10.6 4.8,12.6 5.8,9 3,6.6 6.6,6.4', c),
}

/**
 * Which symbol stands for a spell, and in which colour. The effects are read in order, as the first ones
 * are what the spell is about: damage shows its element, otherwise the first effect with a symbol of its own
 * wins, then a protection or a bonus, and failing all that the school decides.
 */
function motifOf(effects = [], school = 0) {
    let generic = null
    for (const [opcode, , modifier = 0] of effects) {
        if (opcode === 12) {
            const element = DAMAGE_ELEMENTS[modifier >>> 16] ?? 'physical'
            return [element, ELEMENTS[element]]
        }
        if (opcode === 25) {
            return ['poison', ELEMENTS.poison]
        }
        const motif = MOTIF_OF_OPCODE.get(opcode)
        if (motif && !GENERIC_MOTIFS.has(motif)) {
            return [motif, WHITE]
        }
        generic ??= motif
    }
    const motif = generic ?? SCHOOL_MOTIFS[school] ?? 'star'
    return [motif, motif === 'magic' ? ELEMENTS.magic : WHITE]
}

// Small marks in the corners of the tablet: they tell apart spells that share a symbol.
const CORNER_MARKS = [
    '',
    'M2.6 2.6H4M2.6 2.6V4',
    'M13.4 2.6H12M13.4 2.6V4',
    'M2.6 2.6H4M2.6 2.6V4M13.4 13.4H12M13.4 13.4V12',
    'M2.6 13.4H4M2.6 13.4V12M13.4 2.6H12M13.4 2.6V4',
    'M2.6 2.6H4M13.4 2.6H12',
    'M2.6 2.6V4M2.6 13.4V12',
    'M13.4 2.6V4M13.4 13.4V12',
]

// --- Public ---

const svg = (drawing, size, label) =>
    `<svg class="jsee-icon" viewBox="0 0 16 16" width="${size}" height="${size}" role="img" aria-label="${String(label).replace(/[&<>"]/g, '')}" shape-rendering="crispEdges">${drawing}</svg>`

/**
 * @param {string} resource Resource name of the item: fixes the variations, so an item always looks the same
 * @param {Array} [item] Entry of data/game/items.js; an unknown item gets the icon for miscellaneous things
 * @param {Object} [stats] Entry of data/game/itemStats.js: material, enchantment, effects
 * @returns {string} SVG markup
 */
export function itemIcon(resource, item, stats = {}, size = 32) {
    const category = item ? itemCategoryOf(item[1]) : 'Miscellaneous'
    const palette = paletteOf(resource, stats)
    return svg((ITEM_ICONS[category] ?? ITEM_ICONS.Miscellaneous)(palette, stats) + enchantmentPips(palette.enchantment), size, item?.[0] ?? category)
}

/** @returns {string} SVG markup of the plain icon of an item category, as used for category lists */
export function categoryIcon(category, size = 32) {
    return svg((ITEM_ICONS[category] ?? ITEM_ICONS.Miscellaneous)(paletteOf(category), {}), size, category)
}

/**
 * @param {string} resource Resource name of the spell
 * @param {Array} [spell] Entry of data/game/spells.js: [name, type, level, school]
 * @param {Object} [stats] Entry of data/game/spellStats.js
 * @returns {string} SVG markup
 */
export function spellIcon(resource, spell, stats = {}, size = 32) {
    const seed = hash(resource)
    const [name = 'Spell', , level = 0, school = 0] = spell ?? []
    const colour = SCHOOL_COLOURS[school] ?? SCHOOL_COLOURS[0]
    const [motif, glyphColour] = motifOf(stats.effects, school)
    const pips = Array.from({length: Math.min(9, Math.max(0, level))}, (_, i) => rect(3.5 + i, 13.6, 0.7, 0.9, WHITE)).join('')
    const drawing = `<rect x="1" y="1" width="14" height="14" rx="2" fill="${colour}"/>`
        + `<rect x="2.2" y="2.2" width="11.6" height="11.6" rx="1.4" fill="${shade(colour, seed % 3 === 0 ? -0.45 : -0.3)}"/>`
        + line(pick(CORNER_MARKS, seed >>> 4), shade(colour, 0.55), 0.7)
        + GLYPHS[motif](glyphColour) + pips
    return svg(drawing, size, name)
}

export const itemIconNames = Object.keys(ITEM_ICONS)
