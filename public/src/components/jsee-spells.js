import {loadItemsAndSpells, pickerLabel, resourceOfPick} from '../lib/gameData.js'

// How the save numbers spell types, and which spell file types (SPL) belong to each.
const TYPES = [
    {id: 1, label: 'Wizard', splTypes: [1]},
    {id: 0, label: 'Priest', splTypes: [2]},
    {id: 2, label: 'Innate', splTypes: [0, 3, 4, 5]},
]

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)
const datalistId = type => `jsee-spell-list-${type}`

/**
 * <jsee-spells> edits the spell book of a character: `element.source = {editor, character}`.
 * It shows one spell type at a time: the spells the character knows, how many copies of each are
 * memorized, and how many spells fit per level. Fires bubbling "fieldchange" after every change.
 */
export class JseeSpells extends HTMLElement {
    #editor = null
    #character = 0
    #type = 1
    #spells = {}
    #message = ''
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.addEventListener('change', event => this.#onChange(event))
        this.addEventListener('click', event => this.#onClick(event))
        this.addEventListener('keydown', event => {
            if (event.key === 'Enter' && event.target.dataset.role === 'pick') {
                this.#add()
            }
        })
        loadItemsAndSpells().then(({spells}) => {
            this.#spells = spells
            ensureDatalists(spells)
            this.refresh()
        })
    }

    /** @param {{editor: Object, character: number}} source */
    set source({editor, character}) {
        this.#editor = editor
        this.#character = character
        this.#message = ''
        this.refresh()
    }

    refresh() {
        if (!this.#editor) {
            this.replaceChildren()
            return
        }
        const editor = this.#editor
        const character = this.#character
        const type = this.#type
        const scrollTop = this.querySelector('.records-panel')?.scrollTop ?? 0

        const memorized = editor.readRecords('memorizedSpells', character)
        const infos = editor.readRecords('memorization', character)
            .map((info, index) => ({...info, index}))
            .filter(info => info.type === type)
            .sort((a, b) => a.level - b.level)
        // Copies memorized of each spell, per level.
        const copies = new Map()
        for (const info of infos) {
            for (const {resource} of memorized.slice(info.first, info.first + info.count)) {
                const key = `${info.level}:${resource.toUpperCase()}`
                copies.set(key, (copies.get(key) ?? 0) + 1)
            }
        }

        const known = editor.readRecords('knownSpells', character)
            .map((spell, index) => ({...spell, index, name: this.#spells[spell.resource.toUpperCase()]?.[0] ?? ''}))
            .filter(spell => spell.type === type)
            .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
        const rows = known.map(spell => `
            <tr data-index="${spell.index}" data-level="${spell.level}" data-resource="${escapeHtml(spell.resource)}">
                <td class="record-number">${spell.level + 1}</td>
                <td class="record-description">${escapeHtml(spell.resource)}</td>
                <td class="record-description">${escapeHtml(spell.name)}</td>
                <td class="record-stepper">
                    <button data-role="forget" aria-label="Memorize one less" title="Memorize one less">&minus;</button>
                    <span>${copies.get(`${spell.level}:${spell.resource.toUpperCase()}`) ?? 0}</span>
                    <button data-role="memorize" aria-label="Memorize one more" title="Memorize one more">+</button>
                </td>
                <td><button class="record-remove" data-role="remove" aria-label="Remove spell" title="Remove spell">&times;</button></td>
            </tr>`)

        const slots = infos.map(info => `
            <label>${info.level + 1}<input data-info="${info.index}" class="shorter-input" type="text" inputmode="numeric" autocomplete="off"
                   title="Spells of level ${info.level + 1} that can be memorized (${info.count} memorized)" value="${info.slots}"></label>`)

        this.innerHTML = `
            <div class="records-toolbar">
                <select data-role="type" aria-label="Spell type">
                    ${TYPES.map(({id, label}) => `<option value="${id}"${id === type ? ' selected' : ''}>${label}</option>`).join('')}
                </select>
                <input data-role="pick" type="text" list="${datalistId(type)}" placeholder="Spell to add" aria-label="Spell to add"
                       spellcheck="false" autocomplete="off">
                <label>Level <input data-role="level" class="shorter-input" type="text" inputmode="numeric" autocomplete="off" value="1"></label>
                <button data-role="add">Add</button>
                <span class="records-count">${escapeHtml(this.#message || `${known.length} known`)}</span>
            </div>
            <div class="sunken-panel records-panel">
                <table>
                    <thead><tr><th>Level</th><th>Resource</th><th>Name</th><th>Memorized</th><th></th></tr></thead>
                    <tbody>${rows.join('')}</tbody>
                </table>
            </div>
            <div class="spell-slots">
                ${slots.length ? `<span>Slots per level:</span>${slots.join('')}` : '<span>This character has no memorization entries for this type.</span>'}
            </div>`
        this.querySelector('.records-panel').scrollTop = scrollTop
        this.#message = ''
    }

    #onChange(event) {
        const control = event.target
        if (control.dataset.role === 'type') {
            this.#type = Number(control.value)
            this.refresh()
        } else if (control.dataset.role === 'pick') {
            // Picking a known spell fills in its level.
            const spell = this.#spells[resourceOfPick(control.value)]
            if (spell) {
                this.querySelector('[data-role="level"]').value = Math.max(1, spell[2])
            }
        } else if (control.dataset.info) {
            const index = Number(control.dataset.info)
            this.#editor.writeRecord('memorization', index, {slots: control.value, slotsAfterEffects: control.value}, this.#character)
            control.value = this.#editor.readRecord('memorization', index, this.#character).slots
            this.#notify()
        }
    }

    #onClick(event) {
        const role = event.target.closest('[data-role]')?.dataset.role
        const row = event.target.closest('tr[data-index]')
        if (role === 'add') {
            this.#add()
        } else if (row && role === 'remove') {
            this.#editor.removeKnownSpell(this.#character, Number(row.dataset.index))
            this.#changed()
        } else if (row && (role === 'memorize' || role === 'forget')) {
            const level = Number(row.dataset.level)
            const done = role === 'memorize'
                ? this.#editor.memorizeSpell(this.#character, this.#type, level, row.dataset.resource)
                : this.#editor.forgetSpell(this.#character, this.#type, level, row.dataset.resource)
            if (done) {
                this.#changed()
                this.querySelector(`tr[data-index="${row.dataset.index}"] [data-role="${role}"]`)?.focus()
            } else if (role === 'memorize') {
                this.#message = `No memorization entry for level ${level + 1}`
                this.refresh()
            }
        }
    }

    #add() {
        const resource = resourceOfPick(this.querySelector('[data-role="pick"]').value)
        const level = Number(this.querySelector('[data-role="level"]').value)
        if (!resource || !Number.isInteger(level) || level < 1 || level > 9) {
            this.#message = 'Pick a spell and a level from 1 to 9'
            this.refresh()
            return
        }
        const known = this.#editor.readRecords('knownSpells', this.#character)
        if (known.some(spell => spell.type === this.#type && spell.resource.toUpperCase() === resource)) {
            this.#message = `${resource} is already known`
            this.refresh()
            return
        }
        const index = this.#editor.addRecord('knownSpells', {}, this.#character)
        if (!this.#editor.writeRecord('knownSpells', index, {resource, level: level - 1, type: this.#type}, this.#character)) {
            this.#editor.removeRecord('knownSpells', index, this.#character)
            this.#message = `${resource} is not a valid resource name`
            this.refresh()
            return
        }
        this.#changed()
        this.querySelector(`tr[data-index="${index}"]`)?.scrollIntoView({block: 'nearest'})
    }

    #changed() {
        this.refresh()
        this.#notify()
    }

    #notify() {
        this.dispatchEvent(new CustomEvent('fieldchange', {bubbles: true, detail: {field: 'spells', character: this.#character}}))
    }
}

/** One list of suggestions per spell type, shared by the page. */
function ensureDatalists(spells) {
    for (const {id, splTypes} of TYPES) {
        if (document.getElementById(datalistId(id))) {
            continue
        }
        const list = document.createElement('datalist')
        list.id = datalistId(id)
        list.innerHTML = Object.entries(spells)
            .filter(([, [, splType]]) => splTypes.includes(splType))
            .sort(([, [a]], [, [b]]) => a.localeCompare(b))
            .map(([resource, [name]]) => `<option value="${escapeHtml(pickerLabel(resource, name))}"></option>`)
            .join('')
        document.body.append(list)
    }
}

customElements.define('jsee-spells', JseeSpells)
