import './jsee-tabs.js'
import {fields} from '../data/fields.js'
import {portraits} from '../data/portraits.js'
import {genders} from '../data/genders.js'
import {races} from '../data/races.js'
import {alignments} from '../data/alignments.js'
import {classes} from '../data/classes.js'
import {kits} from '../data/kits.js'
import {eas} from '../data/eas.js'
import {proficiencies} from '../data/proficiencies.js'

const knownPortraits = new Set(portraits)

const LONG = {input: 'long-input'}
const WIDE = {label: 'long-label'}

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

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

/**
 * <jsee-character> edits the party members of a save: `element.editor = new GamV20Editor(...)`.
 * Every change is written to the editor straight away.
 *
 * Events (bubbling): "fieldchange" {field, character}, "characterchange" {index}, "tabchange" {index}.
 */
export class JseeCharacter extends HTMLElement {
    #editor = null
    #index = 0
    #activeTab = 0
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.addEventListener('change', event => this.#onChange(event))
        this.addEventListener('input', event => {
            if (event.target.classList.contains('character-selector')) {
                this.#switchTo(Number(event.target.value))
            }
        })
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
        const last = this.#editor ? this.#editor.partyCount - 1 : 0
        return Math.min(Math.max(0, Math.trunc(index) || 0), Math.max(0, last))
    }

    #build() {
        if (!this.#editor) {
            this.replaceChildren()
            return
        }
        const count = this.#editor.partyCount
        this.innerHTML = `
            <div class="character-window">
                <div class="portrait-column">
                    <input class="character-name" type="text" aria-label="Name" disabled>
                    <div class="portrait"></div>
                    <button class="change-portrait" disabled>Change Portrait</button>
                    <input class="character-selector has-box-indicator" type="range" aria-label="Party member"
                           min="0" step="1" max="${Math.max(1, count - 1)}" value="${this.#index}" ${count < 2 ? 'disabled' : ''}>
                </div>
                <jsee-tabs class="tabs-column" active="${this.#activeTab}">
                    <section data-label="Abilities" data-panel="abilities"></section>
                    <section data-label="Characteristics" data-panel="characteristics"></section>
                    <section data-label="Resistances" data-panel="resistances"></section>
                    <section data-label="Proficiencies" data-panel="proficiencies"></section>
                </jsee-tabs>
            </div>`
        this.#activeTab = this.querySelector('jsee-tabs').active
        this.#renderCharacter()
    }

    #renderCharacter() {
        this.querySelector('.character-name').value = this.#editor.characterName(this.#index)
        this.querySelector('.portrait').style.backgroundImage = `url("${this.#portraitUrl()}")`
        const panels = {
            abilities: this.#abilitiesPanel(),
            characteristics: this.#characteristicsPanel(),
            resistances: this.#resistancesPanel(),
            proficiencies: this.#proficienciesPanel(),
        }
        for (const [name, html] of Object.entries(panels)) {
            this.querySelector(`[data-panel="${name}"]`).innerHTML = html
        }
    }

    #portraitUrl() {
        const portrait = this.#editor.read('mediumPortrait', this.#index).toUpperCase()
        return `/portraits/${knownPortraits.has(portrait) ? portrait : 'UNKOWNM'}.png`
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

    #onChange(event) {
        const control = event.target
        const fieldId = control.dataset.field
        if (!fieldId) {
            return
        }
        const proficiencyIdx = control.dataset.proficiency === undefined ? undefined : Number(control.dataset.proficiency)
        const written = this.#editor.write(fieldId, control.value, this.#index, proficiencyIdx)
        // Show what is now stored: invalid input is reverted, out of range input is clamped.
        control.value = String(this.#editor.read(fieldId, this.#index, proficiencyIdx))
        if (written) {
            this.dispatchEvent(new CustomEvent('fieldchange', {
                bubbles: true,
                detail: {field: fieldId, character: this.#index},
            }))
        }
    }

    // --- Rendering helpers ---

    #input(fieldId, cssClass = 'short-input', proficiencyIdx) {
        const proficiency = proficiencyIdx === undefined ? '' : ` data-proficiency="${proficiencyIdx}"`
        const id = proficiencyIdx === undefined ? fieldId : `${fieldId}-${proficiencyIdx}`
        return `<input id="field-${id}" data-field="${fieldId}"${proficiency} class="${cssClass}" type="text"
                       inputmode="numeric" autocomplete="off" title="${escapeHtml(fields[fieldId].help)}"
                       value="${escapeHtml(this.#editor.read(fieldId, this.#index, proficiencyIdx))}">`
    }

    #field([fieldId, label, {input, label: labelClass = ''} = {}]) {
        return `<div class="field-row">
                    <label class="${labelClass}" for="field-${fieldId}">${label}</label>${this.#input(fieldId, input)}
                </div>`
    }

    #select([fieldId, label, table]) {
        const current = String(this.#editor.read(fieldId, this.#index))
        const entries = Object.entries(table)
        if (!Object.hasOwn(table, current)) {
            entries.unshift([current, `Unknown (${current})`]) // Keep values we have no name for.
        }
        const options = entries.map(([value, name]) =>
            `<option value="${value}"${value === current ? ' selected' : ''}>${escapeHtml(name)}</option>`)
        return `<div class="field-row">
                    <label for="field-${fieldId}">${label}</label>
                    <select id="field-${fieldId}" data-field="${fieldId}" title="${escapeHtml(fields[fieldId].help)}">${options.join('')}</select>
                </div>`
    }

    #fieldset(legend, cssClass, rows, columns = 1) {
        return `<fieldset class="${cssClass}">
                    <legend>${legend}</legend>
                    <div class="field-grid" style="--columns: ${columns}">${rows.map(row => this.#field(row)).join('')}</div>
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
        // TODO: movement speed, original class of dual-classed characters, name of the strongest kill (needs dialog.tlk).
        return `<div class="field-grid characteristics-grid" style="--columns: 1">
                    ${CHARACTERISTICS.map(row => this.#select(row)).join('')}
                    <div class="field-row">
                        <label for="movement-speed">Movement Speed</label>
                        <input id="movement-speed" class="short-input" type="text" disabled>
                    </div>
                </div>
                <fieldset class="kill-stats">
                    <legend>Kill Stats</legend>
                    <div class="field-grid" style="--columns: 1">
                        <div class="field-row">
                            <label class="long-label" for="strongest-kill">Strongest Kill</label>
                            <input id="strongest-kill" class="long-input" type="text" disabled>
                        </div>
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
        const rows = Array.from({length: this.#editor.proficiencyCount(this.#index)}, (_, proficiencyIdx) => {
            const type = this.#editor.read('proficiencyType', this.#index, proficiencyIdx)
            return `<div class="field-row">
                        <label for="field-weaponProficiency-${proficiencyIdx}">${escapeHtml(proficiencies[type] ?? `Unknown (${type})`)}</label>
                        ${this.#input('weaponProficiency', 'short-input', proficiencyIdx)}
                    </div>`
        })
        return `<div class="field-grid proficiencies-grid" style="--columns: 2">${rows.join('')}</div>`
    }
}

customElements.define('jsee-character', JseeCharacter)
