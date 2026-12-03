use crate::model::approval_mode_label;
use crate::theme::Theme;
use alkaloid_rt::permission::ApprovalMode;
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement, RenderOnce,
    SharedString, StatefulInteractiveElement, Styled, Window, div, px,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct SettingsModal {
    provider: SharedString,
    approval_mode: ApprovalMode,
    cwd: SharedString,
    rule_count: usize,
    on_cycle_provider: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_select_approval: Option<Rc<dyn Fn(ApprovalMode, &mut Window, &mut App)>>,
    on_pick_folder: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_close: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl SettingsModal {
    pub fn new(
        provider: impl Into<SharedString>,
        approval_mode: ApprovalMode,
        cwd: impl Into<SharedString>,
        rule_count: usize,
    ) -> Self {
        Self {
            provider: provider.into(),
            approval_mode,
            cwd: cwd.into(),
            rule_count,
            on_cycle_provider: None,
            on_select_approval: None,
            on_pick_folder: None,
            on_close: None,
        }
    }

    pub fn on_cycle_provider(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_cycle_provider = Some(Rc::new(handler));
        self
    }

    pub fn on_select_approval(
        mut self,
        handler: impl Fn(ApprovalMode, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_select_approval = Some(Rc::new(handler));
        self
    }

    pub fn on_pick_folder(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_pick_folder = Some(Rc::new(handler));
        self
    }

    pub fn on_close(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_close = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for SettingsModal {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_close_bg = self.on_close.clone();
        let on_close_btn = self.on_close;
        let on_cycle_prov = self.on_cycle_provider;
        let on_sel_app = self.on_select_approval;
        let on_pick = self.on_pick_folder;

        let modes = [
            ApprovalMode::Supervised,
            ApprovalMode::AutoAcceptEdits,
            ApprovalMode::Auto,
            ApprovalMode::FullAccess,
        ];

        div()
            .id("settings-modal-backdrop")
            .absolute()
            .inset_0()
            .bg(t.backdrop())
            .flex()
            .items_center()
            .justify_center()
            .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                if let Some(cb) = &on_close_bg {
                    cb(window, cx);
                }
            })
            .child(
                div()
                    .id("settings-modal-panel")
                    .w(px(480.0))
                    .rounded(t.radius_panel())
                    .border_1()
                    .border_color(t.border_strong())
                    .bg(t.surface())
                    .p(t.space_16())
                    .flex()
                    .flex_col()
                    .gap(t.space_16())
                    .on_mouse_down(MouseButton::Left, |_, _, cx| {
                        cx.stop_propagation();
                    })
                    .child(
                        div()
                            .w_full()
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_title())
                                    .font_weight(FontWeight::SEMIBOLD)
                                    .text_color(t.text_primary())
                                    .child("Settings"),
                            )
                            .child(
                                div()
                                    .id("settings-close-btn")
                                    .w(px(24.0))
                                    .h(px(24.0))
                                    .rounded(t.radius_control())
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .cursor_pointer()
                                    .flex()
                                    .items_center()
                                    .justify_center()
                                    .on_click(move |_, window, cx| {
                                        if let Some(cb) = &on_close_btn {
                                            cb(window, cx);
                                        }
                                    })
                                    .child(
                                        Icon::new(IconName::Close)
                                            .size(px(14.0))
                                            .text_color(t.text_secondary()),
                                    ),
                            ),
                    )
                    .child(
                        div()
                            .w_full()
                            .flex()
                            .flex_col()
                            .gap(t.space_8())
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_secondary())
                                    .child("Workspace directory"),
                            )
                            .child(
                                div()
                                    .w_full()
                                    .flex()
                                    .items_center()
                                    .justify_between()
                                    .gap(t.space_8())
                                    .px(t.space_12())
                                    .py(t.space_8())
                                    .rounded(t.radius_control())
                                    .border_1()
                                    .border_color(t.border())
                                    .bg(t.canvas())
                                    .child(
                                        div()
                                            .flex_1()
                                            .min_w_0()
                                            .font_family(t.font_mono.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_secondary())
                                            .truncate()
                                            .child(self.cwd),
                                    )
                                    .child(
                                        div()
                                            .id("settings-pick-folder")
                                            .px(t.space_8())
                                            .py(px(3.0))
                                            .rounded(t.radius_control())
                                            .bg(t.surface_raised())
                                            .hover(|s| s.bg(t.surface_hover()))
                                            .cursor_pointer()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_primary())
                                            .on_click(move |_, window, cx| {
                                                if let Some(cb) = &on_pick {
                                                    cb(window, cx);
                                                }
                                            })
                                            .child("Change..."),
                                    ),
                            ),
                    )
                    .child(
                        div()
                            .w_full()
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_body())
                                    .text_color(t.text_primary())
                                    .child("ACP Provider"),
                            )
                            .child(
                                div()
                                    .id("settings-provider-btn")
                                    .px(t.space_12())
                                    .py(px(5.0))
                                    .rounded(t.radius_control())
                                    .border_1()
                                    .border_color(t.border_strong())
                                    .bg(t.surface_raised())
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .cursor_pointer()
                                    .font_family(t.font_mono.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_primary())
                                    .on_click(move |_, window, cx| {
                                        if let Some(cb) = &on_cycle_prov {
                                            cb(window, cx);
                                        }
                                    })
                                    .child(self.provider),
                            ),
                    )
                    .child(
                        div()
                            .w_full()
                            .flex()
                            .flex_col()
                            .gap(t.space_8())
                            .child(
                                div()
                                    .w_full()
                                    .flex()
                                    .items_center()
                                    .justify_between()
                                    .child(
                                        div()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_secondary())
                                            .child("Approval mode"),
                                    )
                                    .child(
                                        div()
                                            .font_family(t.font_mono.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_tertiary())
                                            .child(format!("{} session rules", self.rule_count)),
                                    ),
                            )
                            .child(
                                div()
                                    .w_full()
                                    .flex()
                                    .flex_wrap()
                                    .gap(t.space_8())
                                    .children(modes.into_iter().map(|mode| {
                                        let active = self.approval_mode == mode;
                                        let cb = on_sel_app.clone();
                                        let label = approval_mode_label(mode);
                                        div()
                                            .id(SharedString::from(format!(
                                                "settings-mode-{label}"
                                            )))
                                            .px(t.space_12())
                                            .py(px(5.0))
                                            .rounded(t.radius_control())
                                            .border_1()
                                            .border_color(if active {
                                                t.accent()
                                            } else {
                                                t.border()
                                            })
                                            .bg(if active {
                                                t.surface_raised()
                                            } else {
                                                t.canvas()
                                            })
                                            .hover(|s| s.bg(t.surface_hover()))
                                            .cursor_pointer()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(if active {
                                                t.text_primary()
                                            } else {
                                                t.text_secondary()
                                            })
                                            .on_click(move |_, window, cx| {
                                                if let Some(handler) = &cb {
                                                    handler(mode, window, cx);
                                                }
                                            })
                                            .child(label)
                                    })),
                            ),
                    ),
            )
    }
}
