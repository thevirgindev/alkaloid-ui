use crate::model::{ChatMessage, MessageRole};
use crate::theme::Theme;
use gpui_kit::component::text::TextView;
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, ClipboardItem, InteractiveElement, IntoElement, ParentElement, RenderOnce, SharedString,
    StatefulInteractiveElement, Styled, Window, div, px, relative,
};

#[derive(IntoElement)]
pub struct MessageBlock {
    message: ChatMessage,
}

impl MessageBlock {
    pub fn new(message: ChatMessage) -> Self {
        Self { message }
    }
}

impl RenderOnce for MessageBlock {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let group_name = SharedString::from(format!("msg-{}", self.message.id));

        if self.message.role == MessageRole::You {
            return div()
                .id(SharedString::from(format!("msg-block-{}", self.message.id)))
                .group(group_name.clone())
                .w_full()
                .flex()
                .justify_end()
                .child(
                    div()
                        .max_w(px(540.0))
                        .px(px(14.0))
                        .py(px(9.0))
                        .rounded(t.radius_bubble())
                        .bg(t.surface_raised())
                        .border_1()
                        .border_color(t.border())
                        .font_family(t.font_ui.clone())
                        .text_size(t.text_body())
                        .line_height(relative(1.45))
                        .text_color(t.text_primary())
                        .child(self.message.body),
                )
                .into_any_element();
        }

        let copy_body = self.message.body.clone();
        let md_id = SharedString::from(format!("msg-md-{}", self.message.id));

        div()
            .id(SharedString::from(format!("msg-block-{}", self.message.id)))
            .group(group_name.clone())
            .w_full()
            .flex()
            .flex_col()
            .gap(t.space_8())
            .child(
                div()
                    .w_full()
                    .font_family(t.font_ui.clone())
                    .text_size(t.text_body())
                    .line_height(relative(1.5))
                    .text_color(t.text_primary())
                    .child(TextView::markdown(md_id, self.message.body).selectable(true)),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(t.space_8())
                    .child(
                        div()
                            .id(SharedString::from(format!("msg-copy-{}", self.message.id)))
                            .p(px(4.0))
                            .rounded(t.radius_control())
                            .cursor_pointer()
                            .hover(|s| s.bg(t.surface_hover()))
                            .on_click(move |_, _, cx| {
                                cx.write_to_clipboard(ClipboardItem::new_string(copy_body.clone()));
                            })
                            .child(
                                Icon::new(IconName::Copy)
                                    .size(px(13.0))
                                    .text_color(t.text_tertiary()),
                            ),
                    )
                    .child(
                        div()
                            .opacity(0.0)
                            .group_hover(group_name, |s| s.opacity(1.0))
                            .font_family(t.font_mono.clone())
                            .text_size(t.text_caption())
                            .text_color(t.text_tertiary())
                            .child(self.message.timestamp),
                    ),
            )
            .into_any_element()
    }
}

#[derive(IntoElement)]
pub struct ThinkingIndicator {
    phase: usize,
}

impl ThinkingIndicator {
    pub fn new(phase: usize) -> Self {
        Self { phase }
    }
}

impl RenderOnce for ThinkingIndicator {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let active_dot = self.phase % 3;

        div()
            .w_full()
            .py(t.space_4())
            .flex()
            .items_center()
            .gap(t.space_8())
            .child(
                div()
                    .font_family(t.font_ui.clone())
                    .text_size(t.text_caption())
                    .text_color(t.text_tertiary())
                    .child("Working"),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(px(5.0))
                    .children((0..3).map(|idx| {
                        let alpha = if idx == active_dot {
                            0.9
                        } else if (idx + 1) % 3 == active_dot {
                            0.45
                        } else {
                            0.2
                        };
                        let mut color = t.text_secondary();
                        color.a = alpha;
                        div().w(px(4.0)).h(px(4.0)).rounded_full().bg(color)
                    })),
            )
    }
}
