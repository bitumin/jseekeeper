import './jsee-character.js'
import './jsee-records.js'
import './jsee-tabs.js'
import './jsee-window.js'
import './jsee-menubar.js'
import {GamV20Editor} from '../lib/GamV20Editor.js'
import {clearSave, loadSave, prefs, storeSave} from '../lib/storage.js'
import {getGame, useGameFolder} from '../lib/gameFolder.js'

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

const SOURCE_URL = 'https://github.com/bitumin/jseekeeper-source'
const SMALL_SCREEN_WIDTH = 940 // Below this the character window does not fit, so it opens maximized.

/**
 * <jsee-app version="1.2.3"> is the application shell: a full-viewport frame with a menu bar, a toolbar,
 * a workspace where the windows live (character, game, welcome, about) and a status bar.
 * The About window adopts the static <article id="about"> of the page, when there is one.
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
                </div>
                <jsee-menubar data-ref="menubar"></jsee-menubar>
                <div class="toolbar-separator"></div>
                <div class="toolbar icons-toolbar">
                    <input data-ref="fileInput" type="file" accept=".gam" hidden>
                    <input data-ref="folderInput" type="file" webkitdirectory hidden>
                    <button data-ref="open" class="open-button" aria-label="Open saved game" title="Open a BALDUR.gam file"></button>
                    <button data-ref="save" class="save-button" aria-label="Save" title="Download the edited file" disabled></button>
                </div>
                <div class="window-body app-body">
                    <div data-ref="workspace" class="workspace sunken">
                        <jsee-window data-ref="welcome" class="welcome-window" window-title="Welcome" x="24" y="24" width="400" closable>
                            <div class="welcome">
                                <p><strong>Open a saved game to start.</strong></p>
                                <p>Pick the <code>BALDUR.gam</code> file inside the folder of the save you want to edit,
                                   or drop it anywhere on this window.</p>
                                <p>The file is read and edited in your browser and is never uploaded.
                                   <em>Save</em> downloads the edited copy: put it back in the save folder,
                                   and keep the original somewhere safe first.</p>
                                <p><button data-ref="welcomeOpen" class="default">Open saved game&hellip;</button></p>
                            </div>
                        </jsee-window>
                        <jsee-window data-ref="document" window-title="" x="8" y="8" width="900" height="444" hidden>
                            <div class="document-body sunken"><jsee-character></jsee-character></div>
                        </jsee-window>
                        <jsee-window data-ref="game" window-title="Game" x="8" y="460" width="900" height="320" hidden>
                            <div class="document-body game-body sunken">
                                <jsee-tabs class="game-tabs">
                                    <section data-label="Global Variables"><jsee-records data-ref="variables"></jsee-records></section>
                                    <section data-label="Journal"><jsee-records data-ref="journal"></jsee-records></section>
                                </jsee-tabs>
                            </div>
                        </jsee-window>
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
        this.#adoptAbout()
        this.#refs.welcome.activate()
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
        this.#refs.folderInput.addEventListener('change', event => this.#onGameFolder(event.target))
        document.addEventListener('choosegamefolder', () => this.#refs.folderInput.click())
        this.addEventListener('menuaction', event => this.#onMenuAction(event.detail.action))
        this.addEventListener('windowchange', () => this.#onWindowChange())
        this.#onWindowChange()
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

    /**
     * The page carries its "About" text as plain HTML, so it can be read without JavaScript and by search
     * engines. Here it becomes one more window of the workspace.
     */
    #adoptAbout() {
        const about = document.getElementById('about')
        if (!about) {
            return
        }
        about.querySelector(':scope > .title-bar')?.remove()
        about.classList.remove('window')
        const footer = document.querySelector('.site-footer')
        if (footer) {
            about.append(footer)
        }
        const {clientWidth, clientHeight} = this.#refs.workspace
        const width = Math.max(300, Math.min(560, clientWidth - 16))
        const x = clientWidth >= 1000 ? 448 : Math.max(8, clientWidth - width - 8)
        const y = clientWidth >= 1000 ? 24 : 250
        const frame = document.createElement('jsee-window')
        frame.setAttribute('window-title', 'About JSEE Keeper')
        frame.setAttribute('closable', '')
        frame.hidden = true // Opened from the Help menu.
        frame.dataset.ref = 'about'
        frame.append(about)
        this.#refs.workspace.append(frame)
        frame.place({x, y, width, height: Math.max(240, Math.min(520, clientHeight - y - 16))})
        this.#refs.about = frame
    }

    #windows() {
        return [...this.#refs.workspace.querySelectorAll(':scope > jsee-window:not([hidden])')]
    }

    /** Keeps the menus and the row of minimized windows in step with the windows. */
    #onWindowChange() {
        const windows = this.#windows()
        windows.filter(frame => frame.state === 'minimized')
            .forEach((frame, index) => frame.style.setProperty('--tray-index', String(index)))
        this.#refs.menubar.menus = [
            {
                label: 'File',
                items: [
                    {label: 'Open Saved Game\u2026', action: 'open'},
                    {label: 'Save', action: 'save', disabled: !this.#editor},
                ],
            },
            {label: 'Edit'},
            {label: 'View'},
            {label: 'Tools'},
            {
                label: 'Settings',
                items: [{label: 'Game Folder\u2026', action: 'gameFolder', checked: Boolean(getGame())}],
            },
            {
                label: 'Window',
                items: [
                    {label: 'Cascade', action: 'cascade'},
                    'separator',
                    ...windows.map((frame, index) => ({
                        label: `${index + 1} ${frame.windowTitle}`,
                        action: `window:${frame.dataset.ref}`,
                        checked: frame.hasAttribute('active'),
                    })),
                ],
            },
            {
                label: 'Help',
                items: [
                    {label: 'Welcome', action: 'welcome'},
                    {label: 'About JSEE Keeper', action: 'about', disabled: !this.#refs.about},
                    {label: 'Source Code', action: 'source'},
                ],
            },
        ]
    }

    #onMenuAction(action) {
        if (action === 'open') {
            this.#refs.fileInput.click()
        } else if (action === 'save') {
            this.save()
        } else if (action === 'about') {
            this.#refs.about?.show()
        } else if (action === 'welcome') {
            this.#refs.welcome.show()
        } else if (action === 'gameFolder') {
            this.#refs.folderInput.click()
        } else if (action === 'source') {
            window.open(SOURCE_URL, '_blank', 'noopener')
        } else if (action === 'cascade') {
            this.#windows().forEach((frame, index) => {
                if (frame.state !== 'normal') {
                    frame.restore()
                }
                frame.place({x: 8 + index * 26, y: 8 + index * 26})
                frame.activate()
            })
        } else if (action.startsWith('window:')) {
            this.#refs[action.slice('window:'.length)]?.show()
        }
    }

    /** Arranges the windows of a saved game the first time one is opened. */
    #showDocumentWindows() {
        const {welcome, document: character, game, workspace} = this.#refs
        if (!character.hidden) {
            return
        }
        welcome.close()
        const {clientWidth, clientHeight} = workspace
        character.hidden = false
        game.hidden = false
        if (clientHeight >= 700) {
            // Room for both: the game window takes what is left under the character.
            game.place({height: Math.min(360, clientHeight - 460 - 34)})
        } else {
            game.place({x: 34, y: 34, height: Math.max(240, Math.min(320, clientHeight - 80))})
        }
        if (clientWidth < SMALL_SCREEN_WIDTH) {
            character.maximize()
        }
        character.activate()
    }

    /** The game folder is where the pickers get icons and descriptions from. */
    async #onGameFolder(input) {
        const files = [...input.files]
        input.value = ''
        if (!files.length) {
            return
        }
        this.#setStatus('Reading the game folder...')
        const found = await useGameFolder(files)
        this.#setStatus(found
            ? 'Game folder connected: icons and descriptions come from your game'
            : 'That folder does not contain a game (no chitin.key found)')
        this.#onWindowChange()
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
        this.#refs.document.windowTitle = filename
        this.#refs.character.editor = editor
        this.#refs.character.index = character
        this.#refs.character.activeTab = tab
        this.#refs.variables.source = {editor}
        this.#refs.journal.source = {editor}
        this.#showDocumentWindows()
        this.#refs.save.disabled = false
        this.#onWindowChange()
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
