export const fields = {
    signature: {offset: 0x0000, size: 4, type: 'header', format: 'str', help: 'Signature'},
    version: {offset: 0x0004, size: 4, type: 'header', format: 'str', help: 'Version'},
    partyMembersStructOffset: {offset: 0x0020, size: 4, type: 'header', format: 'u32', help: 'Offset to NPC structs for party members'},
    partyMembersStructCount: {offset: 0x0024, size: 4, type: 'header', format: 'u32', help: 'Count of NPC structs for party members (including protagonist)'},
    partyInventoryOffset: {offset: 0x0028, size: 4, type: 'header', format: 'u32', help: 'Offset to party inventory'},
    partyInventoryCount: {offset: 0x002c, size: 4, type: 'header', format: 'u32', help: 'Count of party inventory'},
    nonPartyMembersStructOffset: {offset: 0x0030, size: 4, type: 'header', format: 'u32', help: 'Offset to NPC structs for non-party members'},
    nonPartyMembersStructCount: {offset: 0x0034, size: 4, type: 'header', format: 'u32', help: 'Count of NPC structs for non-party members'},
    globalNamespaceVariablesOffset: {offset: 0x0038, size: 4, type: 'header', format: 'u32', help: 'Offset to Global namespace variables'},
    globalNamespaceVariablesCount: {offset: 0x003c, size: 4, type: 'header', format: 'u32', help: 'Count of Global namespace variables'},
    gameTime: {offset: 0x0008, size: 4, type: 'header', format: 'gameTime', help: 'Game time'},
    partyGold: {offset: 0x0018, size: 4, type: 'header', format: 'u32', help: 'Party gold'},
    partyReputation: {offset: 0x0054, size: 4, type: 'header', format: 'x10', help: 'Party reputation'},
    characterName: {offset: 0x000c, size: 8, type: 'npc-struct', format: 'cstr', help: 'Character Name'},
    characterCurrentArea: {offset: 0x0018, size: 8, type: 'npc-struct', format: 'cstr', help: 'Character current area'},
    creOffset: {offset: 0x0004, size: 4, type: 'npc-struct', format: 'u32', help: 'Offset (from start of file) to CRE resource data for this character'},
    creSize: {offset: 0x0008, size: 4, type: 'npc-struct', format: 'u32', help: 'Size of CRE resource data for this character'},
    name: {offset: 0x00c0, size: 32, type: 'npc-struct', format: 'cstr', help: 'Name (player-made characters only)'},
    strongestKillName: {offset: 0x0000, size: 4, type: 'char-stats', format: 'u32', help: 'Most powerful vanquished - Name'},
    strongestKillXP: {offset: 0x0004, size: 4, type: 'char-stats', format: 'u32', help: 'Most powerful vanquished - XP Reward'},
    timeInParty: {offset: 0x0008, size: 4, type: 'char-stats', format: 'time15', help: 'Time in party (1/15 seconds)'},
    timeJoined: {offset: 0x000c, size: 4, type: 'char-stats', format: 'time15', help: 'Time Joined (1/15 seconds)'},
    isPartyMember: {offset: 0x0010, size: 1, type: 'char-stats', format: 'bool', help: 'Party member (0 = Not in party, 1 = In party)'},
    firstLetterOfCre: {offset: 0x0013, size: 1, type: 'char-stats', format: 'cstr', help: 'First letter of CRE resref (changed to *)'},
    chapterKillsXP: {offset: 0x0014, size: 4, type: 'char-stats', format: 'u32', help: 'Kills - XP Gained (chapter)'},
    chapterKillsCount: {offset: 0x0018, size: 4, type: 'char-stats', format: 'u32', help: 'Kills - Number (chapter)'},
    gameKillsXP: {offset: 0x001c, size: 4, type: 'char-stats', format: 'u32', help: 'Kills - XP (game)'},
    gameKillsCount: {offset: 0x0020, size: 4, type: 'char-stats', format: 'u32', help: 'Kills - number (game)'},
    favouriteSpells: {offset: 0x0024, size: 4 * 8, type: 'char-stats', help: 'Favourite spells'},
    favouriteSpellCount: {offset: 0x0044, size: 4 * 2, type: 'char-stats', help: 'Favourite spell count'},
    favouriteWeapons: {offset: 0x004c, size: 4 * 8, type: 'char-stats', help: 'Favourite weapons'},
    favouriteWeaponTime: {offset: 0x006c, size: 4 * 2, type: 'char-stats', help: 'Favourite weapon time (time equipped in combat - 1/15 seconds)'},
    creSignature: {offset: 0x0000, size: 4, type: 'cre', format: 'str', help: 'Signature'},
    creVersion: {offset: 0x0004, size: 4, type: 'cre', format: 'str', help: 'Version'},
    creatureFlags: {offset: 0x0010, size: 4, type: 'cre', format: 'u32', help: 'Creature flags'},
    experienceForKill: {offset: 0x0014, size: 4, type: 'cre', format: 'u32', help: 'XP (gained for killing this creature)'},
    experiencePoints: {offset: 0x0018, size: 4, type: 'cre', format: 'u32', help: 'Experience points'},
    goldCarried: {offset: 0x001c, size: 4, type: 'cre', format: 'u32', help: 'Gold carried'},
    permanentStatusFlags: {offset: 0x0020, size: 4, type: 'cre', format: 'u32', help: 'Permanent status flags (STATE.IDS)'},
    currentHitPoints: {offset: 0x0024, size: 2, type: 'cre', format: 'u16', help: 'Current hit points'},
    maxHitPoints: {offset: 0x0026, size: 2, type: 'cre', format: 'u16', help: 'Max hit points'},
    animation: {offset: 0x0028, size: 4, type: 'cre', format: 'u32', help: 'Animation ID'},
    metalColour: {offset: 0x002c, size: 1, type: 'cre', format: 'u8', help: 'Metal Colour Index'},
    minorColour: {offset: 0x002d, size: 1, type: 'cre', format: 'u8', help: 'Minor Colour Index'},
    majorColour: {offset: 0x002e, size: 1, type: 'cre', format: 'u8', help: 'Major Colour Index'},
    skinColour: {offset: 0x002f, size: 1, type: 'cre', format: 'u8', help: 'Skin Colour Index'},
    leatherColour: {offset: 0x0030, size: 1, type: 'cre', format: 'u8', help: 'Leather Colour Index'},
    armorColour: {offset: 0x0031, size: 1, type: 'cre', format: 'u8', help: 'Armor Colour Index'},
    hairColour: {offset: 0x0032, size: 1, type: 'cre', format: 'u8', help: 'Hair Colour Index'},
    mediumPortrait: {offset: 0x0034, size: 8, type: 'cre', format: 'resref', help: 'Small portrait (the one shown in the party bar)'},
    largePortrait: {offset: 0x003c, size: 8, type: 'cre', format: 'resref', help: 'Large portrait (the one shown in the record screen)'},
    reputation: {offset: 0x0044, size: 1, type: 'cre', format: 'x10', help: 'Reputation'},
    acNatural: {offset: 0x0046, size: 2, type: 'cre', format: 'i16', help: 'AC (Natural)'},
    acEffective: {offset: 0x0048, size: 2, type: 'cre', format: 'i16', help: 'AC (Effective)'},
    acCrushing: {offset: 0x004a, size: 2, type: 'cre', format: 'i16', help: 'AC (Crushing Attacks Modifier)'},
    acMissile: {offset: 0x004c, size: 2, type: 'cre', format: 'i16', help: 'AC (Missile Attacks Modifier)'},
    acPiercing: {offset: 0x004e, size: 2, type: 'cre', format: 'i16', help: 'AC (Piercing Attacks Modifier)'},
    acSlashing: {offset: 0x0050, size: 2, type: 'cre', format: 'i16', help: 'AC (Slashing Attacks Modifier)'},
    thac0: {offset: 0x0052, size: 1, type: 'cre', format: 'i8', help: 'THAC0 (1-25)'},
    attacksPerRound: {offset: 0x0053, size: 1, type: 'cre', format: 'i8', help: 'Number of attacks (1-5)'},
    saveVsDeath: {offset: 0x0054, size: 1, type: 'cre', format: 'i8', help: 'Save versus death (0-20)'},
    saveVsWands: {offset: 0x0055, size: 1, type: 'cre', format: 'i8', help: 'Save versus wands (0-20)'},
    saveVsPolymorph: {offset: 0x0056, size: 1, type: 'cre', format: 'i8', help: 'Save versus polymorph (0-20)'},
    saveVsBreath: {offset: 0x0057, size: 1, type: 'cre', format: 'i8', help: 'Save versus breath attacks (0-20)'},
    saveVsSpells: {offset: 0x0058, size: 1, type: 'cre', format: 'i8', help: 'Save versus spells (0-20)'},
    resistFire: {offset: 0x0059, size: 1, type: 'cre', format: 'i8', help: 'Resist Fire (-128 to 127, normally 0-100)'},
    resistCold: {offset: 0x005a, size: 1, type: 'cre', format: 'i8', help: 'Resist Cold (-128 to 127, normally 0-100)'},
    resistElectricity: {offset: 0x005b, size: 1, type: 'cre', format: 'i8', help: 'Resist Electricity (-128 to 127, normally 0-100)'},
    resistAcid: {offset: 0x005c, size: 1, type: 'cre', format: 'i8', help: 'Resist Acid (-128 to 127, normally 0-100)'},
    resistMagic: {offset: 0x005d, size: 1, type: 'cre', format: 'i8', help: 'Resist Magic (-128 to 127, normally 0-100)'},
    resistMagicFire: {offset: 0x005e, size: 1, type: 'cre', format: 'i8', help: 'Resist Magic Fire (-128 to 127, normally 0-100)'},
    resistMagicCold: {offset: 0x005f, size: 1, type: 'cre', format: 'i8', help: 'Resist Magic Cold (-128 to 127, normally 0-100)'},
    resistSlashing: {offset: 0x0060, size: 1, type: 'cre', format: 'i8', help: 'Resist Slashing (%) (-128 to 127, normally 0-100)'},
    resistCrushing: {offset: 0x0061, size: 1, type: 'cre', format: 'i8', help: 'Resist Crushing (%) (-128 to 127, normally 0-100)'},
    resistPiercing: {offset: 0x0062, size: 1, type: 'cre', format: 'i8', help: 'Resist Piercing (%) (-128 to 127, normally 0-100)'},
    resistMissile: {offset: 0x0063, size: 1, type: 'cre', format: 'i8', help: 'Resist Missile (%) (-128 to 127, normally 0-100)'},
    hideInShadows: {offset: 0x0045, size: 1, type: 'cre', format: 'u8', help: 'Hide in Shadows (base)'},
    detectIllusion: {offset: 0x0064, size: 1, type: 'cre', format: 'u8', help: 'Detect illusion (min 0)'},
    setTraps: {offset: 0x0065, size: 1, type: 'cre', format: 'u8', help: 'Set traps (min 0)'},
    lockpicking: {offset: 0x0067, size: 1, type: 'cre', format: 'u8', help: 'Lockpicking (min 0)'},
    moveSilently: {offset: 0x0068, size: 1, type: 'cre', format: 'u8', help: 'Move silently (min 0)'},
    findDisarmTraps: {offset: 0x0069, size: 1, type: 'cre', format: 'u8', help: 'Find/disarm traps (min 0)'},
    pickPockets: {offset: 0x006a, size: 1, type: 'cre', format: 'u8', help: 'Pick pockets (min 0)'},
    loreLevel: {offset: 0x0066, size: 1, type: 'cre', format: 'u8', help: 'Lore level (0-100)'},
    fatigue: {offset: 0x006b, size: 1, type: 'cre', format: 'u8', help: 'Fatigue (0-100)'},
    intoxication: {offset: 0x006c, size: 1, type: 'cre', format: 'u8', help: 'Intoxication (0-100)'},
    luck: {offset: 0x006d, size: 1, type: 'cre', format: 'u8', help: 'Luck'},
    turnUndead: {offset: 0x0082, size: 1, type: 'cre', format: 'u8', help: 'Turn undead level'},
    trackingSkill: {offset: 0x0083, size: 1, type: 'cre', format: 'u8', help: 'Tracking skill (0-100)'},
    level1: {offset: 0x0234, size: 1, type: 'cre', format: 'u8', help: 'Level first class (0-100)'},
    level2: {offset: 0x0235, size: 1, type: 'cre', format: 'u8', help: 'Level second class (0-100)'},
    level3: {offset: 0x0236, size: 1, type: 'cre', format: 'u8', help: 'Level third class (0-100)'},
    strength: {offset: 0x0238, size: 1, type: 'cre', format: 'u8', help: 'Strength (1-25)'},
    strengthBonus: {offset: 0x0239, size: 1, type: 'cre', format: 'u8', help: 'Strength % bonus (0-100)'},
    intelligence: {offset: 0x023a, size: 1, type: 'cre', format: 'u8', help: 'Intelligence (1-25)'},
    wisdom: {offset: 0x023b, size: 1, type: 'cre', format: 'u8', help: 'Wisdom (1-25)'},
    dexterity: {offset: 0x023c, size: 1, type: 'cre', format: 'u8', help: 'Dexterity (1-25)'},
    constitution: {offset: 0x023d, size: 1, type: 'cre', format: 'u8', help: 'Constitution (1-25)'},
    charisma: {offset: 0x023e, size: 1, type: 'cre', format: 'u8', help: 'Charisma (1-25)'},
    morale: {offset: 0x023f, size: 1, type: 'cre', format: 'u8', help: 'Morale (0-20)'},
    moraleBreak: {offset: 0x0240, size: 1, type: 'cre', format: 'u8', help: 'Morale break (0-20)'},
    moraleRecoveryTime: {offset: 0x0242, size: 2, type: 'cre', format: 'u16', help: 'Morale recovery time'},
    racialEnemy: {offset: 0x0241, size: 1, type: 'cre', format: 'u8', help: 'Racial enemy'},
    kit: {offset: 0x0244, size: 4, type: 'cre', format: 'u32', help: 'Kit'},
    enemyAlly: {offset: 0x0270, size: 1, type: 'cre', format: 'u8', help: 'Enemy-Ally'},
    general: {offset: 0x0271, size: 1, type: 'cre', format: 'u8', help: 'General'},
    race: {offset: 0x0272, size: 1, type: 'cre', format: 'u8', help: 'Race'},
    class: {offset: 0x0273, size: 1, type: 'cre', format: 'u8', help: 'Class'},
    gender: {offset: 0x0275, size: 1, type: 'cre', format: 'u8', help: 'Gender'},
    alignment: {offset: 0x027b, size: 1, type: 'cre', format: 'u8', help: 'Alignment'},
    scriptOverride: {offset: 0x0248, size: 8, type: 'cre', format: 'resref', help: 'Override script'},
    scriptClass: {offset: 0x0250, size: 8, type: 'cre', format: 'resref', help: 'Class script'},
    scriptRace: {offset: 0x0258, size: 8, type: 'cre', format: 'resref', help: 'Race script'},
    scriptGeneral: {offset: 0x0260, size: 8, type: 'cre', format: 'resref', help: 'General script'},
    scriptDefault: {offset: 0x0268, size: 8, type: 'cre', format: 'resref', help: 'Default script'},
    nonPcCharsName: {offset: 0x0280, size: 32, type: 'cre', format: 'cstr', help: 'Script name (death variable). Joinable NPCs are identified by it'},
    trackingTarget: {offset: 0x0084, size: 32, type: 'cre', format: 'cstr', help: 'Tracking target'},
    specific: {offset: 0x0274, size: 1, type: 'cre', format: 'u8', help: 'Specific'},
    effectsVersion: {offset: 0x0033, size: 1, type: 'cre', format: 'u8', help: 'Effect structure version (0 = EFF V1, 1 = EFF V2)'},
    effectsOffset: {offset: 0x02c4, size: 4, type: 'cre', format: 'u32', help: 'Offset (from start of CRE) to effects'},
    effectsCount: {offset: 0x02c8, size: 4, type: 'cre', format: 'u32', help: 'Count of effects'},
    // Proficiency offsets are relative to parameter 1 of the "proficiency" effect (opcode 233) they live in.
    weaponProficiency: {offset: 0x0000, size: 1, type: 'proficiencies', format: 'u8', help: 'Weapon proficiency level (effect parameter 1)'},
    proficiencyType: {offset: 0x0004, size: 1, type: 'proficiencies', format: 'u8', help: 'Weapon proficiency name (effect parameter 2)'},
}

/*
 * Lore is calculated as ((level * rate) + int_bonus + wis_bonus).
 * Intelligence and wisdom bonuses are from LOREBON.2DA and the rate is the lookup value in LORE.2DA, based on class.
 * For multiclass characters, (level * rate) is calculated for both classes separately and the higher of the
 * two values is used - they are not cumulative.
 *
 * Highest attained level in class (0-100).
 * For dual/multi class characters, the levels for each class are split between 0x0234, 0x0235 and 0x0236
 * according to the internal class name, i.e. for a FIGHTER_THIEF 0x0234 will hold the fighter level,
 * 0x0235 will hold the thief level and 0x0236 will be 0.
 *
 * Morale default value is 10 (capped 0 — 20)
 * It is unclear what increases/decreases Morale or by how much.
 * A party member dying, and taking damage while already low on health are the obvious ways to lose Morale.
 *
 * Morale break is the lower bound for avoiding a morale failure.
 * If Morale is lower than this value, morale failure occurs, if Morale is higher, any morale failure is removed.
 * A value of 0 is effectively immune to morale failure though.
 * No creature has a Morale break value higher than 10 as they would always be in morale failure.
 * Morale also fails if Morale break = current Morale value, so 20 Morale will fail if Morale break is also 20.
 * Except if Morale break is 0, which cannot fail.
 *
 * Morale recovery time is the period of time (should be seconds) it takes to recover some amount of Morale naturally
 * (towards a value of 10, from a higher or lower value).
 * It's unknown what's going on internally though, as it's not consistent, and even the details given by CTRL+M
 * don't update Morale in real-time.
 */
