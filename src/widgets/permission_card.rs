use crate::model::PendingPermission;
use crate::theme::Theme;
use alkaloid_rt::permission::PermissionDecision;
use gpui_kit::{
    App, FontWeight, InteractiveElement, IntoElement, ParentElement, RenderOnce, SharedString,
    StatefulInteractiveElement, Styled, Window, div, prelude::FluentBuilder as _, px, relative,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct PermissionCard {
    permission: PendingPermission,
    on_decide: Option<Rc<dyn Fn(String, PermissionDecision, &mut Window, &mut App)>>,
}

impl PermissionCard {
    pub fn new(permission: PendingPermission) -> Self {
        Self {
            permission,
            on_decide: None,
        }
    }

    pub fn on_decide(
        mut self,
        handler: impl Fn(String, PermissionDecision, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_decide = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for PermissionCard {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let req = &self.permission.request;

        let target = req
            .raw_command
            .as_deref()
            .or(req.path.as_deref())
            .or(req.url.as_deref())
            .unwrap_or("(no target)");

        let request_line = format!("{}  {}", req.tool_name, target);

        let id_once = self.permission.id.clone();
        let id_always = self.permission.id.clone();
        let id_deny = self.permission.id.clone();
        let cb_once = self.on_decide.clone();
        let cb_always = self.on_decide.clone();
        let cb_deny = self.on_decide;

        div()
            .w_full()
            .rounded(t.radius_panel())
            .border_1()
            .border_color(t.border_strong())
            .bg(t.surface())
            .p(t.space_12())
            .flex()
            .flex_col()
            .gap(t.space_8())
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_8())
                            .when(self.permission.decision.is_none(), |this| {
                                this.child(
                                    div()
                                        .w(px(6.0))
                                        .h(px(6.0))
                                        .rounded_full()
                                        .bg(t.warning()),
                                )
                            })
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_body())
                                    .font_weight(FontWeight::MEDIUM)
                                    .line_height(relative(1.3))
                                    .text_color(t.text_primary())
                                    .child("Permission required"),
                            ),
                    )
                    .child(
                        div()
                            .font_family(t.font_mono.clone())
                            .text_size(t.text_caption())
                            .text_color(match self.permission.decision {
                                None => t.warning(),
                                Some(PermissionDecision::AllowOnce)
                                | Some(PermissionDecision::AllowAlways) => t.success(),
                                Some(PermissionDecision::Deny) => t.danger(),
                                Some(PermissionDecision::Ask) => t.warning(),
                            })
                            .child(match self.permission.decision {
                                None => "pending",
                                Some(PermissionDecision::AllowOnce) => "allowed once",
                                Some(PermissionDecision::AllowAlways) => "always allowed",
                                Some(PermissionDecision::Deny) => "denied",
                                Some(PermissionDecision::Ask) => "ask",
                            }),
                    ),
            )
            .child(
                div()
                    .w_full()
                    .px(t.space_8())
                    .py(px(6.0))
                    .rounded(t.radius_control())
                    .bg(t.canvas())
                    .font_family(t.font_mono.clone())
                    .text_size(t.text_caption())
                    .text_color(t.text_secondary())
                    .child(request_line),
            )
            .when(self.permission.decision.is_none(), |this| {
                this.child(
                    div()
                        .flex()
                        .items_center()
                        .gap(t.space_8())
                        .child(
                            div()
                                .id(SharedString::from(format!(
                                    "perm-allow-once-{}",
                                    self.permission.id
                                )))
                                .px(t.space_12())
                                .py(px(5.0))
                                .rounded(t.radius_control())
                                .bg(t.accent())
                                .hover(|s| s.opacity(0.9))
                                .cursor_pointer()
                                .font_family(t.font_ui.clone())
                                .text_size(t.text_caption())
                                .font_weight(FontWeight::MEDIUM)
                                .text_color(t.accent_ink())
                                .on_click(move |_, window, cx| {
                                    if let Some(cb) = &cb_once {
                                        cb(
                                            id_once.clone(),
                                            PermissionDecision::AllowOnce,
                                            window,
                                            cx,
                                        );
                                    }
                                })
                                .child("Allow once"),
                        )
                        .child(
                            div()
                                .id(SharedString::from(format!(
                                    "perm-allow-always-{}",
                                    self.permission.id
                                )))
                                .px(t.space_12())
                                .py(px(5.0))
                                .rounded(t.radius_control())
                                .bg(t.surface_raised())
                                .hover(|s| s.bg(t.surface_hover()))
                                .cursor_pointer()
                                .font_family(t.font_ui.clone())
                                .text_size(t.text_caption())
                                .text_color(t.text_primary())
                                .on_click(move |_, window, cx| {
                                    if let Some(cb) = &cb_always {
                                        cb(
                                            id_always.clone(),
                                            PermissionDecision::AllowAlways,
                                            window,
                                            cx,
                                        );
                                    }
                                })
                                .child("Always allow"),
                        )
                        .child(
                            div()
                                .id(SharedString::from(format!(
                                    "perm-deny-{}",
                                    self.permission.id
                                )))
                                .px(t.space_12())
                                .py(px(5.0))
                                .rounded(t.radius_control())
                                .hover(|s| s.bg(t.surface_hover()))
                                .cursor_pointer()
                                .font_family(t.font_ui.clone())
                                .text_size(t.text_caption())
                                .text_color(t.danger())
                                .on_click(move |_, window, cx| {
                                    if let Some(cb) = &cb_deny {
                                        cb(id_deny.clone(), PermissionDecision::Deny, window, cx);
                                    }
                                })
                                .child("Deny"),
                        ),
                )
            })
    }
}
