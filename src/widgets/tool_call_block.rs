use crate::model::{ToolCallItem, ToolStatus};
use crate::theme::Theme;
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, InteractiveElement, IntoElement, ParentElement, RenderOnce, SharedString,
    StatefulInteractiveElement, Styled, Window, div, prelude::FluentBuilder as _, px, relative,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct ToolCallBlock {
    item: ToolCallItem,
    pulse_high: bool,
    on_toggle: Option<Rc<dyn Fn(String, &mut Window, &mut App)>>,
}

impl ToolCallBlock {
    pub fn new(item: ToolCallItem, pulse_high: bool) -> Self {
        Self {
            item,
            pulse_high,
            on_toggle: None,
        }
    }

    pub fn on_toggle(mut self, handler: impl Fn(String, &mut Window, &mut App) + 'static) -> Self {
        self.on_toggle = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for ToolCallBlock {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let id = self.item.id.clone();
        let on_toggle = self.on_toggle;

        let mut dot_color = match self.item.status {
            ToolStatus::Running => t.warning(),
            ToolStatus::Done => t.success(),
            ToolStatus::Error => t.danger(),
        };
        if self.item.status == ToolStatus::Running {
            dot_color.a = if self.pulse_high { 1.0 } else { 0.3 };
        }

        div()
            .w_full()
            .flex()
            .flex_col()
            .gap(t.space_4())
            .child(
                div()
                    .id(SharedString::from(format!("tool-header-{}", self.item.id)))
                    .w_full()
                    .h(px(26.0))
                    .px(t.space_8())
                    .rounded(t.radius_control())
                    .hover(|s| s.bg(t.surface()))
                    .cursor_pointer()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap(t.space_8())
                    .on_click(move |_, window, cx| {
                        if let Some(cb) = &on_toggle {
                            cb(id.clone(), window, cx);
                        }
                    })
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_8())
                            .min_w_0()
                            .flex_1()
                            .child(
                                div()
                                    .w(px(5.0))
                                    .h(px(5.0))
                                    .rounded_full()
                                    .flex_shrink_0()
                                    .bg(dot_color),
                            )
                            .child(
                                div()
                                    .flex_shrink_0()
                                    .font_family(t.font_mono.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_secondary())
                                    .child(self.item.tool_name),
                            )
                            .child(
                                div()
                                    .min_w_0()
                                    .flex_1()
                                    .font_family(t.font_mono.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_tertiary())
                                    .truncate()
                                    .child(self.item.target_path),
                            ),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_8())
                            .flex_shrink_0()
                            .child(
                                div()
                                    .font_family(t.font_mono.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_tertiary())
                                    .child(self.item.duration_label),
                            )
                            .child(
                                Icon::new(if self.item.expanded {
                                    IconName::ChevronDown
                                } else {
                                    IconName::ChevronRight
                                })
                                .size(px(12.0))
                                .text_color(t.text_tertiary()),
                            ),
                    ),
            )
            .when(self.item.expanded, |this| {
                this.child(
                    div()
                        .id(SharedString::from(format!("tool-body-{}", self.item.id)))
                        .w_full()
                        .max_h(px(280.0))
                        .overflow_y_scrollbar()
                        .rounded(t.radius_control())
                        .border_1()
                        .border_color(if self.item.status == ToolStatus::Error {
                            t.danger()
                        } else {
                            t.border()
                        })
                        .bg(t.surface())
                        .p(t.space_12())
                        .flex()
                        .flex_col()
                        .gap(t.space_8())
                        .child(
                            div()
                                .font_family(t.font_mono.clone())
                                .text_size(t.text_caption())
                                .line_height(relative(1.4))
                                .text_color(t.text_tertiary())
                                .child(self.item.args),
                        )
                        .child(div().w_full().h(px(1.0)).bg(t.border()))
                        .child(
                            div()
                                .font_family(t.font_mono.clone())
                                .text_size(t.text_caption())
                                .line_height(relative(1.4))
                                .text_color(if self.item.status == ToolStatus::Error {
                                    t.danger()
                                } else {
                                    t.text_secondary()
                                })
                                .child(self.item.output),
                        ),
                )
            })
    }
}
