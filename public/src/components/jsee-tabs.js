/**
 * <jsee-tabs active="0">
 *     <section data-label="First">...</section>
 *     <section data-label="Second">...</section>
 * </jsee-tabs>
 *
 * Turns its children into tab panels. Light DOM on purpose, so the page stylesheets (98.css) apply.
 * Fires a bubbling "tabchange" event ({detail: {index}}) when the user switches tab.
 */
export class JseeTabs extends HTMLElement {
    #tabs = []
    #panels = []
    #active = 0

    connectedCallback() {
        if (this.#tabs.length) {
            return
        }

        this.#panels = [...this.children]
        const bar = document.createElement('div')
        bar.className = 'tabs'
        bar.setAttribute('role', 'tablist')
        const contents = document.createElement('div')
        contents.className = 'tab-contents'

        this.#tabs = this.#panels.map((panel, index) => {
            const tab = document.createElement('div')
            tab.className = 'tab'
            tab.setAttribute('role', 'tab')
            tab.dataset.index = String(index)
            tab.textContent = panel.dataset.label
            panel.classList.add('tab-content')
            panel.setAttribute('role', 'tabpanel')
            return tab
        })
        bar.append(...this.#tabs)
        contents.append(...this.#panels)
        this.append(bar, contents)

        bar.addEventListener('click', event => {
            const tab = event.target.closest('.tab')
            if (tab) {
                this.#select(Number(tab.dataset.index))
            }
        })
        bar.addEventListener('keydown', event => {
            const step = {ArrowLeft: -1, ArrowRight: 1}[event.key]
            if (step) {
                event.preventDefault()
                this.#select((this.#active + step + this.#tabs.length) % this.#tabs.length)
                this.#tabs[this.#active].focus()
            }
        })

        this.active = Number(this.getAttribute('active')) || 0
    }

    get active() {
        return this.#active
    }

    set active(index) {
        index = Math.min(Math.max(0, Math.trunc(index) || 0), Math.max(0, this.#tabs.length - 1))
        this.#active = index
        this.#tabs.forEach((tab, i) => {
            tab.classList.toggle('active', i === index)
            tab.setAttribute('aria-selected', String(i === index))
            tab.tabIndex = i === index ? 0 : -1
        })
        this.#panels.forEach((panel, i) => panel.classList.toggle('active', i === index))
    }

    #select(index) {
        if (index === this.#active) {
            return
        }
        this.active = index
        this.dispatchEvent(new CustomEvent('tabchange', {bubbles: true, detail: {index: this.#active}}))
    }
}

customElements.define('jsee-tabs', JseeTabs)
