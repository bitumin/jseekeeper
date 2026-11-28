const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

/**
 * <jsee-records> is an editable table over one of the editor's lists of records
 * ("effects" of a character, "variables", "journal"). Rows can be added and removed.
 *
 *     element.config = {
 *         kind: 'variables',
 *         columns: [{field, label, type: 'number' | 'text' | 'select', options, maxlength, cssClass, transform, describe}],
 *         defaults: () => ({...}),     // Values of a new record
 *         filter: 'name',              // Optional: field the search box looks into
 *         note: '...',                 // Optional: text shown under the table
 *     }
 *     element.source = {editor, character}
 *
 * A column with `describe` (value -> text) gets a read only cell next to it explaining the value.
 * Fires bubbling "recordschange" {kind} after every change, and "fieldchange" so the app saves.
 */
export class JseeRecords extends HTMLElement {
    #config = null
    #editor = null
    #character = undefined
    #filter = ''
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.addEventListener('change', event => this.#onChange(event))
        this.addEventListener('click', event => this.#onClick(event))
        this.addEventListener('input', event => {
            if (event.target.dataset.role === 'filter') {
                this.#filter = event.target.value.trim().toLowerCase()
                this.#renderRows()
            }
        })
    }

    set config(config) {
        this.#config = config
        this.refresh()
    }

    get config() {
        return this.#config
    }

    /** @param {{editor: Object, character?: number}} source */
    set source({editor, character}) {
        this.#editor = editor
        this.#character = character
        this.refresh()
    }

    /** Re-reads the list from the editor. */
    refresh() {
        if (!this.#config || !this.#editor) {
            this.replaceChildren()
            return
        }
        const {columns, filter, note} = this.#config
        const headers = columns.map(column =>
            `<th>${escapeHtml(column.label)}</th>${column.describe ? `<th>${escapeHtml(column.describeLabel ?? '')}</th>` : ''}`)
        this.innerHTML = `
            <div class="records-toolbar">
                ${filter ? '<input data-role="filter" type="search" placeholder="Filter" aria-label="Filter" autocomplete="off">' : ''}
                <span class="records-count" data-role="count"></span>
                <button data-role="add">Add</button>
            </div>
            <div class="sunken-panel records-panel">
                <table>
                    <thead><tr>${headers.join('')}<th></th></tr></thead>
                    <tbody></tbody>
                </table>
            </div>
            ${note ? `<p class="records-note">${escapeHtml(note)}</p>` : ''}`
        const filterInput = this.querySelector('[data-role="filter"]')
        if (filterInput) {
            filterInput.value = this.#filter
        }
        this.#renderRows()
    }

    #records() {
        return this.#editor.readRecords(this.#config.kind, this.#character)
    }

    #renderRows() {
        const {columns, filter} = this.#config
        const records = this.#records()
        const rows = []
        records.forEach((record, index) => {
            if (this.#filter && !String(record[filter]).toLowerCase().includes(this.#filter)) {
                return
            }
            const cells = columns.map(column => {
                const described = column.describe
                    ? `<td class="record-description" data-describes="${column.field}">${escapeHtml(column.describe(record[column.field]))}</td>`
                    : ''
                return `<td>${this.#control(column, record[column.field], index)}</td>${described}`
            })
            rows.push(`<tr data-index="${index}">${cells.join('')}
                           <td><button class="record-remove" data-role="remove" aria-label="Remove" title="Remove">&times;</button></td>
                       </tr>`)
        })
        this.querySelector('tbody').innerHTML = rows.join('')
        this.querySelector('[data-role="count"]').textContent =
            rows.length === records.length ? `${records.length} entries` : `${rows.length} of ${records.length} entries`
    }

    #control(column, value, index) {
        const common = `data-column="${column.field}" aria-label="${escapeHtml(column.label)} of entry ${index + 1}" class="${column.cssClass ?? ''}"`
        if (column.type === 'select') {
            const options = Object.entries(column.options)
            if (!Object.hasOwn(column.options, String(value))) {
                options.unshift([String(value), `Unknown (${value})`])
            }
            return `<select ${common}>${options.map(([key, label]) =>
                `<option value="${escapeHtml(key)}"${key === String(value) ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>`
        }
        const limits = column.type === 'text' ? `maxlength="${column.maxlength}" spellcheck="false"` : 'inputmode="numeric"'
        return `<input ${common} type="text" ${limits} autocomplete="off" value="${escapeHtml(value)}">`
    }

    #onChange(event) {
        const control = event.target
        const field = control.dataset.column
        const row = control.closest('tr[data-index]')
        if (!field || !row) {
            return
        }
        const {kind, columns} = this.#config
        const column = columns.find(candidate => candidate.field === field)
        const index = Number(row.dataset.index)
        const value = column.transform ? column.transform(control.value) : control.value
        const written = this.#editor.writeRecord(kind, index, {[field]: value}, this.#character)

        // Show what is now stored: invalid input is reverted, out of range input is clamped.
        const stored = this.#editor.readRecord(kind, index, this.#character)[field]
        if (column.type === 'select' && !Object.hasOwn(column.options, String(stored))) {
            this.#renderRows()
        } else {
            control.value = String(stored)
            const description = row.querySelector(`[data-describes="${field}"]`)
            if (description) {
                description.textContent = column.describe(stored)
            }
        }
        if (written) {
            this.#notify()
        }
    }

    #onClick(event) {
        const role = event.target.closest('[data-role]')?.dataset.role
        const {kind, defaults} = this.#config
        if (role === 'add') {
            this.#editor.addRecord(kind, defaults?.() ?? {}, this.#character)
            this.#filter = ''
            this.refresh()
            const lastRow = this.querySelector('tbody tr:last-child')
            lastRow?.scrollIntoView({block: 'nearest'})
            lastRow?.querySelector('input, select')?.select?.()
            this.#notify()
        } else if (role === 'remove') {
            this.#editor.removeRecord(kind, Number(event.target.closest('tr').dataset.index), this.#character)
            this.#renderRows()
            this.#notify()
        }
    }

    #notify() {
        const detail = {kind: this.#config.kind, field: this.#config.kind, character: this.#character}
        this.dispatchEvent(new CustomEvent('recordschange', {bubbles: true, detail}))
        this.dispatchEvent(new CustomEvent('fieldchange', {bubbles: true, detail}))
    }
}

customElements.define('jsee-records', JseeRecords)
