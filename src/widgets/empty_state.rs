use crate::theme::Theme;
use gpui_kit::{
    App, FontWeight, InteractiveElement, IntoElement, ParentElement, RenderOnce,
    StatefulInteractiveElement, Styled, Window, div, px,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct EmptyState {
    on_new_thread: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl EmptyState {
    pub fn new() -> Self {
        Self {
            on_new_thread: None,
        }
    }

    pub fn on_new_thread(
        mut self,
        handler: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_new_thread = Some(Rc::new(handler));
        self
    }
}

impl Default for EmptyState {
    fn default() -> Self {
        Self::new()
    }
}

impl RenderOnce for EmptyState {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_new = self.on_new_thread;

        div()
            .size_full()
            .flex()
            .flex_col()
            .items_center()
            .justify_center()
            .bg(t.canvas())
            .child(
                div()
                    .flex()
                    .flex_col()
                    .items_center()
                    .gap(t.space_8())
                    .child(
                        div()
                            .font_family(t.font_ui.clone())
                            .text_size(t.text_hero())
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(t.text_primary())
                            .child("No thread selected"),
                    )
                    .child(
                        div()
                            .font_family(t.font_ui.clone())
                            .text_size(t.text_body())
                            .text_color(t.text_secondary())
                            .child("Select a thread from the sidebar or start a new session."),
                    )
                    .child(
                        div()
                            .id("empty-state-new-thread")
                            .mt(t.space_8())
                            .px(t.space_12())
                            .py(px(6.0))
                            .rounded(t.radius_control())
                            .bg(t.accent())
                            .text_color(t.accent_ink())
                            .font_family(t.font_ui.clone())
                            .text_size(t.text_body())
                            .font_weight(FontWeight::MEDIUM)
                            .cursor_pointer()
                            .hover(|s| s.opacity(0.9))
                            .on_click(move |_, window, cx| {
                                if let Some(handler) = &on_new {
                                    handler(window, cx);
                                }
                            })
                            .child("New thread"),
                    ),
            )
    }
}
