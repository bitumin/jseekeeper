import {loadItemsAndSpells, pickerLabel, resourceOfPick} from '../lib/gameData.js'

const SLOT_NAMES = [
    'Helmet', 'Armor', 'Shield', 'Gloves', 'Left Ring', 'Right Ring', 'Amulet', 'Belt', 'Boots',
    'Weapon 1', 'Weapon 2', 'Weapon 3', 'Weapon 4',
    'Quiver 1', 'Quiver 2', 'Quiver 3', 'Quiver 4',
    'Cloak',
    'Quick Item 1', 'Quick Item 2', 'Quick Item 3',
    ...Array.from({length: 16}, (_, i) => `Inventory ${i + 1}`),
    'Magic Weapon',
]
const FLAG_IDENTIFIED = 1
const DATALIST_ID = 'jsee-item-list'

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

/**
 * <jsee-inventory> edits the items a character wears and carries: `element.source = {editor, character}`.
 * Typing a resource name (or picking an item from the suggestions) in an empty slot adds the item;
 * emptying the box removes it. Fires bubbling "fieldchange" after every change.
 */
export class JseeInventory extends HTMLElement {
    #editor = null
    #character = 0
    #items = {}
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.addEventListener('change', event => this.#onChange(event))
        this.addEventListener('click', event => {
            const row = event.target.closest('[data-role="clear"]')?.closest('tr')
            if (row) {
                this.#editor.clearItem(this.#character, Number(row.dataset.slot))
                this.#changed(row.dataset.slot, 'resource')
            }
        })
        loadItemsAndSpells().then(({items}) => {
            this.#items = items
            ensureDatalist(items)
            this.refresh()
        })
    }

    /** @param {{editor: Object, character: number}} source */
    set source({editor, character}) {
        this.#editor = editor
        this.#character = character
        this.refresh()
    }

    refresh() {
        if (!this.#editor) {
            this.replaceChildren()
            return
        }
        const inventory = this.#editor.inventory(this.#character)
        if (!inventory.length) {
            this.innerHTML = '<p class="records-note">This character has no inventory slots in the save.</p>'
            return
        }
        const scrollTop = this.querySelector('.records-panel')?.scrollTop ?? 0
        const rows = inventory.map(({slot, item}) => {
            const resource = item?.resource ?? ''
            const name = item ? this.#items[resource.toUpperCase()]?.[0] ?? '' : ''
            const number = field => `<td><input data-column="${field}" type="text" inputmode="numeric" autocomplete="off"
                                                aria-label="${field} of ${SLOT_NAMES[slot]}" value="${item ? item[field] : ''}"${item ? '' : ' disabled'}></td>`
            return `<tr data-slot="${slot}"${item ? '' : ' class="empty-slot"'}>
                        <th scope="row">${SLOT_NAMES[slot]}</th>
                        <td><input data-column="resource" type="text" list="${DATALIST_ID}" spellcheck="false" autocomplete="off"
                                   aria-label="Item in ${SLOT_NAMES[slot]}" placeholder="empty" value="${escapeHtml(resource)}"></td>
                        <td class="record-description">${escapeHtml(name)}</td>
                        ${number('charges1')}${number('charges2')}${number('charges3')}
                        <td class="record-check"><input type="checkbox" id="identified-${slot}" data-column="identified"
                                   ${item && item.flags & FLAG_IDENTIFIED ? 'checked' : ''}${item ? '' : ' disabled'}><label for="identified-${slot}"><span class="visually-hidden">Identified</span></label></td>
                        <td>${item ? '<button class="record-remove" data-role="clear" aria-label="Remove item" title="Remove item">&times;</button>' : ''}</td>
                    </tr>`
        })
        this.innerHTML = `
            <div class="sunken-panel records-panel">
                <table>
                    <thead><tr>
                        <th>Slot</th><th>Item</th><th>Name</th>
                        <th title="Quantity for stackable items, charges of the first ability otherwise">Qty / Charges</th>
                        <th title="Charges of the second ability">Charges 2</th>
                        <th title="Charges of the third ability">Charges 3</th>
                        <th>Identified</th><th></th>
                    </tr></thead>
                    <tbody>${rows.join('')}</tbody>
                </table>
            </div>
            <p class="records-note">Type an item's name or resource (for instance SW1H01) in a slot to put it there.</p>`
        this.querySelector('.records-panel').scrollTop = scrollTop
    }

    #onChange(event) {
        const control = event.target
        const column = control.dataset.column
        const row = control.closest('tr[data-slot]')
        if (!column || !row) {
            return
        }
        const slot = Number(row.dataset.slot)
        const current = this.#editor.inventory(this.#character)[slot].item

        if (column === 'resource') {
            const resource = resourceOfPick(control.value)
            if (resource === '') {
                this.#editor.clearItem(this.#character, slot)
            } else if (!current || current.resource.toUpperCase() !== resource) {
                // A new item starts with the charges a fresh copy has; stackable items start as a single one.
                const [, , stack = 0, ...charges] = this.#items[resource] ?? []
                const [charges1 = 0, charges2 = 0, charges3 = 0] = stack > 1 ? [1] : charges
                this.#editor.setItem(this.#character, slot, {resource, charges1, charges2, charges3})
            }
        } else if (current && column === 'identified') {
            const flags = control.checked ? current.flags | FLAG_IDENTIFIED : current.flags & ~FLAG_IDENTIFIED
            this.#editor.setItem(this.#character, slot, {flags: flags >>> 0})
        } else if (current) {
            this.#editor.setItem(this.#character, slot, {[column]: control.value})
        }
        this.#changed(slot, column)
    }

    #changed(slot, column) {
        this.refresh()
        this.querySelector(`tr[data-slot="${slot}"] [data-column="${column}"]`)?.focus()
        this.dispatchEvent(new CustomEvent('fieldchange', {bubbles: true, detail: {field: 'items', character: this.#character}}))
    }
}

/** One list of suggestions shared by every item box of the page. */
function ensureDatalist(items) {
    if (document.getElementById(DATALIST_ID)) {
        return
    }
    const list = document.createElement('datalist')
    list.id = DATALIST_ID
    list.innerHTML = Object.entries(items)
        .sort(([, [a]], [, [b]]) => a.localeCompare(b))
        .map(([resource, [name]]) => `<option value="${escapeHtml(pickerLabel(resource, name))}"></option>`)
        .join('')
    document.body.append(list)
}

customElements.define('jsee-inventory', JseeInventory)
