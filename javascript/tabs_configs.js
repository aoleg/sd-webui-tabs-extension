class TabsExtensionConfigs {
    static #keys = ["container", "forge", "open", "sort", "toggle", "scripts_toggle", "rmb", "version"];

    #settings = {};

    /** @returns {boolean} */ get container() { return this.#settings.container; }
    /** @returns {boolean} */ get forge() { return this.#settings.forge; }
    /** @returns {boolean} */ get open() { return this.#settings.open; }
    /** @returns {boolean} */ get sort() { return this.#settings.sort; }
    /** @returns {boolean} */ get toggle() { return this.#settings.toggle; }
    /** @returns {boolean} */ get scripts_toggle() { return this.#settings.scripts_toggle; }
    /** @returns {boolean} */ get rmb() { return this.#settings.rmb; }
    /** @returns {boolean} */ get version() { return this.#settings.version; }

    /** @returns {number} */
    static get delay() {
        const value = TabsExtensionConfigs.#option("delay");
        if (value != null) return Number(value);
        return document.getElementById("setting_tabs_ex_delay")?.querySelector("input[type=range]")?.value ?? 50;
    }

    /** @returns {string} */
    static get color() {
        const value = TabsExtensionConfigs.#option("act_color") ?? document.getElementById("setting_tabs_ex_act_color")?.querySelector("input, textarea")?.value;
        return String(value ?? "").trim();
    }

    /**
     * Read from the global "opts" first, as the Settings tab may not be mounted yet (reForge)
     * @param {string} key @returns {any}
     */
    static #option(key) {
        return typeof opts === "object" ? opts?.[`tabs_ex_${key}`] : undefined;
    }

    constructor() {
        for (const key of TabsExtensionConfigs.#keys) {
            const value = TabsExtensionConfigs.#option(key);
            if (typeof value === "boolean") {
                this.#settings[key] = value;
                continue;
            }

            const element = document.getElementById(`setting_tabs_ex_${key}`)?.querySelector("input[type=checkbox]");
            this.#settings[key] = element?.checked ?? false;
        }
    }

    /** @param {string} name @param {string} mode @return {string} */
    #validateMode(name, mode) {
        const availableModes = name === "tabs" ? ["left", "right"] : ["left", "right", "above", "below", "hide", "keep"];

        return availableModes.includes(mode) ? mode : availableModes[0];
    }

    /**
     * Convert CSV to Dict
     * @return {{string: {string: string}}}
     */
    parseConfigs() {
        try {
            const config = { txt: {}, img: {} };

            const label = document.getElementById("TABSEX_LBL").querySelector("textarea");
            const lines = label.value.trim().split("\n").slice(1);

            for (const line of lines) {
                const [ext, t, i] = line.split(",").map((col) => col.trim());
                config["txt"][ext] = this.#validateMode(ext, t);
                config["img"][ext] = this.#validateMode(ext, i);
            }

            return config;
        } catch (e) {
            alert(`[Tabs Extension]: Something went wrong while parsing the configs...\n${e}`);
            return {
                txt: { tabs: "left", default: "left" },
                img: { tabs: "right", default: "right" },
            };
        }
    }

    /**
     * Convert Dict to CSV
     * @param {{string: {string: string}}} config
     */
    saveConfigs(config) {
        const label = document.getElementById("TABSEX_LBL").querySelector("textarea");
        const data = [",txt,img"];

        // a mode may not be set up yet (reForge mounts img2img once it is opened)
        const keys = new Set([...Object.keys(config["txt"]), ...Object.keys(config["img"])]);
        const mode = (m, key) => config[m][key] ?? config[m]["default"];

        for (const key of keys) data.push([key, mode("txt", key), mode("img", key)].join(","));

        // skip the request if nothing changed
        const csv = data.join("\n");
        if (label.value.replace(/\r/g, "").trim() === csv) return;

        label.value = csv;
        updateInput(label);

        document.getElementById("TABSEX_BTN").click();
    }
}
