use crate::model::{ThreadRow, ThreadStore};
use crate::theme::Theme;
use crate::widgets::ThreadRowWidget;
use alkaloid_rt::session::{SessionId, ThreadState};
use gpui_kit::component::input::InputState;
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement,
    RenderOnce, SharedString, StatefulInteractiveElement, Styled, Window, div,
    prelude::FluentBuilder as _, px,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct ThreadList {
    active_rows: Vec<ThreadRow>,
    settled_rows: Vec<ThreadRow>,
    selected_id: Option<SessionId>,
    renaming_id: Option<SessionId>,
    rename_input: Option<Entity<InputState>>,
    approval_label: SharedString,
    on_select: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_new_thread: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_open_search: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_start_rename: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_delete_thread: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_toggle_settled: Option<Rc<dyn Fn(SessionId, &mut Window, &mut App)>>,
    on_open_settings: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_focus_pane: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl ThreadList {
    pub fn from_store(
        store: &ThreadStore,
        selected_id: Option<SessionId>,
        renaming_id: Option<SessionId>,
        rename_input: Option<Entity<InputState>>,
        approval_label: impl Into<SharedString>,
    ) -> Self {
        let mut active_rows = Vec::new();
        active_rows.extend(store.rows_for(&ThreadState::Pinned));
        active_rows.extend(store.rows_for(&ThreadState::Active));
        active_rows.extend(store.rows_for(&ThreadState::Working));

        let mut settled_rows = Vec::new();
        settled_rows.extend(store.rows_for(&ThreadState::Settled));
        settled_rows.extend(store.rows_for(&ThreadState::Snoozed));

        Self {
            active_rows,
            settled_rows,
            selected_id,
            renaming_id,
            rename_input,
            approval_label: approval_label.into(),
            on_select: None,
            on_new_thread: None,
            on_open_search: None,
            on_start_rename: None,
            on_delete_thread: None,
            on_toggle_settled: None,
            on_open_settings: None,
            on_focus_pane: None,
        }
    }

    pub fn on_select(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_select = Some(Rc::new(handler));
        self
    }

    pub fn on_new_thread(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_new_thread = Some(Rc::new(handler));
        self
    }

    pub fn on_open_search(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_open_search = Some(Rc::new(handler));
        self
    }

    pub fn on_start_rename(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_start_rename = Some(Rc::new(handler));
        self
    }

    pub fn on_delete_thread(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_delete_thread = Some(Rc::new(handler));
        self
    }

    pub fn on_toggle_settled(
        mut self,
        handler: impl Fn(SessionId, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_toggle_settled = Some(Rc::new(handler));
        self
    }

    pub fn on_open_settings(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_open_settings = Some(Rc::new(handler));
        self
    }

    pub fn on_focus_pane(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_focus_pane = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for ThreadList {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_select = self.on_select;
        let on_new = self.on_new_thread;
        let on_search = self.on_open_search;
        let on_start_rename = self.on_start_rename;
        let on_delete = self.on_delete_thread;
        let on_settle = self.on_toggle_settled;
        let on_settings = self.on_open_settings;
        let on_focus = self.on_focus_pane;
        let is_empty = self.active_rows.is_empty() && self.settled_rows.is_empty();

        div()
            .id("thread-list-sidebar")
            .w(t.sidebar_width())
            .h_full()
            .flex_shrink_0()
            .flex()
            .flex_col()
            .bg(t.sidebar())
            .border_r_1()
            .border_color(t.border())
            .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                if let Some(cb) = &on_focus {
                    cb(window, cx);
                }
            })
            .child(
                div()
                    .w_full()
                    .px(t.space_8())
                    .pt(t.space_12())
                    .pb(t.space_8())
                    .flex()
                    .flex_col()
                    .gap(px(2.0))
                    .child(
                        div()
                            .id("sidebar-new-session")
                            .w_full()
                            .h(px(32.0))
                            .px(t.space_8())
                            .rounded(t.radius_row())
                            .cursor_pointer()
                            .hover(|s| s.bg(t.surface_hover()))
                            .flex()
                            .items_center()
                            .gap(t.space_8())
                            .on_click(move |_, window, cx| {
                                if let Some(cb) = &on_new {
                                    cb(window, cx);
                                }
                            })
                            .child(
                                Icon::new(IconName::Plus)
                                    .size(px(14.0))
                                    .text_color(t.text_secondary()),
                            )
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_body())
                                    .text_color(t.text_primary())
                                    .child("New session"),
                            ),
                    )
                    .child(
                        div()
                            .id("sidebar-search-sessions")
                            .w_full()
                            .h(px(32.0))
                            .px(t.space_8())
                            .rounded(t.radius_row())
                            .cursor_pointer()
                            .hover(|s| s.bg(t.surface_hover()))
                            .flex()
                            .items_center()
                            .justify_between()
                            .on_click(move |_, window, cx| {
                                if let Some(cb) = &on_search {
                                    cb(window, cx);
                                }
                            })
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap(t.space_8())
                                    .child(
                                        Icon::new(IconName::Search)
                                            .size(px(14.0))
                                            .text_color(t.text_tertiary()),
                                    )
                                    .child(
                                        div()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_body())
                                            .text_color(t.text_secondary())
                                            .child("Search sessions"),
                                    ),
                            )
                            .child(
                                div()
                                    .font_family(t.font_mono.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_tertiary())
                                    .child("Ctrl+K"),
                            ),
                    ),
            )
            .child(if is_empty {
                div()
                    .flex_1()
                    .w_full()
                    .px(t.space_16())
                    .py(t.space_24())
                    .flex()
                    .flex_col()
                    .items_center()
                    .justify_center()
                    .gap(t.space_4())
                    .child(
                        div()
                            .font_family(t.font_ui.clone())
                            .text_size(t.text_body())
                            .text_color(t.text_secondary())
                            .child("No sessions"),
                    )
                    .into_any_element()
            } else {
                let sel_a = self.selected_id.clone();
                let ren_a = self.renaming_id.clone();
                let ren_in_a = self.rename_input.clone();
                let on_sel_a = on_select.clone();
                let on_ren_a = on_start_rename.clone();
                let on_del_a = on_delete.clone();
                let on_set_a = on_settle.clone();

                let sel_b = self.selected_id;
                let ren_b = self.renaming_id;
                let ren_in_b = self.rename_input;
                let on_sel_b = on_select;
                let on_ren_b = on_start_rename;
                let on_del_b = on_delete;
                let on_set_b = on_settle;
                let has_settled = !self.settled_rows.is_empty();
                let settled_count = self.settled_rows.len();

                div()
                    .id("thread-list-scroll")
                    .flex_1()
                    .min_h_0()
                    .w_full()
                    .overflow_y_scrollbar()
                    .px(t.space_8())
                    .py(t.space_4())
                    .flex()
                    .flex_col()
                    .gap(px(2.0))
                    .children(self.active_rows.into_iter().map(move |row| {
                        let is_selected = sel_a.as_ref() == Some(&row.id);
                        let is_renaming = ren_a.as_ref() == Some(&row.id);
                        let mut w = ThreadRowWidget::new(row)
                            .selected(is_selected)
                            .renaming(is_renaming, ren_in_a.clone());
                        if let Some(cb) = &on_sel_a {
                            let cb = cb.clone();
                            w = w.on_select(move |id, window, cx| cb(id, window, cx));
                        }
                        if let Some(cb) = &on_ren_a {
                            let cb = cb.clone();
                            w = w.on_start_rename(move |id, window, cx| cb(id, window, cx));
                        }
                        if let Some(cb) = &on_del_a {
                            let cb = cb.clone();
                            w = w.on_delete(move |id, window, cx| cb(id, window, cx));
                        }
                        if let Some(cb) = &on_set_a {
                            let cb = cb.clone();
                            w = w.on_toggle_settled(move |id, window, cx| cb(id, window, cx));
                        }
                        w
                    }))
                    .when(has_settled, |this| {
                        this.child(
                            div()
                                .w_full()
                                .pt(t.space_12())
                                .pb(t.space_4())
                                .px(t.space_8())
                                .flex()
                                .items_center()
                                .justify_between()
                                .child(
                                    div()
                                        .font_family(t.font_ui.clone())
                                        .text_size(t.text_caption())
                                        .font_weight(FontWeight::MEDIUM)
                                        .text_color(t.text_tertiary())
                                        .child("Settled"),
                                )
                                .child(
                                    div()
                                        .font_family(t.font_mono.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_tertiary())
                                        .child(format!("{settled_count}")),
                                ),
                        )
                        .children(self.settled_rows.into_iter().map(move |row| {
                            let is_selected = sel_b.as_ref() == Some(&row.id);
                            let is_renaming = ren_b.as_ref() == Some(&row.id);
                            let mut w = ThreadRowWidget::new(row)
                                .selected(is_selected)
                                .renaming(is_renaming, ren_in_b.clone());
                            if let Some(cb) = &on_sel_b {
                                let cb = cb.clone();
                                w = w.on_select(move |id, window, cx| cb(id, window, cx));
                            }
                            if let Some(cb) = &on_ren_b {
                                let cb = cb.clone();
                                w = w.on_start_rename(move |id, window, cx| cb(id, window, cx));
                            }
                            if let Some(cb) = &on_del_b {
                                let cb = cb.clone();
                                w = w.on_delete(move |id, window, cx| cb(id, window, cx));
                            }
                            if let Some(cb) = &on_set_b {
                                let cb = cb.clone();
                                w = w.on_toggle_settled(move |id, window, cx| cb(id, window, cx));
                            }
                            w
                        }))
                    })
                    .into_any_element()
            })
            .child(
                div()
                    .w_full()
                    .flex_shrink_0()
                    .p(t.space_8())
                    .border_t_1()
                    .border_color(t.border())
                    .child(
                        div()
                            .id("sidebar-settings-row")
                            .w_full()
                            .h(px(32.0))
                            .px(t.space_8())
                            .rounded(t.radius_row())
                            .cursor_pointer()
                            .hover(|s| s.bg(t.surface_hover()))
                            .flex()
                            .items_center()
                            .justify_between()
                            .on_click(move |_, window, cx| {
                                if let Some(cb) = &on_settings {
                                    cb(window, cx);
                                }
                            })
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap(t.space_8())
                                    .child(
                                        Icon::new(IconName::Settings)
                                            .size(px(14.0))
                                            .text_color(t.text_tertiary()),
                                    )
                                    .child(
                                        div()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_body())
                                            .text_color(t.text_secondary())
                                            .child("Settings"),
                                    ),
                            )
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_tertiary())
                                    .child(self.approval_label),
                            ),
                    ),
            )
    }
}
