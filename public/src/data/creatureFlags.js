// Bits of the CRE "creature flags" field (0x0010). Bits 3 to 8 hold the original class of dual-classed characters.
export const creatureFlags = {
    0: "Show long name in tooltip",
    1: "No corpse",
    2: "Permanent corpse",
    9: "Fallen paladin",
    10: "Fallen ranger",
    11: "Exportable",
    12: "Hide status in tooltip",
    14: "Moving between areas",
    15: "Been in party",
    16: "Holding item",
    24: "Allegiance tracking",
    25: "General tracking",
    26: "Race tracking",
    27: "Class tracking",
    28: "Specific tracking",
    29: "Gender tracking",
    30: "Alignment tracking",
    31: "Uninterruptible",
}

// A character with none of these set is single or multi-classed.
export const originalClasses = {
    3: "FIGHTER",
    4: "MAGE",
    5: "CLERIC",
    6: "THIEF",
    7: "DRUID",
    8: "RANGER",
}
