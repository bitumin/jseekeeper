// The editor's own icons: small pixel-style drawings on a 16x16 grid, one per item category and spell school.
// They are original artwork for this project, not taken from the games.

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

const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`
const rect = (x, y, width, height, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`
const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`
const line = (path, stroke, width = 1) => `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`

// Parts shared by several weapons: they point from the grip at the bottom left to the tip at the top right.
const shaft = (colour = WOOD) => poly('1,14 2,15 14,3 13,2', colour)
const hilt = poly('2,9 3,8 8,13 7,14', GOLD) + poly('2,12 4,14 3,15 1,13', LEATHER)
const spikes = (x, y, reach) => line(`M${x - reach} ${y}H${x + reach}M${x} ${y - reach}V${y + reach}M${x - reach * 0.7} ${y - reach * 0.7}L${x + reach * 0.7} ${y + reach * 0.7}M${x - reach * 0.7} ${y + reach * 0.7}L${x + reach * 0.7} ${y - reach * 0.7}`, STEEL_DARK)

const ITEM_ICONS = {
    'Large swords': poly('12,1 15,1 15,4 7,12 4,9', STEEL) + line('M14 2L6 10', WHITE, 0.6) + hilt,
    'Small swords': poly('10,3 13,3 13,6 7,12 4,9', STEEL) + line('M12 4L6 10', WHITE, 0.6) + hilt,
    'Daggers': poly('9,5 11,5 11,7 7,11 5,9', STEEL) + poly('3,9 4,8 8,12 7,13', GOLD) + poly('3,12 4,13 3,14 2,13', LEATHER),
    'Axes': shaft() + poly('8,2 13,0 16,3 14,8 11,5', STEEL) + line('M13 1L15 3', WHITE, 0.6),
    'Hammers': shaft() + poly('8,3 11,0 16,5 13,8', STEEL_DARK) + line('M11 1L15 5', STEEL, 0.8),
    'Maces and clubs': shaft() + dot(12, 4, 3.4, STEEL_DARK) + dot(11, 3, 1.2, STEEL) + line('M12 0V1M16 4H15M9 1L10 2M15 7L14 6', STEEL_DARK),
    'Morning stars': shaft() + spikes(12, 4, 4) + dot(12, 4, 2.8, STEEL) + dot(11, 3, 0.9, WHITE),
    'Flails': poly('1,14 2,15 7,10 6,9', WOOD) + line('M7 9L9 8L9 6L11 5', STEEL_DARK) + spikes(12, 4, 3.4) + dot(12, 4, 2.3, STEEL),
    'Quarterstaves': poly('1,14 2,15 15,2 14,1', WOOD) + poly('3,12 4,13 5,12 4,11', GOLD) + poly('11,4 12,5 13,4 12,3', GOLD),
    'Spears': shaft() + poly('16,0 10,2 14,6', STEEL) + line('M15 1L12 4', WHITE, 0.6),
    'Halberds': shaft() + poly('16,0 12,1 15,4', STEEL) + poly('7,5 10,1 12,3 13,6 10,8', STEEL) + line('M10 2L12 4', WHITE, 0.6),
    'Bows': line('M5 1Q15 8 5 15', WOOD, 1.6) + line('M5 1V15', PARCHMENT, 0.6) + line('M5 8H13', STEEL_DARK, 0.6),
    'Crossbows': rect(7, 3, 2, 12, WOOD) + line('M2 7Q8 0 14 7', LEATHER, 1.5) + line('M2 7H14', PARCHMENT, 0.6) + rect(7.5, 1, 1, 6, STEEL),
    'Slings': line('M3 1Q5 13 8 13Q11 13 13 1', LEATHER, 1.2) + poly('5,11 11,11 10,14 6,14', WOOD) + dot(8, 11, 1.7, STEEL_DARK),
    'Darts': line('M3 13L11 5', WOOD, 1.2) + poly('15,1 9,4 12,7', STEEL) + poly('1,12 4,12 4,15 1,15', RED),
    'Hand-to-hand': rect(4, 3, 9, 6, STEEL) + line('M6.5 3V7M9 3V7M11 3V7', STEEL_DARK, 0.6) + rect(2, 6, 3, 4, STEEL) + rect(5, 9, 7, 5, STEEL_DARK) + rect(5, 13, 7, 1, GOLD),

    'Arrows': line('M2 14L13 3', WOOD, 1) + poly('16,0 10,2 14,6', STEEL) + poly('1,11 4,12 5,15 2,14', RED),
    'Bolts': line('M3 13L12 4', LEATHER, 1.8) + poly('15,1 10,3 13,6', STEEL) + poly('2,11 5,12 4,15 1,14', GREEN),
    'Bullets': dot(5, 10, 3, STEEL_DARK) + dot(11, 10, 3, STEEL_DARK) + dot(8, 5, 3, STEEL) + dot(7, 4, 1, WHITE),

    'Armor': poly('3,2 6,2 8,4 10,2 13,2 15,6 12,7 12,14 4,14 4,7 1,6', STEEL) + line('M8 4V14M4 10H12', STEEL_DARK, 0.7) + rect(4, 13, 8, 1, GOLD),
    'Shields': poly('2,2 14,2 14,8 8,15 2,8', STEEL) + poly('4,4 12,4 12,8 8,12 4,8', BLUE) + dot(8, 7, 1.6, GOLD),
    'Helmets': `<path d="M3 13V8Q3 2 8 2Q13 2 13 8V13H10V8H6V13Z" fill="${STEEL}"/>` + line('M8 2V8', STEEL_DARK, 0.8) + poly('7,0 9,0 8,3', RED),
    'Cloaks and robes': poly('5,1 11,1 15,14 1,14', RED) + line('M8 2V14', '#8f2b1f', 0.8) + dot(8, 2, 1.3, GOLD),
    'Bracers and gauntlets': poly('2,3 7,3 6,13 3,13', STEEL) + poly('9,3 14,3 13,13 10,13', STEEL) + rect(2, 5, 5, 1, GOLD) + rect(9, 5, 5, 1, GOLD) + rect(3, 11, 3, 1, STEEL_DARK) + rect(10, 11, 3, 1, STEEL_DARK),
    'Belts': rect(0, 6, 16, 4, LEATHER) + rect(5, 4, 6, 8, GOLD) + rect(6.5, 5.5, 3, 5, LEATHER) + rect(8, 7.5, 3, 1, GOLD),
    'Boots': poly('5,1 10,1 10,9 15,11 15,14 5,14', LEATHER) + rect(5, 14, 10, 1, INK) + rect(5, 2, 5, 1, GOLD),

    'Amulets': line('M3 1Q8 13 13 1', GOLD, 0.9) + poly('8,7 11,10 8,15 5,10', BLUE) + line('M8 8L6.5 10', WHITE, 0.6),
    'Rings': `<circle cx="8" cy="10" r="4.2" fill="none" stroke="${GOLD}" stroke-width="1.8"/>` + poly('8,1 11,4 8,7 5,4', RED) + line('M7 3L8 2', WHITE, 0.6),

    'Potions': rect(7, 0, 2, 1.5, WOOD) + rect(6.5, 1.5, 3, 4, '#b9d9e8') + dot(8, 10, 5, '#b9d9e8') + `<path d="M3.2 9H12.8A5 5 0 0 1 3.2 9Z" fill="${RED}"/>` + dot(6, 8, 0.9, WHITE),
    'Scrolls': rect(3, 3, 10, 10, PARCHMENT) + rect(2, 2, 12, 2, WOOD) + rect(2, 12, 12, 2, WOOD) + line('M5 6H11M5 8H11M5 10H9', INK, 0.6),
    'Wands': line('M2 14L11 5', WOOD, 1.6) + dot(12, 4, 2.2, GOLD) + line('M12 0V1M15 1L14.3 1.7M16 4H15M9 1L9.7 1.7', GOLD, 0.7),
    'Food and drinks': dot(8, 9, 5.4, RED) + line('M8 4Q8 2 10 1', LEATHER, 1) + poly('10,2 14,1 12,4', GREEN) + dot(6, 7, 1, WHITE),

    'Gems': poly('4,2 12,2 15,6 8,15 1,6', BLUE) + poly('4,2 8,6 12,2', '#7fb0e6') + line('M1 6H15M8 6V15', WHITE, 0.5),
    'Keys': `<circle cx="5" cy="5" r="3.2" fill="none" stroke="${GOLD}" stroke-width="1.8"/>` + line('M7.5 7.5L14 14M11 11L13 9M13 13L15 11', GOLD, 1.6),
    'Containers': poly('4,5 12,5 15,12 12,15 4,15 1,12', LEATHER) + poly('5,2 11,2 10,5 6,5', WOOD) + line('M4 5H12', GOLD, 1),
    'Books': rect(3, 2, 11, 12, PURPLE) + rect(3, 2, 2, 12, '#5d2f80') + rect(12, 7, 2, 2, GOLD) + line('M7 5H11M7 7H10', GOLD, 0.6) + rect(4, 13, 10, 1, PARCHMENT),
    'Familiars': dot(8, 11, 3.2, LEATHER) + dot(3.5, 7.5, 1.6, LEATHER) + dot(6.5, 4.5, 1.6, LEATHER) + dot(9.5, 4.5, 1.6, LEATHER) + dot(12.5, 7.5, 1.6, LEATHER),
    'Miscellaneous': rect(2, 4, 12, 10, WOOD) + line('M2 7H14M2 11H14M6 4V14M10 4V14', LEATHER, 0.7) + rect(2, 3, 12, 1.5, LEATHER) + rect(7, 6, 2, 2, GOLD),
}

// Spells: a symbol of the school on a tablet in the colour of that school.
const tablet = colour => `<rect x="1" y="1" width="14" height="14" rx="2" fill="${colour}"/><rect x="2" y="2" width="12" height="12" rx="1.5" fill="none" stroke="${WHITE}" stroke-opacity="0.35" stroke-width="0.6"/>`

const SPELL_ICONS = {
    0: tablet('#6f7680') + poly('8,3 9.4,6.4 13,6.6 10.2,9 11.2,12.6 8,10.6 4.8,12.6 5.8,9 3,6.6 6.6,6.4', WHITE), // No school
    1: tablet(BLUE) + poly('4,4 12,4 12,8 8,13 4,8', WHITE) + poly('6,6 10,6 10,8 8,10.5 6,8', BLUE), // Abjuration: a ward
    2: tablet(GREEN) + `<circle cx="8" cy="8" r="4.2" fill="none" stroke="${WHITE}" stroke-width="1.4"/>` + dot(8, 8, 1.6, WHITE), // Conjuration: a gate
    3: tablet('#3aa5a5') + `<path d="M2.5 8Q8 2.5 13.5 8Q8 13.5 2.5 8Z" fill="${WHITE}"/>` + dot(8, 8, 2, '#3aa5a5') + dot(8, 8, 0.8, INK), // Divination: an eye
    4: tablet('#d0589a') + `<path d="M8 12.5L3.6 8Q2.4 5 5 4.2Q7 3.8 8 6Q9 3.8 11 4.2Q13.6 5 12.4 8Z" fill="${WHITE}"/>`, // Enchantment: a heart
    5: tablet(PURPLE) + poly('5,3 9,8 5,13 1.5,8', WHITE) + `<polygon points="11,3 14.5,8 11,13 7,8" fill="${WHITE}" fill-opacity="0.45"/>`, // Illusion: a double image
    6: tablet(RED) + `<path d="M8 2.5Q12.5 6.5 11 10.5Q10 13.5 8 13.5Q6 13.5 5 10.5Q4.4 8.6 6 7Q6.2 9 7.4 9Q6.6 5.6 8 2.5Z" fill="${GOLD}"/>` + dot(8, 11, 1.4, WHITE), // Evocation: a flame
    7: tablet('#4a4f57') + `<path d="M4 8Q4 3 8 3Q12 3 12 8V10H10.5V12.5H5.5V10H4Z" fill="${WHITE}"/>` + dot(6.4, 7.6, 1.2, INK) + dot(9.6, 7.6, 1.2, INK) + line('M7 11V12.5M9 11V12.5', INK, 0.6), // Necromancy: a skull
    8: tablet('#d98a2b') + poly('4,3 12,3 8,8', WHITE) + poly('4,13 12,13 8,8', WHITE) + line('M4 3H12M4 13H12', WHITE, 1), // Alteration: an hourglass
    9: tablet('#6f7680') + poly('8,3 9.4,6.4 13,6.6 10.2,9 11.2,12.6 8,10.6 4.8,12.6 5.8,9 3,6.6 6.6,6.4', GOLD), // Generalist
}

const svg = (drawing, size, label) =>
    `<svg class="jsee-icon" viewBox="0 0 16 16" width="${size}" height="${size}" role="img" aria-label="${label}" shape-rendering="crispEdges">${drawing}</svg>`

/** @returns {string} SVG markup of the icon of an item category (see data/categories.js) */
export const itemIcon = (category, size = 32) => svg(ITEM_ICONS[category] ?? ITEM_ICONS.Miscellaneous, size, category)

/** @returns {string} SVG markup of the icon of a spell school */
export const spellIcon = (school, size = 32) => svg(SPELL_ICONS[school] ?? SPELL_ICONS[0], size, 'Spell')

export const itemIconNames = Object.keys(ITEM_ICONS)
export const spellIconSchools = Object.keys(SPELL_ICONS).map(Number)
