use crate::model::PaletteAction;
use crate::theme::Theme;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement,
    RenderOnce, SharedString, StatefulInteractiveElement, Styled, Window, div,
    prelude::FluentBuilder as _, px,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct CommandPalette {
    input: Entity<InputState>,
    actions: Vec<PaletteAction>,
    selected_index: usize,
    on_execute: Option<Rc<dyn Fn(usize, &mut Window, &mut App)>>,
    on_close: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl CommandPalette {
    pub fn new(
        input: Entity<InputState>,
        actions: Vec<PaletteAction>,
        selected_index: usize,
    ) -> Self {
        Self {
            input,
            actions,
            selected_index,
            on_execute: None,
            on_close: None,
        }
    }

    pub fn on_execute(
        mut self,
        handler: impl Fn(usize, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_execute = Some(Rc::new(handler));
        self
    }

    pub fn on_close(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_close = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for CommandPalette {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_execute = self.on_execute;
        let on_close = self.on_close;

        div()
            .id("command-palette-backdrop")
            .absolute()
            .inset_0()
            .bg(t.backdrop())
            .flex()
            .justify_center()
            .pt(px(96.0))
            .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                if let Some(cb) = &on_close {
                    cb(window, cx);
                }
            })
            .child(
                div()
                    .id("command-palette-panel")
                    .w(px(560.0))
                    .max_h(px(420.0))
                    .rounded(t.radius_panel())
                    .border_1()
                    .border_color(t.border_strong())
                    .bg(t.surface())
                    .flex()
                    .flex_col()
                    .overflow_hidden()
                    .on_mouse_down(MouseButton::Left, |_, _, cx| {
                        cx.stop_propagation();
                    })
                    .child(
                        div()
                            .w_full()
                            .px(t.space_12())
                            .py(t.space_8())
                            .border_b_1()
                            .border_color(t.border())
                            .bg(t.surface_raised())
                            .child(
                                Input::new(&self.input)
                                    .appearance(false)
                                    .bordered(false),
                            ),
                    )
                    .child(
                        div()
                            .id("command-palette-list")
                            .w_full()
                            .max_h(px(340.0))
                            .overflow_y_scrollbar()
                            .py(t.space_4())
                            .flex()
                            .flex_col()
                            .when(self.actions.is_empty(), |this| {
                                this.child(
                                    div()
                                        .px(t.space_16())
                                        .py(t.space_12())
                                        .font_family(t.font_ui.clone())
                                        .text_size(t.text_body())
                                        .text_color(t.text_tertiary())
                                        .child("No matching commands"),
                                )
                            })
                            .children(self.actions.into_iter().enumerate().map(|(idx, action)| {
                                let is_selected = idx == self.selected_index;
                                let cb = on_execute.clone();
                                let title = action.title();
                                let subtitle = action.subtitle();

                                div()
                                    .id(SharedString::from(format!("palette-item-{idx}")))
                                    .relative()
                                    .w_full()
                                    .h(px(34.0))
                                    .px(t.space_12())
                                    .flex()
                                    .items_center()
                                    .justify_between()
                                    .gap(t.space_12())
                                    .cursor_pointer()
                                    .when(is_selected, |this| this.bg(t.surface_hover()))
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .on_click(move |_, window, cx| {
                                        if let Some(handler) = &cb {
                                            handler(idx, window, cx);
                                        }
                                    })
                                    .when(is_selected, |this| {
                                        this.child(
                                            div()
                                                .absolute()
                                                .left_0()
                                                .top_0()
                                                .bottom_0()
                                                .w(px(2.0))
                                                .bg(t.accent()),
                                        )
                                    })
                                    .child(
                                        div()
                                            .flex_1()
                                            .min_w_0()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_body())
                                            .font_weight(if is_selected {
                                                FontWeight::MEDIUM
                                            } else {
                                                FontWeight::NORMAL
                                            })
                                            .text_color(if is_selected {
                                                t.text_primary()
                                            } else {
                                                t.text_secondary()
                                            })
                                            .truncate()
                                            .child(title),
                                    )
                                    .child(
                                        div()
                                            .flex_shrink_0()
                                            .font_family(t.font_mono.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_tertiary())
                                            .child(subtitle),
                                    )
                            })),
                    ),
            )
    }
}
