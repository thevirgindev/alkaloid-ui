use crate::model::ThreadRow as ThreadRowData;
use crate::theme::Theme;
use alkaloid_rt::session::{SessionId, ThreadState};
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement,
    RenderOnce, SharedString, StatefulInteractiveElement, Styled, Window, div,
    prelude::FluentBuilder as _, px,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct ThreadRowWidget {
    row: ThreadRowData,
    selected: bool,
    renaming: bool,
    rename_input: Option<Entity<InputState>>,
    on_select: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_start_rename: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_delete: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_toggle_settled: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
}

impl ThreadRowWidget {
    pub fn new(row: ThreadRowData) -> Self {
        Self {
            row,
            selected: false,
            renaming: false,
            rename_input: None,
            on_select: None,
            on_start_rename: None,
            on_delete: None,
            on_toggle_settled: None,
        }
    }

    pub fn selected(mut self, selected: bool) -> Self {
        self.selected = selected;
        self
    }

    pub fn renaming(mut self, renaming: bool, input: Option<Entity<InputState>>) -> Self {
        self.renaming = renaming;
        self.rename_input = input;
        self
    }

    pub fn on_select(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_select = Some(Rc::new(handler));
        self
    }

    pub fn on_start_rename(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_start_rename = Some(Rc::new(handler));
        self
    }

    pub fn on_delete(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_delete = Some(Rc::new(handler));
        self
    }

    pub fn on_toggle_settled(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_toggle_settled = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for ThreadRowWidget {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let id = self.row.id.clone();
        let id_settle = id.clone();
        let id_delete = id.clone();
        let group_name = SharedString::from(format!("thread-grp-{}", self.row.id));
        let on_select = self.on_select;
        let on_start_rename = self.on_start_rename;
        let on_delete = self.on_delete;
        let on_toggle_settled = self.on_toggle_settled;

        let is_working = self.row.has_running_tool || self.row.state == ThreadState::Working;
        let dot_color = if is_working {
            t.warning()
        } else if self.row.is_thinking {
            t.success()
        } else {
            t.text_tertiary()
        };

        div()
            .id(SharedString::from(format!("thread-row-{}", self.row.id)))
            .group(group_name.clone())
            .w_full()
            .h(px(32.0))
            .px(t.space_8())
            .flex()
            .items_center()
            .gap(t.space_8())
            .rounded(t.radius_row())
            .cursor_pointer()
            .when(self.selected, |this| this.bg(t.surface_raised()))
            .hover(|s| s.bg(t.surface_hover()))
            .on_mouse_down(MouseButton::Left, move |event, window, cx| {
                if event.click_count >= 2 {
                    if let Some(cb) = &on_start_rename {
                        cb(id.clone(), window, cx);
                    }
                } else if let Some(cb) = &on_select {
                    cb(id.clone(), window, cx);
                }
            })
            .child(
                div()
                    .w(px(6.0))
                    .h(px(6.0))
                    .rounded_full()
                    .flex_shrink_0()
                    .bg(dot_color),
            )
            .child(if self.renaming {
                if let Some(input) = self.rename_input {
                    div()
                        .flex_1()
                        .min_w_0()
                        .child(Input::new(&input).appearance(false).bordered(false))
                        .into_any_element()
                } else {
                    div()
                        .flex_1()
                        .min_w_0()
                        .font_family(t.font_ui.clone())
                        .text_size(t.text_body())
                        .text_color(t.text_primary())
                        .truncate()
                        .child(self.row.title)
                        .into_any_element()
                }
            } else {
                div()
                    .flex_1()
                    .min_w_0()
                    .font_family(t.font_ui.clone())
                    .text_size(t.text_body())
                    .font_weight(if self.selected {
                        FontWeight::MEDIUM
                    } else {
                        FontWeight::NORMAL
                    })
                    .text_color(if self.selected {
                        t.text_primary()
                    } else {
                        t.text_secondary()
                    })
                    .truncate()
                    .child(self.row.title)
                    .into_any_element()
            })
            .when(!self.renaming, |this| {
                this.child(
                    div()
                        .flex_shrink_0()
                        .flex()
                        .items_center()
                        .gap(px(4.0))
                        .child(
                            div()
                                .opacity(0.0)
                                .group_hover(group_name.clone(), |s| s.opacity(1.0))
                                .flex()
                                .items_center()
                                .gap(px(2.0))
                                .child(
                                    div()
                                        .id(SharedString::from(format!(
                                            "thread-settle-{}",
                                            self.row.id
                                        )))
                                        .w(px(18.0))
                                        .h(px(18.0))
                                        .rounded(px(4.0))
                                        .hover(|s| s.bg(t.surface_raised()))
                                        .flex()
                                        .items_center()
                                        .justify_center()
                                        .on_mouse_down(MouseButton::Left, |_, _, cx| {
                                            cx.stop_propagation();
                                        })
                                        .on_click(move |_, window, cx| {
                                            if let Some(cb) = &on_toggle_settled {
                                                cb(id_settle.clone(), window, cx);
                                            }
                                        })
                                        .child(
                                            Icon::new(IconName::Check)
                                                .size(px(11.0))
                                                .text_color(t.text_tertiary()),
                                        ),
                                )
                                .child(
                                    div()
                                        .id(SharedString::from(format!(
                                            "thread-del-{}",
                                            self.row.id
                                        )))
                                        .w(px(18.0))
                                        .h(px(18.0))
                                        .rounded(px(4.0))
                                        .hover(|s| s.bg(t.surface_raised()))
                                        .flex()
                                        .items_center()
                                        .justify_center()
                                        .on_mouse_down(MouseButton::Left, |_, _, cx| {
                                            cx.stop_propagation();
                                        })
                                        .on_click(move |_, window, cx| {
                                            if let Some(cb) = &on_delete {
                                                cb(id_delete.clone(), window, cx);
                                            }
                                        })
                                        .child(
                                            Icon::new(IconName::Close)
                                                .size(px(11.0))
                                                .text_color(t.text_tertiary()),
                                        ),
                                ),
                        )
                        .child(
                            div()
                                .font_family(t.font_ui.clone())
                                .text_size(t.text_caption())
                                .text_color(t.text_tertiary())
                                .child(self.row.updated_label),
                        ),
                )
            })
    }
}
