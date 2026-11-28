import './jsee-character.js'
import './jsee-records.js'
import './jsee-tabs.js'
import {GamV20Editor} from '../lib/GamV20Editor.js'
import {clearSave, loadSave, prefs, storeSave} from '../lib/storage.js'

const PERSIST_DELAY_MS = 400

const VARIABLES_TABLE = {
    kind: 'variables',
    columns: [
        {field: 'name', label: 'Name', type: 'text', maxlength: 32, cssClass: 'variable-name', transform: name => name.trim().toUpperCase()},
        {field: 'value', label: 'Value', type: 'number', cssClass: 'long-input'},
    ],
    defaults: () => ({name: 'NEW_VARIABLE', value: 0}),
    filter: 'name',
}

const JOURNAL_SECTIONS = {0: 'User note', 1: 'Quest', 2: 'Completed quest', 4: 'Information'}

const JOURNAL_TABLE = {
    kind: 'journal',
    columns: [
        {field: 'text', label: 'String Ref', type: 'number', cssClass: 'long-input'},
        {field: 'chapter', label: 'Chapter', type: 'number', cssClass: 'short-input'},
        {field: 'time', label: 'Game Time (s)', type: 'number', cssClass: 'long-input'},
        {field: 'section', label: 'Section', type: 'select', options: JOURNAL_SECTIONS},
    ],
    defaults: () => ({section: 4}),
    note: 'The text of an entry lives in the game\u2019s dialog.tlk; the save only keeps its reference number.',
}

// Decoration only: the windows cannot be minimized, maximized or closed.
const windowControls = `
    <div class="title-bar-controls" aria-hidden="true">
        <button aria-label="Minimize" tabindex="-1"></button>
        <button aria-label="Maximize" tabindex="-1"></button>
        <button aria-label="Close" tabindex="-1"></button>
    </div>`

/**
 * <jsee-app version="1.2.3"> is the application shell: window chrome, open/save toolbar and status bar.
 */
export class JseeApp extends HTMLElement {
    #editor = null
    #filename = ''
    #persistTimer = 0
    #refs = {}

    connectedCallback() {
        if (this.#refs.status) {
            return
        }
        this.innerHTML = `
            <div class="window outer-window">
                <div class="title-bar">
                    <div class="title-bar-text"><span class="logo"></span> JSEE Keeper - Version <span data-ref="version"></span></div>
                    ${windowControls}
                </div>
                <div class="toolbar">
                    <input data-ref="fileInput" type="file" accept=".gam" hidden>
                    <button data-ref="open" title="Open a BALDUR.gam file"><span class="toolbar-icon open-icon"></span>Open&hellip;</button>
                    <button data-ref="save" title="Download the edited file" disabled><span class="toolbar-icon save-icon"></span>Save</button>
                    <a class="toolbar-link" href="#about">Help</a>
                </div>
                <div class="window-body">
                    <div class="workspace sunken">
                        <div data-ref="welcome" class="window welcome-window">
                            <div class="title-bar">
                                <div class="title-bar-text"><span class="logo"></span> Welcome</div>
                                ${windowControls}
                            </div>
                            <div class="window-body">
                                <p><strong>Open a saved game to start.</strong></p>
                                <p>Pick the <code>BALDUR.gam</code> file inside the folder of the save you want to edit,
                                   or drop it anywhere on this window.</p>
                                <p>The file is read and edited in your browser and is never uploaded.
                                   <em>Save</em> downloads the edited copy: put it back in the save folder,
                                   and keep the original somewhere safe first.</p>
                                <p><button data-ref="welcomeOpen" class="default">Open saved game&hellip;</button></p>
                            </div>
                        </div>
                        <div data-ref="document" class="window inner-window" hidden>
                            <div class="title-bar">
                                <div class="title-bar-text"><span class="logo"></span> <span data-ref="filename"></span></div>
                                ${windowControls}
                            </div>
                            <div class="window-body">
                                <div class="document-body sunken"><jsee-character></jsee-character></div>
                            </div>
                        </div>
                        <div data-ref="game" class="window inner-window" hidden>
                            <div class="title-bar">
                                <div class="title-bar-text"><span class="logo"></span> Game</div>
                                ${windowControls}
                            </div>
                            <div class="window-body">
                                <div class="document-body game-body sunken">
                                    <jsee-tabs class="game-tabs">
                                        <section data-label="Global Variables"><jsee-records data-ref="variables"></jsee-records></section>
                                        <section data-label="Journal"><jsee-records data-ref="journal"></jsee-records></section>
                                    </jsee-tabs>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="status-bar">
                    <div data-ref="status" class="status" role="status"></div>
                </div>
            </div>`
        for (const element of this.querySelectorAll('[data-ref]')) {
            this.#refs[element.dataset.ref] = element
        }
        this.#refs.character = this.querySelector('jsee-character')
        this.#refs.version.textContent = this.getAttribute('version') ?? ''
        this.#refs.variables.config = VARIABLES_TABLE
        this.#refs.journal.config = JOURNAL_TABLE
        this.querySelector('.game-tabs').active = prefs.getInt('gameTab')

        this.#refs.open.addEventListener('click', () => this.#refs.fileInput.click())
        this.#refs.welcomeOpen.addEventListener('click', () => this.#refs.fileInput.click())
        this.addEventListener('dragover', event => {
            if (event.dataTransfer?.types.includes('Files')) {
                event.preventDefault()
            }
        })
        this.addEventListener('drop', event => {
            const [file] = event.dataTransfer?.files ?? []
            if (file) {
                event.preventDefault()
                this.loadFile(file)
            }
        })
        this.#refs.fileInput.addEventListener('change', event => {
            const [file] = event.target.files
            if (file) {
                this.loadFile(file)
            }
            event.target.value = '' // Allow re-opening the same file.
        })
        this.#refs.save.addEventListener('click', () => this.save())
        this.addEventListener('fieldchange', () => this.#persistSoon())
        this.addEventListener('tabchange', event => {
            prefs.set(event.target.closest('jsee-character') ? 'activeTab' : 'gameTab', event.detail.index)
        })
        this.addEventListener('characterchange', event => prefs.set('current_character', event.detail.index))

        this.#restore()
    }

    /**
     * Opens a saved game.
     * @param {File} file A BALDUR.gam file
     * @returns {Promise<boolean>} Whether the file could be opened
     */
    async loadFile(file) {
        this.#setStatus('Loading...')
        let bytes
        try {
            bytes = new Uint8Array(await file.arrayBuffer())
        } catch {
            this.#setStatus(`Could not read ${file.name}`)
            return false
        }
        if (!this.#show(bytes, file.name, {character: 0, tab: this.#refs.character.activeTab})) {
            this.#setStatus(`${file.name} is not a BG2 / Enhanced Edition saved game (BALDUR.gam, GAME V2.0)`)
            return false
        }
        prefs.set('current_character', 0)
        await storeSave(this.#filename, bytes)
        return true
    }

    /** Downloads the edited file. */
    save() {
        if (!this.#editor) {
            return
        }
        const url = URL.createObjectURL(new Blob([this.#editor.toUint8Array()], {type: 'application/octet-stream'}))
        const link = document.createElement('a')
        link.href = url
        link.download = this.#filename
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 0)
        this.#persistNow()
    }

    async #restore() {
        prefs.remove('file', 'filename') // Left behind by versions that kept the whole file in localStorage.
        this.#setStatus('Loading...')
        const saved = await loadSave()
        if (this.#editor) {
            return // A file was opened while we were waiting.
        }
        const restored = saved && this.#show(saved.bytes, saved.name, {
            character: prefs.getInt('current_character'),
            tab: prefs.getInt('activeTab'),
        })
        if (!restored) {
            this.#setStatus('')
            if (saved) {
                clearSave()
            }
        }
    }

    /** @returns {boolean} False when the bytes are not a valid saved game; what is on screen is then left alone. */
    #show(bytes, filename, {character, tab}) {
        const editor = new GamV20Editor(bytes)
        if (!editor.isValid) {
            return false
        }
        this.#editor = editor
        this.#filename = filename
        this.#refs.filename.textContent = filename
        this.#refs.character.editor = editor
        this.#refs.character.index = character
        this.#refs.character.activeTab = tab
        this.#refs.variables.source = {editor}
        this.#refs.journal.source = {editor}
        this.#refs.welcome.hidden = true
        this.#refs.document.hidden = false
        this.#refs.game.hidden = false
        this.#refs.save.disabled = false
        this.#setStatus('Ready')
        return true
    }

    #setStatus(text) {
        this.#refs.status.textContent = text || ' '
    }

    #persistSoon() {
        clearTimeout(this.#persistTimer)
        this.#persistTimer = setTimeout(() => this.#persistNow(), PERSIST_DELAY_MS)
    }

    #persistNow() {
        clearTimeout(this.#persistTimer)
        if (this.#editor) {
            storeSave(this.#filename, this.#editor.toUint8Array())
        }
    }
}

customElements.define('jsee-app', JseeApp)
