use gpui_kit::component::{Theme as ComponentTheme, ThemeMode};
use gpui_kit::{App, Hsla, Pixels, SharedString, px, rgb};

#[derive(Clone, Debug)]
pub struct Theme {
    pub font_ui: SharedString,
    pub font_mono: SharedString,
}

impl Default for Theme {
    fn default() -> Self {
        Self::new()
    }
}

impl Theme {
    pub fn new() -> Self {
        Self {
            font_ui: SharedString::from("Segoe UI Variable Text"),
            font_mono: SharedString::from("Cascadia Mono"),
        }
    }

    pub fn current() -> Self {
        Self::new()
    }


    pub fn sidebar(&self) -> Hsla {
        rgb(0x0B0B0D).into()
    }

    pub fn canvas(&self) -> Hsla {
        rgb(0x111113).into()
    }

    pub fn surface(&self) -> Hsla {
        rgb(0x161619).into()
    }

    pub fn surface_raised(&self) -> Hsla {
        rgb(0x1C1C20).into()
    }

    pub fn surface_hover(&self) -> Hsla {
        rgb(0x222227).into()
    }

    pub fn border(&self) -> Hsla {
        rgb(0x1F1F24).into()
    }

    pub fn border_strong(&self) -> Hsla {
        rgb(0x2C2C34).into()
    }

    pub fn text_primary(&self) -> Hsla {
        rgb(0xF4F4F5).into()
    }

    pub fn text_secondary(&self) -> Hsla {
        rgb(0xA1A1AA).into()
    }

    pub fn text_tertiary(&self) -> Hsla {
        rgb(0x6E6E77).into()
    }

    pub fn accent(&self) -> Hsla {
        rgb(0xE4E4E7).into()
    }

    pub fn accent_ink(&self) -> Hsla {
        rgb(0x09090B).into()
    }

    pub fn success(&self) -> Hsla {
        rgb(0x5FD08A).into()
    }

    pub fn warning(&self) -> Hsla {
        rgb(0xE8B34B).into()
    }

    pub fn danger(&self) -> Hsla {
        rgb(0xF0736F).into()
    }

    pub fn diff_add_bg(&self) -> Hsla {
        rgb(0x10251A).into()
    }

    pub fn diff_add_fg(&self) -> Hsla {
        rgb(0x7FE0A3).into()
    }

    pub fn diff_del_bg(&self) -> Hsla {
        rgb(0x2A1416).into()
    }

    pub fn diff_del_fg(&self) -> Hsla {
        rgb(0xF09A9E).into()
    }

    pub fn backdrop(&self) -> Hsla {
        Hsla {
            h: 0.0,
            s: 0.0,
            l: 0.0,
            a: 0.65,
        }
    }


    pub fn radius_control(&self) -> Pixels {
        px(6.0)
    }

    pub fn radius_panel(&self) -> Pixels {
        px(10.0)
    }

    pub fn radius_bubble(&self) -> Pixels {
        px(12.0)
    }

    pub fn radius_row(&self) -> Pixels {
        px(6.0)
    }


    pub fn space_4(&self) -> Pixels {
        px(4.0)
    }

    pub fn space_8(&self) -> Pixels {
        px(8.0)
    }

    pub fn space_12(&self) -> Pixels {
        px(12.0)
    }

    pub fn space_16(&self) -> Pixels {
        px(16.0)
    }

    pub fn space_24(&self) -> Pixels {
        px(24.0)
    }

    pub fn space_32(&self) -> Pixels {
        px(32.0)
    }


    pub fn text_section(&self) -> Pixels {
        px(11.0)
    }

    pub fn text_caption(&self) -> Pixels {
        px(11.5)
    }

    pub fn text_mono(&self) -> Pixels {
        px(12.5)
    }

    pub fn text_body(&self) -> Pixels {
        px(13.5)
    }

    pub fn text_title(&self) -> Pixels {
        px(14.0)
    }

    pub fn text_hero(&self) -> Pixels {
        px(20.0)
    }


    pub fn rail_width(&self) -> Pixels {
        px(48.0)
    }

    pub fn sidebar_width(&self) -> Pixels {
        px(260.0)
    }

    pub fn right_panel_width(&self) -> Pixels {
        px(380.0)
    }

    pub fn status_bar_height(&self) -> Pixels {
        px(22.0)
    }

    pub fn header_height(&self) -> Pixels {
        px(44.0)
    }

    pub fn sidebar_header_height(&self) -> Pixels {
        px(40.0)
    }

    pub fn tab_strip_height(&self) -> Pixels {
        px(38.0)
    }
}

pub fn install_theme(cx: &mut App) {
    let t = Theme::new();
    ComponentTheme::change(ThemeMode::Dark, None, cx);
    let theme = ComponentTheme::global_mut(cx);
    theme.font_family = t.font_ui.clone();
    theme.mono_font_family = t.font_mono.clone();
    theme.font_size = t.text_body();
    theme.mono_font_size = t.text_mono();
    theme.radius = t.radius_control();
    theme.radius_lg = t.radius_panel();

    theme.colors.background = t.canvas();
    theme.colors.foreground = t.text_primary();
    theme.colors.muted = t.surface();
    theme.colors.muted_foreground = t.text_secondary();
    theme.colors.border = t.border();
    theme.colors.input = t.border_strong();
    theme.colors.ring = t.border_strong();
    theme.colors.primary = t.accent();
    theme.colors.primary_foreground = t.accent_ink();
    theme.colors.secondary = t.surface_raised();
    theme.colors.secondary_foreground = t.text_primary();
    theme.colors.popover = t.surface_raised();
    theme.colors.popover_foreground = t.text_primary();
    theme.colors.caret = t.text_primary();
    theme.colors.selection = Hsla {
        a: 0.18,
        ..t.accent()
    };
    theme.colors.scrollbar = t.canvas();
    theme.colors.scrollbar_thumb = t.border_strong();
    theme.colors.scrollbar_thumb_hover = t.text_tertiary();
    theme.colors.title_bar = t.sidebar();
    theme.colors.title_bar_border = t.border();
}
