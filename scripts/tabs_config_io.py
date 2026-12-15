import os.path

import gradio as gr

from modules import scripts
from modules.shared import opts

CONFIG_FILE = os.path.join(scripts.basedir(), "tab_configs.csv")

# Gradio 5+ leaves visible=False blocks out of the DOM; a "hidden" Group stays mounted but is not shown
HIDDEN = "hidden" if int(gr.__version__.split(".")[0]) >= 5 else False
Hidden = gr.Group if HIDDEN else gr.Column  # Gradio 6 Column ignores "hidden"


class TabsEx(scripts.Script):
    sorting_priority = 8192
    data: str = None

    s_toggles: list[gr.components.Component] = None
    script_lists: int = 0

    def __init__(self):
        if TabsEx.data is None:
            TabsEx.data = TabsEx._load_data()

    def title(self):
        return "Tabs Extension"

    def show(self, is_img2img):
        return None if is_img2img else scripts.AlwaysVisible

    def ui(self, is_img2img):
        if is_img2img:
            return None

        # "Reload UI" builds the UI again
        TabsEx.script_lists = 0
        TabsEx.data = TabsEx._load_data()

        if getattr(opts, "tabs_ex_scripts_toggle", False):
            with gr.Group(visible=HIDDEN):
                TabsEx.s_toggles = [
                    gr.Button("T", elem_id="TABSEX_txt2img_s_toggle", interactive=True),
                    gr.State(value="None"),
                    gr.Button("T", elem_id="TABSEX_img2img_s_toggle", interactive=True),
                    gr.State(value="None"),
                ]

            for comp in TabsEx.s_toggles:
                comp.do_not_save_to_config = True

        with Hidden(visible=HIDDEN):
            dummy = gr.Checkbox(
                label="Enable",
                elem_id="TABSEX_CHECKBOX",
                interactive=True,
            )
            label = gr.Textbox(
                label="[TabsExtension] Configs",
                elem_id="TABSEX_LBL",
                value=TabsEx.data,
            )

            btn = gr.Button(value="save", elem_id="TABSEX_BTN")
            btn.click(fn=self._write_data, inputs=[label], queue=False)

        [setattr(comp, "do_not_save_to_config", True) for comp in (dummy, label, btn)]
        return None

    @staticmethod
    def _load_data() -> str:
        if not os.path.isfile(CONFIG_FILE):
            return "\n".join(
                [
                    ",".join(["", "txt", "img"]),
                    ",".join(["tabs", "left", "right"]),
                    ",".join(["default", "left", "right"]),
                ]
            )

        with open(CONFIG_FILE, "r", encoding="utf-8", errors="ignore") as csv_file:
            return csv_file.read()

    def _write_data(self, data: str):
        try:
            if data.strip() != TabsEx.data.strip():
                print("\n[TabsExtension] Saving New Config...\n")
                with open(CONFIG_FILE, "w+", encoding="utf-8") as csv_file:
                    csv_file.write(data)
                TabsEx.data = data
        except Exception:
            raise gr.Error("[TabsExtension] Failed to save config...")


if getattr(opts, "tabs_ex_scripts_toggle", False):
    from modules.script_callbacks import on_after_component

    def after_component(component, **kwargs):
        if kwargs.get("elem_id", None) != "script_list":
            return

        assert isinstance(component, gr.Dropdown)

        # reForge also builds a Scripts dropdown for the Video and Audio tabs
        index = TabsEx.script_lists
        TabsEx.script_lists += 1

        if index == 0:
            btn, c = TabsEx.s_toggles[0:2]
            ss: list = scripts.scripts_txt2img.selectable_scripts
        elif index == 1:
            btn, c = TabsEx.s_toggles[2:4]
            ss: list = scripts.scripts_img2img.selectable_scripts
        else:
            return

        def _toggle(current: int, cache: str):
            if not current or current == "None":
                _a: str = cache
                _b: str = "None"
            else:
                _a: str = "None"
                _b: str = ss[current - 1].title()
            return [_a, _b]

        btn.click(
            fn=_toggle,
            inputs=[component, c],
            outputs=[component, c],
            show_progress="hidden",
        )

    on_after_component(after_component)
