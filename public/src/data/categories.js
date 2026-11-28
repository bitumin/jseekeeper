// How the pickers group items and spells.

// Item types of ITM files (IESDP), grouped the way a player thinks of them.
export const ITEM_CATEGORIES = [
    {group: 'Weapons', categories: [
        {label: 'Large swords', types: [0x14]},
        {label: 'Small swords', types: [0x13]},
        {label: 'Daggers', types: [0x10]},
        {label: 'Axes', types: [0x19]},
        {label: 'Hammers', types: [0x15]},
        {label: 'Maces and clubs', types: [0x11, 0x2c]},
        {label: 'Morning stars', types: [0x16]},
        {label: 'Flails', types: [0x17]},
        {label: 'Quarterstaves', types: [0x1a]},
        {label: 'Spears', types: [0x1d]},
        {label: 'Halberds', types: [0x1e]},
        {label: 'Bows', types: [0x0f]},
        {label: 'Crossbows', types: [0x1b]},
        {label: 'Slings', types: [0x12]},
        {label: 'Darts', types: [0x18]},
        {label: 'Hand-to-hand', types: [0x1c]},
    ]},
    {group: 'Ammunition', categories: [
        {label: 'Arrows', types: [0x05]},
        {label: 'Bolts', types: [0x1f]},
        {label: 'Bullets', types: [0x0e]},
    ]},
    {group: 'Armor and clothing', categories: [
        {label: 'Armor', types: [0x02]},
        {label: 'Shields', types: [0x0c, 0x29, 0x2f, 0x31, 0x35]},
        {label: 'Helmets', types: [0x07]},
        {label: 'Cloaks and robes', types: [0x20]},
        {label: 'Bracers and gauntlets', types: [0x06]},
        {label: 'Belts', types: [0x03]},
        {label: 'Boots', types: [0x04]},
    ]},
    {group: 'Jewelry', categories: [
        {label: 'Amulets', types: [0x01]},
        {label: 'Rings', types: [0x0a]},
    ]},
    {group: 'Consumables', categories: [
        {label: 'Potions', types: [0x09]},
        {label: 'Scrolls', types: [0x0b]},
        {label: 'Wands', types: [0x23]},
        {label: 'Food and drinks', types: [0x0d, 0x38]},
    ]},
    {group: 'Other', categories: [
        {label: 'Gems', types: [0x22]},
        {label: 'Keys', types: [0x08]},
        {label: 'Containers', types: [0x24, 0x3a]},
        {label: 'Books', types: [0x25]},
        {label: 'Familiars', types: [0x26]},
        {label: 'Miscellaneous', types: null}, // Everything that is not listed above
    ]},
]

/** @returns {string} Label of the category an item type belongs to */
export function itemCategoryOf(type) {
    for (const {categories} of ITEM_CATEGORIES) {
        const category = categories.find(candidate => candidate.types?.includes(type))
        if (category) {
            return category.label
        }
    }
    return 'Miscellaneous'
}

// Inventory slot -> category suggested when picking an item for it.
export const SLOT_CATEGORIES = {
    0: 'Helmets', 1: 'Armor', 2: 'Shields', 3: 'Bracers and gauntlets', 4: 'Rings', 5: 'Rings',
    6: 'Amulets', 7: 'Belts', 8: 'Boots', 13: 'Arrows', 14: 'Arrows', 15: 'Arrows', 16: 'Arrows',
    17: 'Cloaks and robes', 18: 'Potions', 19: 'Potions', 20: 'Potions',
}

// "Primary type" of SPL files.
export const SPELL_SCHOOLS = {
    0: 'None',
    1: 'Abjuration',
    2: 'Conjuration',
    3: 'Divination',
    4: 'Enchantment',
    5: 'Illusion',
    6: 'Evocation',
    7: 'Necromancy',
    8: 'Alteration',
    9: 'Generalist',
}
