use crate::model::TerminalLine;
use crate::theme::Theme;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::{
    App, Entity, InteractiveElement, IntoElement, ParentElement, RenderOnce, ScrollHandle,
    StatefulInteractiveElement, Styled, Window, div, px, relative,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct TerminalPane {
    lines: Vec<TerminalLine>,
    input: Entity<InputState>,
    scroll_handle: ScrollHandle,
    on_interrupt: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl TerminalPane {
    pub fn new(
        lines: Vec<TerminalLine>,
        input: Entity<InputState>,
        scroll_handle: ScrollHandle,
    ) -> Self {
        Self {
            lines,
            input,
            scroll_handle,
            on_interrupt: None,
        }
    }

    pub fn on_interrupt(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_interrupt = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for TerminalPane {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_interrupt = self.on_interrupt;

        div()
            .size_full()
            .bg(t.canvas())
            .flex()
            .flex_col()
            .child(
                div()
                    .id("terminal-output-scroll")
                    .track_scroll(&self.scroll_handle)
                    .flex_1()
                    .min_h_0()
                    .w_full()
                    .overflow_y_scrollbar()
                    .p(t.space_12())
                    .flex()
                    .flex_col()
                    .gap(px(2.0))
                    .children(self.lines.into_iter().map(|line| {
                        div()
                            .w_full()
                            .flex()
                            .items_start()
                            .gap(t.space_8())
                            .font_family(t.font_mono.clone())
                            .text_size(t.text_mono())
                            .line_height(relative(1.4))
                            .child(if line.is_input {
                                div()
                                    .flex_shrink_0()
                                    .text_color(t.accent())
                                    .child(">")
                            } else {
                                div()
                                    .flex_shrink_0()
                                    .text_color(t.text_tertiary())
                                    .child(" ")
                            })
                            .child(
                                div()
                                    .flex_1()
                                    .min_w_0()
                                    .text_color(if line.is_input {
                                        t.text_primary()
                                    } else {
                                        t.text_secondary()
                                    })
                                    .child(line.text),
                            )
                    })),
            )
            .child(
                div()
                    .w_full()
                    .flex_shrink_0()
                    .px(t.space_12())
                    .py(t.space_8())
                    .border_t_1()
                    .border_color(t.border())
                    .bg(t.surface())
                    .flex()
                    .items_center()
                    .gap(t.space_8())
                    .child(
                        div()
                            .flex_shrink_0()
                            .font_family(t.font_mono.clone())
                            .text_size(t.text_mono())
                            .text_color(t.accent())
                            .child(">"),
                    )
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .child(Input::new(&self.input).appearance(false).bordered(false)),
                    )
                    .child(
                        div()
                            .id("terminal-ctrl-c-btn")
                            .px(px(6.0))
                            .py(px(2.0))
                            .rounded(t.radius_control())
                            .bg(t.surface_raised())
                            .hover(|s| s.bg(t.surface_hover()))
                            .cursor_pointer()
                            .font_family(t.font_mono.clone())
                            .text_size(t.text_caption())
                            .text_color(t.text_tertiary())
                            .on_click(move |_, window, cx| {
                                if let Some(cb) = &on_interrupt {
                                    cb(window, cx);
                                }
                            })
                            .child("^C"),
                    ),
            )
    }
}
