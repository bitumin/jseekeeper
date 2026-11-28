import './jsee-tabs.js'
import './jsee-records.js'
import './jsee-inventory.js'
import './jsee-spells.js'
import {loadCreatureNames} from '../lib/gameData.js'
import {fields} from '../data/fields.js'
import {portraits} from '../data/portraits.js'
import {genders} from '../data/genders.js'
import {races} from '../data/races.js'
import {alignments} from '../data/alignments.js'
import {classes} from '../data/classes.js'
import {kits} from '../data/kits.js'
import {eas} from '../data/eas.js'
import {proficiencies} from '../data/proficiencies.js'
import {animations} from '../data/animations.js'
import {states} from '../data/states.js'
import {creatureFlags, originalClasses} from '../data/creatureFlags.js'
import {opcodes} from '../data/opcodes.js'

const knownPortraits = new Set(portraits)
const UNKNOWN_PORTRAIT = 'UNKOWNM'

const LONG = {input: 'long-input'}
const WIDE = {label: 'long-label'}
const TEXT = {input: 'text-input'}

// Each row of the abilities grid has three cells: a field, the three class levels or nothing.
const LEVELS = Symbol('levels')
const ABILITIES = [
    [['strength', 'Strength'], ['constitution', 'Constitution'], ['charisma', 'Charisma']],
    [['strengthBonus', 'Strength +'], ['intelligence', 'Intelligence'], null],
    [['dexterity', 'Dexterity'], ['wisdom', 'Wisdom'], null],
    'separator',
    [['maxHitPoints', 'Base HP'], ['attacksPerRound', 'Attacks', LONG], ['fatigue', 'Fatigue', WIDE]],
    [['currentHitPoints', 'Current HP'], ['experiencePoints', 'Experience', LONG], ['intoxication', 'Intoxication', WIDE]],
    [['acNatural', 'Base AC'], ['experienceForKill', 'Exp for kill', LONG], ['morale', 'Morale', WIDE]],
    [['acEffective', 'Effective AC'], LEVELS, ['moraleBreak', 'Morale Break', WIDE]],
    [['thac0', 'THAC0'], ['partyGold', 'Gold', LONG], ['moraleRecoveryTime', 'Morale Recovery', WIDE]],
    [['partyReputation', 'Reputation'], null, null],
]

const THIEF_SKILLS = [
    ['moveSilently', 'Move Silently'],
    ['hideInShadows', 'Hide in Shadows'],
    ['lockpicking', 'Open Locks'],
    ['pickPockets', 'Pick Pockets'],
    ['findDisarmTraps', 'Find Traps'],
    ['setTraps', 'Set Traps'],
    ['detectIllusion', 'Detect Illusions'],
]

const CHARACTERISTICS = [
    ['gender', 'Gender', genders],
    ['race', 'Race', races],
    ['alignment', 'Alignment', alignments],
    ['class', 'Class', classes],
    ['kit', 'Kit', kits],
    ['racialEnemy', 'Racial Enemy', races],
    ['enemyAlly', 'Enemy/Ally', eas],
]

const KILL_STATS = [
    ['strongestKillXP', 'Strongest Kill XP', LONG],
    ['chapterKillsCount', 'Chapter Kills', LONG],
    ['chapterKillsXP', 'Chapter Kills XP', LONG],
    ['gameKillsCount', 'Game Kills', LONG],
    ['gameKillsXP', 'Game Kills XP', LONG],
]

const RESISTANCES = [
    ['resistAcid', 'Acid'], ['resistSlashing', 'Slashing'],
    ['resistCold', 'Cold'], ['resistMissile', 'Missile'],
    ['resistElectricity', 'Electricity'], ['resistMagic', 'Magic'],
    ['resistFire', 'Fire'], ['resistMagicFire', 'Magic Fire'],
    ['resistCrushing', 'Crushing'], ['resistMagicCold', 'Magic Cold'],
    ['resistPiercing', 'Piercing'],
]

const SAVING_THROWS = [
    ['saveVsDeath', 'Paralyzation, Poison, Death'],
    ['saveVsWands', 'Rod, Staff, Wand'],
    ['saveVsPolymorph', 'Petrification, Polymorph'],
    ['saveVsBreath', 'Breath Weapons'],
    ['saveVsSpells', 'Spells'],
]

const AC_MODIFIERS = [
    ['acSlashing', 'Slashing'],
    ['acMissile', 'Missile'],
    ['acCrushing', 'Crushing'],
    ['acPiercing', 'Piercing'],
]

const COLOURS = [
    ['hairColour', 'Hair'],
    ['skinColour', 'Skin'],
    ['majorColour', 'Clothing Major'],
    ['minorColour', 'Clothing Minor'],
    ['armorColour', 'Armor'],
    ['leatherColour', 'Leather'],
    ['metalColour', 'Metal'],
]

const SCRIPTS = [
    ['scriptOverride', 'Override', TEXT],
    ['scriptClass', 'Class', TEXT],
    ['scriptRace', 'Race', TEXT],
    ['scriptGeneral', 'General', TEXT],
    ['scriptDefault', 'Default', TEXT],
]

const NO_STRING = 0xffffffff

const MISC = [
    ['nonPcCharsName', 'Script Name', {input: 'wide-text-input', ...WIDE}],
    ['trackingTarget', 'Tracking Target', {input: 'wide-text-input', ...WIDE}],
    ['trackingSkill', 'Tracking Skill', WIDE],
    ['turnUndead', 'Turn Undead Level', WIDE],
    ['loreLevel', 'Lore', WIDE],
    ['luck', 'Luck', WIDE],
]

// STATE.IDS also names combinations of bits; only the single bits can be ticked.
const STATE_FLAGS = Object.entries(states)
    .map(([value, name]) => [Math.log2(Number(value)), name.replace(/^STATE_/, '')])
    .filter(([bit]) => Number.isInteger(bit))
    .map(([bit, name]) => [bit, name.charAt(0) + name.slice(1).toLowerCase().replaceAll('_', ' ')])

const TIMING_MODES = {
    0: 'Limited',
    1: 'Permanent',
    2: 'While equipped',
    3: 'Delayed, limited',
    4: 'Delayed, permanent',
    5: 'Delayed, while equipped',
    6: 'Limited, after duration',
    7: 'Permanent, after duration',
    8: 'Equipped, after duration',
    9: 'Permanent (survives death)',
    10: 'Limited (ticks)',
    4096: 'Absolute duration',
}

const EFFECTS_TABLE = {
    kind: 'effects',
    columns: [
        {field: 'opcode', label: 'Opcode', type: 'number', cssClass: 'short-input', describeLabel: 'Effect', describe: opcode => opcodes[opcode] ?? 'Unknown'},
        {field: 'param1', label: 'Value', type: 'number', cssClass: 'medium-input'},
        {field: 'param2', label: 'Modifier', type: 'number', cssClass: 'medium-input'},
        {field: 'timing', label: 'Timing', type: 'select', options: TIMING_MODES},
        {field: 'duration', label: 'Duration', type: 'number', cssClass: 'medium-input'},
        {field: 'probability1', label: 'Prob.', type: 'number', cssClass: 'shorter-input'},
        {field: 'resource', label: 'Resource', type: 'text', maxlength: 8, cssClass: 'text-input'},
    ],
    defaults: () => ({}),
}

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

const isBitSet = (flags, bit) => Math.floor(flags / 2 ** bit) % 2 === 1

const portraitUrl = name => `/portraits/${knownPortraits.has(name) ? name : UNKNOWN_PORTRAIT}.webp`

/**
 * <jsee-character> edits the characters of a save, in the party or not: `element.editor = new GamV20Editor(...)`.
 * Every change is written to the editor straight away.
 *
 * Events (bubbling): "fieldchange" {field, character}, "characterchange" {index}, "tabchange" {index}.
 */
export class JseeCharacter extends HTMLElement {
    #editor = null
    #index = 0
    #activeTab = 0
    #names = {} // String reference -> creature name, once loaded
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.addEventListener('change', event => this.#onChange(event))
        this.addEventListener('recordschange', event => {
            if (event.detail.kind === 'effects') {
                this.#renderPanel('proficiencies') // Proficiencies are effects.
            }
        })
        this.addEventListener('click', event => this.#onClick(event))
        this.addEventListener('tabchange', event => {
            this.#activeTab = event.detail.index
        })
    }

    get editor() {
        return this.#editor
    }

    set editor(editor) {
        this.#editor = editor
        this.#index = this.#clampIndex(this.#index)
        this.#build()
    }

    get index() {
        return this.#index
    }

    set index(index) {
        this.#index = this.#clampIndex(index)
        const selector = this.querySelector('.character-selector')
        if (selector) {
            selector.value = String(this.#index)
            this.#renderCharacter()
        }
    }

    get activeTab() {
        return this.#activeTab
    }

    set activeTab(index) {
        const tabs = this.querySelector('jsee-tabs')
        if (tabs) {
            tabs.active = index
        }
        this.#activeTab = tabs ? tabs.active : Math.max(0, Math.trunc(index) || 0)
    }

    #clampIndex(index) {
        const last = this.#editor ? this.#editor.characterCount - 1 : 0
        return Math.min(Math.max(0, Math.trunc(index) || 0), Math.max(0, last))
    }

    #build() {
        if (!this.#editor) {
            this.replaceChildren()
            return
        }
        const editor = this.#editor
        const option = index => `<option value="${index}">${escapeHtml(this.#displayName(index))}</option>`
        const indexes = Array.from({length: editor.characterCount}, (_, index) => index)
        const others = indexes.slice(editor.partyCount)
        this.innerHTML = `
            <div class="character-window">
                <div class="portrait-column">
                    <input class="character-name" type="text" aria-label="Name" maxlength="${fields.name.size - 1}" autocomplete="off">
                    <div class="portrait"></div>
                    <button class="change-portrait" data-action="change-portrait">Change Portrait</button>
                    <select class="character-selector" aria-label="Character" title="Character to edit">
                        <optgroup label="Party">${indexes.slice(0, editor.partyCount).map(option).join('')}</optgroup>
                        ${others.length ? `<optgroup label="Out of party">${others.map(option).join('')}</optgroup>` : ''}
                    </select>
                </div>
                <jsee-tabs class="tabs-column" active="${this.#activeTab}">
                    <section data-label="Abilities" data-panel="abilities"></section>
                    <section data-label="Characteristics" data-panel="characteristics"></section>
                    <section data-label="Resistances" data-panel="resistances"></section>
                    <section data-label="Proficiencies" data-panel="proficiencies"></section>
                    <section data-label="Effects"><jsee-records class="effects-table"></jsee-records></section>
                    <section data-label="Inventory"><jsee-inventory></jsee-inventory></section>
                    <section data-label="Spells"><jsee-spells></jsee-spells></section>
                    <section data-label="Appearance" data-panel="appearance"></section>
                    <section data-label="Flags" data-panel="flags"></section>
                    <section data-label="Misc" data-panel="misc"></section>
                </jsee-tabs>
            </div>
            <dialog class="window portrait-dialog" aria-label="Change Portrait">
                <div class="title-bar">
                    <div class="title-bar-text">Change Portrait</div>
                    <div class="title-bar-controls"><button aria-label="Close" data-action="close-dialog"></button></div>
                </div>
                <div class="window-body">
                    <div class="portrait-grid sunken">
                        ${portraits.filter(name => name !== UNKNOWN_PORTRAIT).map(name => `
                            <button class="portrait-option" data-portrait="${name}" title="${name}">
                                <img src="${portraitUrl(name)}" alt="${name}" loading="lazy" width="55" height="86">
                            </button>`).join('')}
                    </div>
                    <p class="dialog-note">Sets the small and the large portrait. Only portraits that ship with the game are listed.</p>
                </div>
            </dialog>`
        this.#activeTab = this.querySelector('jsee-tabs').active
        this.querySelector('.character-selector').value = String(this.#index)
        this.querySelector('.effects-table').config = EFFECTS_TABLE
        this.#renderCharacter()

        this.#names = {}
        loadCreatureNames(editor).then(names => {
            if (this.#editor === editor) {
                this.#names = names
                this.#renderNames()
            }
        })
    }

    /** Name of a string reference, when it is a creature name we know. */
    #nameOf(strref) {
        return strref === NO_STRING ? '' : this.#names[strref] ?? ''
    }

    #displayName(index) {
        const editor = this.#editor
        return editor.read('name', index) || this.#nameOf(editor.read('longName', index))
            || editor.characterName(index) || `Character ${index + 1}`
    }

    /** Fills in everything that shows the name behind a string reference. */
    #renderNames() {
        for (const option of this.querySelectorAll('.character-selector option')) {
            option.textContent = this.#displayName(Number(option.value))
        }
        for (const label of this.querySelectorAll('[data-name-of]')) {
            label.textContent = this.#nameOf(this.#editor.read(label.dataset.nameOf, this.#index))
        }
        const name = this.querySelector('.character-name')
        if (name.disabled) {
            name.value = this.#displayName(this.#index)
        }
    }

    #renderCharacter() {
        // Only player-made characters keep their name in the save; the others take it from the game's string table.
        const name = this.querySelector('.character-name')
        const ownName = this.#editor.read('name', this.#index)
        name.value = this.#displayName(this.#index)
        name.disabled = ownName === ''
        if (ownName === '') {
            delete name.dataset.field
        } else {
            name.dataset.field = 'name'
        }
        this.#renderPortrait()

        for (const panel of this.querySelectorAll('[data-panel]')) {
            this.#renderPanel(panel.dataset.panel)
        }
        const source = {editor: this.#editor, character: this.#index}
        this.querySelector('.effects-table').source = source
        this.querySelector('jsee-inventory').source = source
        this.querySelector('jsee-spells').source = source
    }

    #renderPanel(name) {
        const panels = {
            abilities: () => this.#abilitiesPanel(),
            characteristics: () => this.#characteristicsPanel(),
            resistances: () => this.#resistancesPanel(),
            proficiencies: () => this.#proficienciesPanel(),
            appearance: () => this.#appearancePanel(),
            flags: () => this.#flagsPanel(),
            misc: () => this.#miscPanel(),
        }
        this.querySelector(`[data-panel="${name}"]`).innerHTML = panels[name]()
    }

    #renderPortrait() {
        const portrait = this.#editor.read('mediumPortrait', this.#index).toUpperCase()
        this.querySelector('.portrait').style.backgroundImage = `url("${portraitUrl(portrait)}")`
        for (const option of this.querySelectorAll('.portrait-option')) {
            option.classList.toggle('active', option.dataset.portrait === portrait)
        }
    }

    #switchTo(index) {
        index = this.#clampIndex(index)
        if (index === this.#index) {
            return
        }
        this.#index = index
        this.#renderCharacter()
        this.dispatchEvent(new CustomEvent('characterchange', {bubbles: true, detail: {index}}))
    }

    #notify(field) {
        this.dispatchEvent(new CustomEvent('fieldchange', {bubbles: true, detail: {field, character: this.#index}}))
    }

    #onChange(event) {
        const control = event.target
        if (control.classList.contains('character-selector')) {
            this.#switchTo(Number(control.value))
            return
        }
        if (control.dataset.proficiency) {
            this.#onProficiencyChange(control)
            return
        }
        if (control.dataset.flags) {
            this.#editor.writeBit(control.dataset.flags, Number(control.dataset.bit), control.checked, this.#index)
            this.#notify(control.dataset.flags)
            return
        }
        if (control.dataset.action === 'original-class') {
            for (const bit of Object.keys(originalClasses)) {
                this.#editor.writeBit('creatureFlags', Number(bit), bit === control.value, this.#index)
            }
            this.#notify('creatureFlags')
            this.#renderPanel('proficiencies') // Dual-classed characters have stars per class.
            return
        }

        const fieldId = control.dataset.field
        if (!fieldId) {
            return
        }
        const written = this.#editor.write(fieldId, control.value, this.#index)
        // Show what is now stored: invalid input is reverted, out of range input is clamped.
        control.value = String(this.#editor.read(fieldId, this.#index))
        if (written) {
            this.#notify(fieldId)
            this.#renderNames()
        }
    }

    #onProficiencyChange(control) {
        const type = Number(control.dataset.proficiency)
        const row = control.closest('.field-row')
        const value = name => row.querySelector(`[data-stars="${name}"]`)?.value ?? 0
        const written = this.#editor.setProficiency(this.#index, type, value('active'), value('original'))
        const focused = control.dataset.stars
        this.#renderPanel('proficiencies')
        this.querySelector('.effects-table').refresh()
        this.querySelector(`[data-proficiency="${type}"][data-stars="${focused}"]`)?.focus()
        if (written) {
            this.#notify('proficiencies')
        }
    }

    #onClick(event) {
        const dialog = this.querySelector('.portrait-dialog')
        const action = event.target.closest('[data-action]')?.dataset.action
        if (action === 'change-portrait') {
            dialog.showModal()
            dialog.querySelector('.portrait-option.active')?.scrollIntoView({block: 'center'})
        } else if (action === 'close-dialog' || event.target === dialog) { // The dialog itself is its backdrop.
            dialog.close()
        }

        const option = event.target.closest('.portrait-option')
        if (option) {
            const small = option.dataset.portrait
            this.#editor.write('mediumPortrait', small, this.#index)
            this.#editor.write('largePortrait', small.replace(/M$/, 'L'), this.#index)
            this.#renderPortrait()
            this.#notify('mediumPortrait')
            dialog.close()
        }
    }

    // --- Rendering helpers ---

    #input(fieldId, cssClass = 'short-input') {
        const field = fields[fieldId]
        const isText = field.format === 'cstr' || field.format === 'resref'
        const limits = isText
            ? `maxlength="${field.format === 'resref' ? field.size : field.size - 1}" spellcheck="false"`
            : 'inputmode="numeric"'
        return `<input id="field-${fieldId}" data-field="${fieldId}" class="${cssClass}" type="text"
                       ${limits} autocomplete="off" title="${escapeHtml(field.help)}"
                       value="${escapeHtml(this.#editor.read(fieldId, this.#index))}">`
    }

    #field([fieldId, label, {input, label: labelClass = ''} = {}]) {
        return `<div class="field-row">
                    <label class="${labelClass}" for="field-${fieldId}">${label}</label>${this.#input(fieldId, input)}
                </div>`
    }

    #options(table, current) {
        const entries = Object.entries(table)
        if (!Object.hasOwn(table, current)) {
            entries.unshift([current, `Unknown (${current})`]) // Keep values we have no name for.
        }
        return entries.map(([value, name]) =>
            `<option value="${value}"${value === current ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')
    }

    #select([fieldId, label, table]) {
        const current = String(this.#editor.read(fieldId, this.#index))
        return `<div class="field-row">
                    <label for="field-${fieldId}">${label}</label>
                    <select id="field-${fieldId}" data-field="${fieldId}" title="${escapeHtml(fields[fieldId].help)}">${this.#options(table, current)}</select>
                </div>`
    }

    #fieldset(legend, cssClass, rows, columns = 1) {
        return `<fieldset class="${cssClass}">
                    <legend>${legend}</legend>
                    <div class="field-grid" style="--columns: ${columns}">${rows.map(row => this.#field(row)).join('')}</div>
                </fieldset>`
    }

    #checkboxes(legend, fieldId, flags, columns) {
        const value = this.#editor.read(fieldId, this.#index)
        const boxes = flags.map(([bit, label]) => `
            <div class="field-row">
                <input id="flag-${fieldId}-${bit}" type="checkbox" data-flags="${fieldId}" data-bit="${bit}"${isBitSet(value, bit) ? ' checked' : ''}>
                <label for="flag-${fieldId}-${bit}">${escapeHtml(label)}</label>
            </div>`)
        return `<fieldset>
                    <legend>${legend}</legend>
                    <div class="field-grid flag-grid" style="--columns: ${columns}">${boxes.join('')}</div>
                </fieldset>`
    }

    #abilitiesPanel() {
        const cell = spec => {
            if (spec === null) {
                return '<div></div>'
            }
            if (spec === LEVELS) {
                return `<div class="field-row levels">
                            <label for="field-level1">Levels</label>
                            ${['level1', 'level2', 'level3'].map(id => this.#input(id, 'shorter-input')).join('')}
                        </div>`
            }
            return this.#field(spec)
        }
        const rows = ABILITIES.map(row => row === 'separator' ? '<hr class="field-separator">' : row.map(cell).join(''))
        return `<div class="field-grid abilities-grid" style="--columns: 3">${rows.join('')}</div>
                ${this.#fieldset('Thief Skills', 'thief-skills', THIEF_SKILLS.map(([id, label]) => [id, label, WIDE]))}`
    }

    #characteristicsPanel() {
        const flags = this.#editor.read('creatureFlags', this.#index)
        const originalClass = Object.keys(originalClasses).find(bit => isBitSet(flags, Number(bit))) ?? ''
        return `<div class="field-grid characteristics-grid" style="--columns: 1">
                    ${CHARACTERISTICS.map(row => this.#select(row)).join('')}
                    <div class="field-row">
                        <label for="original-class">Original Class</label>
                        <select id="original-class" data-action="original-class" title="Class a dual-classed character started with">
                            ${this.#options({'': 'NONE (not dual-classed)', ...originalClasses}, originalClass)}
                        </select>
                    </div>
                </div>
                <fieldset class="kill-stats">
                    <legend>Kill Stats</legend>
                    <div class="field-grid" style="--columns: 1">
                        ${this.#field(['strongestKillName', 'Strongest Kill', {...LONG, ...WIDE}])}
                        <div class="field-row name-of"><span data-name-of="strongestKillName">${escapeHtml(this.#nameOf(this.#editor.read('strongestKillName', this.#index)))}</span></div>
                        ${KILL_STATS.map(([id, label, options]) => this.#field([id, label, {...options, ...WIDE}])).join('')}
                    </div>
                </fieldset>`
    }

    #resistancesPanel() {
        return this.#fieldset('Resistances', 'resistances', RESISTANCES, 2)
            + this.#fieldset('Saving Throws', 'saving-throws', SAVING_THROWS)
            + this.#fieldset('Armour Class Modifiers', 'armour-class', AC_MODIFIERS)
    }

    #proficienciesPanel() {
        // Every proficiency is listed; the ones the character lacks have no stars.
        const isDual = this.#editor.isDualClassed(this.#index)
        const owned = new Map(this.#editor.proficiencies(this.#index).map(proficiency => [proficiency.type, proficiency]))
        const types = new Map(Object.entries(proficiencies).map(([type, name]) => [Number(type), name]))
        for (const type of owned.keys()) {
            if (!types.has(type)) {
                types.set(type, `Unknown (${type})`)
            }
        }
        const stars = (type, which, value, title) =>
            `<input id="proficiency-${type}-${which}" data-proficiency="${type}" data-stars="${which}" class="shorter-input"
                    type="text" inputmode="numeric" autocomplete="off" title="${title}" value="${value}">`
        const rows = [...types].map(([type, name]) => {
            const {stars: active = 0, originalStars = 0} = owned.get(type) ?? {}
            return `<div class="field-row${active || originalStars ? ' proficient' : ''}">
                        <label for="proficiency-${type}-${isDual ? 'original' : 'active'}">${escapeHtml(name)}</label>
                        ${isDual ? stars(type, 'original', originalStars, 'Stars of the original class') : ''}
                        ${stars(type, 'active', active, isDual ? 'Stars of the active class' : 'Stars')}
                    </div>`
        })
        return `<div class="proficiencies">
                    <div class="field-grid proficiencies-grid" style="--columns: 3">${rows.join('')}</div>
                    ${isDual ? '<p class="records-note">Dual-classed: the first box is the original class, the second the active one.</p>' : ''}
                </div>`
    }

    #appearancePanel() {
        return `<div class="field-grid appearance-grid" style="--columns: 1">
                    ${this.#select(['animation', 'Animation', animations])}
                </div>
                ${this.#fieldset('Colours', 'colours', COLOURS.map(([id, label]) => [id, label, WIDE]), 2)}`
    }

    #flagsPanel() {
        return this.#checkboxes('State', 'permanentStatusFlags', STATE_FLAGS, 2)
            + this.#checkboxes('Creature', 'creatureFlags', Object.entries(creatureFlags), 2)
    }

    #miscPanel() {
        return this.#fieldset('Scripts', 'scripts', SCRIPTS)
            + `<div class="field-grid misc-grid" style="--columns: 1">${MISC.map(row => this.#field(row)).join('')}</div>`
            + `<fieldset class="name-references">
                   <legend>Name (string references)</legend>
                   <div class="field-grid" style="--columns: 2">
                       ${this.#field(['longName', 'Name', LONG])}<span data-name-of="longName">${escapeHtml(this.#nameOf(this.#editor.read('longName', this.#index)))}</span>
                       ${this.#field(['shortName', 'Tooltip', LONG])}<span data-name-of="shortName">${escapeHtml(this.#nameOf(this.#editor.read('shortName', this.#index)))}</span>
                   </div>
               </fieldset>`
    }
}

customElements.define('jsee-character', JseeCharacter)
