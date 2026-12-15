class TabsExtensionParser {
    /** @param {boolean} enabled @returns {HTMLInputElement} */
    static #cloneCheckbox(enabled) {
        const label = document.getElementById("TABSEX_CHECKBOX").querySelector("label").cloneNode(true);
        label.style.margin = "1em 0em";

        label.checkbox = label.querySelector("input");
        label.checkbox.checked = enabled;

        return label;
    }

    /**
     * Remove version number from Extension Name (as it will keep updating...)
     * @param {string} name @returns {string}
     */
    static #sanitizeExtensionName(name) {
        if (name.trim().length == 0) return null;

        const version_pattern = /([Vv](?:er)?[\.\s]*\d)/;
        return name.split(version_pattern)[0].trim();
    }

    /**
     * First visible non-label child of an Accordion
     * @param {HTMLDivElement} accordion @returns {HTMLDivElement}
     */
    static #firstContent(accordion) {
        // Gradio 6 marks hidden blocks with "hidden" / "hidden-css" instead of "hide"
        const skip = ["hide", "hidden", "hidden-css", "label-wrap"];

        return (
            [...accordion.children].find(
                (div) => !skip.some((cls) => div.classList.contains(cls)) && div.children.length > 0,
            ) ?? null
        );
    }

    /**
     * @param {HTMLDivElement} node
     * @param {string[]} keep
     * @returns {[string, HTMLDivElement]}
     */
    static #parseObject(node, keep) {
        if (node.classList.contains("form")) {
            const script_block = document.createElement("div");
            script_block.style.display = "none";

            const scripts = node.querySelector(".gradio-dropdown");
            scripts.style.margin = "10px 0px";
            script_block.appendChild(scripts);

            script_block.setAttribute("ext-label", "Scripts");
            return ["Scripts", script_block];
        }

        if (node.querySelector(".styler") == null || node.querySelector(".gradio-accordion") == null) return [null, null];

        const accordion = node.querySelector(".gradio-accordion");
        const displayName = accordion.querySelector(".label-wrap>span")?.textContent;

        const extensionName = displayName == null ? null : this.#sanitizeExtensionName(displayName);
        if (extensionName == null || keep.includes(extensionName)) return [null, null];

        const content = this.#firstContent(accordion);
        if (content == null) return [null, null];

        const isInput = accordion.classList.contains("input-accordion");

        const dummy = isInput ? this.#linkCheckbox(content, accordion) : null;

        node.style.display = "none";
        if (accordion.id && !accordion.id.startsWith("component-")) {
            content.id = accordion.id;
            accordion.id = `.${accordion.id}`;

            if (isInput) {
                // Pasting infotext calls inputAccordionChecked() with this id;
                // only sync the dummy Checkbox, as opening the hidden Accordion would also show this content
                content.visibleCheckbox = accordion.querySelector(".input-accordion-checkbox");
                content.onVisibleCheckboxChange = () => {
                    dummy.checked = content.visibleCheckbox.checked;
                    dummy.dispatchEvent(new Event("change"));
                };
            }
        }

        content.setAttribute("ext-label", displayName);
        return [extensionName, content];
    }

    /**
     * Dummy Checkbox synced with the original InputAccordion Checkbox
     * @param {HTMLDivElement} content @param {HTMLInputElement} accordion
     * @returns {HTMLInputElement}
     */
    static #linkCheckbox(content, accordion) {
        const checkbox = accordion.querySelector(".input-accordion-checkbox");

        // Create a dummy Checkbox linked to the original Checkbox
        const dummy = this.#cloneCheckbox(checkbox.checked);

        const sync = (from, to) => {
            if (from.checked !== to.checked) to.click();
        };

        dummy.checkbox.onchange = () => sync(dummy.checkbox, checkbox);
        checkbox.onchange = () => sync(checkbox, dummy.checkbox);

        content.insertBefore(dummy, content.firstElementChild);
        return dummy.checkbox;
    }

    /**
     * @param {string} mode 'txt' | 'img'
     * @returns {[string, HTMLDivElement]}
     */
    static #extra_options(mode) {
        const extra_options = document.getElementById(`extra_options_${mode}2img`);
        if (extra_options == null || !extra_options.classList.contains("gradio-accordion")) return [null, null];

        extra_options.parentElement.style.display = "none";

        const content = this.#firstContent(extra_options);
        if (content == null) return [null, null];

        content.setAttribute("ext-label", "Extra Options");
        return ["Extra Options", content];
    }

    /**
     * Gradio 6 only mounts the content of an Accordion once it is opened;
     * so open and close the unmounted ones (the content stays mounted afterwards)
     * @param {string} mode 'txt' | 'img'
     * @returns {Promise<void>}
     */
    static async mount(mode) {
        const container = document.getElementById(`${mode}2img_script_container`);

        const accordions = [...container.querySelector(".styler").children].map((node) => node.querySelector(".gradio-accordion"));
        accordions.push(document.getElementById(`extra_options_${mode}2img`));

        const mounted = (accordion) => this.#firstContent(accordion)?.querySelector(".block") != null;
        const closed = accordions.filter(
            (accordion) =>
                accordion?.classList.contains("gradio-accordion") &&
                accordion.querySelector(".label-wrap")?.classList.contains("open") === false &&
                !mounted(accordion),
        );

        if (closed.length === 0) return;

        // Opening an InputAccordion would also enable it
        const hooks = closed.filter((accordion) => accordion.visibleCheckbox != null).map((accordion) => [accordion, accordion.visibleCheckbox, accordion.onVisibleCheckboxChange]);
        for (const [accordion] of hooks) {
            accordion.visibleCheckbox = { checked: null };
            accordion.onVisibleCheckboxChange = () => { };
        }

        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        container.style.visibility = "hidden";

        for (const accordion of closed) accordion.querySelector(".label-wrap").click();
        for (let attempts = 40; attempts > 0 && !closed.every(mounted); attempts--) await wait(50);
        for (const accordion of closed) accordion.querySelector(".label-wrap").click();
        await wait(50);

        container.style.visibility = "";

        for (const [accordion, checkbox, onChange] of hooks) {
            accordion.visibleCheckbox = checkbox;
            accordion.onVisibleCheckboxChange = onChange;
        }
    }

    /**
     * @param {string} mode 'txt' | 'img'
     * @param {string[]} keep
     * @returns {{string: HTMLDivElement}}
     */
    static parse(mode, keep) {
        const validExtensions = {};

        // Get all Extensions & Scripts
        const container = document.getElementById(`${mode}2img_script_container`);
        const styler = container.querySelector(".styler");
        let scriptsForm = null;

        // Snapshot: nodes get moved while parsing
        Array.from(styler.children).forEach((node) => {
            if (validExtensions["Scripts"] != null) {
                validExtensions["Scripts"].appendChild(node);
                return;
            }

            const [name, content] = this.#parseObject(node, keep);
            if (name != null) validExtensions[name] = content;
            if (name === "Scripts") scriptsForm = node;
        });

        // Gradio 6 only mounts the UI of a Script once it is selected,
        // and does not remove it once moved; only one Script is shown at a time
        if (scriptsForm != null) {
            const dropdown = validExtensions["Scripts"].querySelector("input");
            let shown = [];

            new MutationObserver((mutations) => {
                const added = mutations
                    .flatMap(({ addedNodes }) => [...addedNodes])
                    .filter((node) => node.nodeType === Node.ELEMENT_NODE && scriptsForm.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);

                if (added.length === 0 && dropdown.value !== "None") return;

                for (const node of shown) node.remove();
                shown = added;
                validExtensions["Scripts"].append(...added);
            }).observe(styler, { childList: true });
        }

        const [extra, options] = this.#extra_options(mode);
        if (extra != null) validExtensions[extra] = options;

        return validExtensions;
    }
}
