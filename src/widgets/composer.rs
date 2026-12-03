use crate::model::{AgentMode, BackendStatus};
use crate::theme::Theme;
use gpui_kit::component::input::{Textarea, TextareaState};
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, ParentElement, RenderOnce,
    SharedString, StatefulInteractiveElement, Styled, Window, div, prelude::FluentBuilder as _, px,
};
use std::rc::Rc;

#[derive(Clone, Debug)]
pub struct ComposerSuggestion {
    pub label: String,
    pub detail: String,
    pub insert_text: String,
}

#[derive(IntoElement)]
pub struct Composer {
    textarea: Entity<TextareaState>,
    char_count: usize,
    chips: Vec<String>,
    mode: AgentMode,
    model: SharedString,
    approval_mode: SharedString,
    backend_status: BackendStatus,
    focused: bool,
    is_streaming: bool,
    suggestions: Vec<ComposerSuggestion>,
    selected_suggestion: usize,
    on_send: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_stop: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_attach: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_remove_chip: Option<Rc<dyn Fn(String, &mut Window, &mut App)>>,
    on_toggle_mode: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_cycle_approval: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_cycle_model: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_retry_backend: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_apply_suggestion: Option<Rc<dyn Fn(usize, &mut Window, &mut App)>>,
}

impl Composer {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        textarea: Entity<TextareaState>,
        char_count: usize,
        chips: Vec<String>,
        mode: AgentMode,
        model: impl Into<SharedString>,
        approval_mode: impl Into<SharedString>,
        backend_status: BackendStatus,
        focused: bool,
        is_streaming: bool,
        suggestions: Vec<ComposerSuggestion>,
        selected_suggestion: usize,
    ) -> Self {
        Self {
            textarea,
            char_count,
            chips,
            mode,
            model: model.into(),
            approval_mode: approval_mode.into(),
            backend_status,
            focused,
            is_streaming,
            suggestions,
            selected_suggestion,
            on_send: None,
            on_stop: None,
            on_attach: None,
            on_remove_chip: None,
            on_toggle_mode: None,
            on_cycle_approval: None,
            on_cycle_model: None,
            on_retry_backend: None,
            on_apply_suggestion: None,
        }
    }

    pub fn on_send(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_send = Some(Rc::new(handler));
        self
    }

    pub fn on_stop(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_stop = Some(Rc::new(handler));
        self
    }

    pub fn on_attach(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_attach = Some(Rc::new(handler));
        self
    }

    pub fn on_remove_chip(
        mut self,
        handler: impl Fn(String, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_remove_chip = Some(Rc::new(handler));
        self
    }

    pub fn on_toggle_mode(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_toggle_mode = Some(Rc::new(handler));
        self
    }

    pub fn on_cycle_approval(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_cycle_approval = Some(Rc::new(handler));
        self
    }

    pub fn on_cycle_model(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_cycle_model = Some(Rc::new(handler));
        self
    }

    pub fn on_retry_backend(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_retry_backend = Some(Rc::new(handler));
        self
    }

    pub fn on_apply_suggestion(
        mut self,
        handler: impl Fn(usize, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_apply_suggestion = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for Composer {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let can_send = self.char_count > 0;
        let on_send = self.on_send;
        let on_stop = self.on_stop;
        let on_attach = self.on_attach;
        let on_remove_chip = self.on_remove_chip;
        let on_toggle_mode = self.on_toggle_mode;
        let on_cycle_approval = self.on_cycle_approval;
        let on_cycle_model = self.on_cycle_model;
        let on_retry = self.on_retry_backend;
        let on_apply = self.on_apply_suggestion;

        div()
            .w_full()
            .flex_shrink_0()
            .px(t.space_24())
            .pb(t.space_16())
            .pt(t.space_4())
            .flex()
            .flex_col()
            .items_center()
            .gap(t.space_8())
            .when_some(
                match self.backend_status {
                    BackendStatus::Disconnected { reason } => Some(reason),
                    BackendStatus::Connected => None,
                },
                |this, reason| {
                    this.child(
                        div()
                            .w_full()
                            .max_w(px(740.0))
                            .px(t.space_12())
                            .py(t.space_8())
                            .rounded(t.radius_control())
                            .border_1()
                            .border_color(t.danger())
                            .bg(t.diff_del_bg())
                            .flex()
                            .items_center()
                            .justify_between()
                            .gap(t.space_12())
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap(t.space_8())
                                    .min_w_0()
                                    .flex_1()
                                    .child(
                                        div()
                                            .w(px(6.0))
                                            .h(px(6.0))
                                            .rounded_full()
                                            .flex_shrink_0()
                                            .bg(t.danger()),
                                    )
                                    .child(
                                        div()
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.diff_del_fg())
                                            .truncate()
                                            .child(format!("Backend disconnected: {reason}")),
                                    ),
                            )
                            .child(
                                div()
                                    .id("composer-retry-backend")
                                    .px(t.space_8())
                                    .py(t.space_4())
                                    .rounded(t.radius_control())
                                    .border_1()
                                    .border_color(t.danger())
                                    .bg(t.surface())
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .cursor_pointer()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_caption())
                                    .font_weight(FontWeight::MEDIUM)
                                    .text_color(t.text_primary())
                                    .on_click(move |_, window, cx| {
                                        if let Some(cb) = &on_retry {
                                            cb(window, cx);
                                        }
                                    })
                                    .child("Retry"),
                            ),
                    )
                },
            )
            .when(!self.suggestions.is_empty(), |this| {
                this.child(
                    div()
                        .w_full()
                        .max_w(px(740.0))
                        .rounded(t.radius_panel())
                        .border_1()
                        .border_color(t.border_strong())
                        .bg(t.surface())
                        .py(t.space_4())
                        .flex()
                        .flex_col()
                        .children(self.suggestions.into_iter().enumerate().map(|(idx, item)| {
                            let selected = idx == self.selected_suggestion;
                            let cb = on_apply.clone();
                            div()
                                .id(SharedString::from(format!("composer-suggest-{idx}")))
                                .w_full()
                                .h(px(30.0))
                                .px(t.space_12())
                                .flex()
                                .items_center()
                                .justify_between()
                                .gap(t.space_12())
                                .cursor_pointer()
                                .when(selected, |s| s.bg(t.surface_raised()))
                                .hover(|s| s.bg(t.surface_hover()))
                                .on_click(move |_, window, cx| {
                                    if let Some(handler) = &cb {
                                        handler(idx, window, cx);
                                    }
                                })
                                .child(
                                    div()
                                        .font_family(t.font_mono.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_primary())
                                        .truncate()
                                        .child(item.label),
                                )
                                .child(
                                    div()
                                        .font_family(t.font_ui.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_tertiary())
                                        .truncate()
                                        .child(item.detail),
                                )
                        })),
                )
            })
            .child(
                div()
                    .w_full()
                    .max_w(px(740.0))
                    .rounded(t.radius_bubble())
                    .border_1()
                    .border_color(if self.focused {
                        t.border_strong()
                    } else {
                        t.border()
                    })
                    .bg(t.surface())
                    .flex()
                    .flex_col()
                    .when(!self.chips.is_empty(), |this| {
                        this.child(
                            div()
                                .w_full()
                                .px(t.space_12())
                                .pt(t.space_8())
                                .flex()
                                .flex_wrap()
                                .gap(t.space_4())
                                .children(self.chips.into_iter().map(|chip| {
                                    let chip_id = chip.clone();
                                    let chip_rm = chip.clone();
                                    let on_rm = on_remove_chip.clone();
                                    div()
                                        .id(SharedString::from(format!("chip-{chip_id}")))
                                        .px(t.space_8())
                                        .py(px(2.0))
                                        .rounded(t.radius_control())
                                        .bg(t.surface_raised())
                                        .hover(|s| s.bg(t.surface_hover()))
                                        .cursor_pointer()
                                        .font_family(t.font_mono.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_secondary())
                                        .on_click(move |_, window, cx| {
                                            if let Some(cb) = &on_rm {
                                                cb(chip_rm.clone(), window, cx);
                                            }
                                        })
                                        .child(format!("{chip} ×"))
                                })),
                        )
                    })
                    .child(
                        div()
                            .w_full()
                            .min_h(px(40.0))
                            .max_h(px(200.0))
                            .px(t.space_12())
                            .pt(t.space_8())
                            .child(
                                Textarea::new(&self.textarea)
                                    .appearance(false)
                                    .bordered(false),
                            ),
                    )
                    .child(
                        div()
                            .w_full()
                            .px(t.space_8())
                            .py(t.space_8())
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap(t.space_4())
                                    .child(
                                        div()
                                            .id("composer-attach-btn")
                                            .w(px(26.0))
                                            .h(px(26.0))
                                            .rounded(t.radius_control())
                                            .hover(|s| s.bg(t.surface_hover()))
                                            .cursor_pointer()
                                            .flex()
                                            .items_center()
                                            .justify_center()
                                            .on_click(move |_, window, cx| {
                                                if let Some(cb) = &on_attach {
                                                    cb(window, cx);
                                                }
                                            })
                                            .child(
                                                Icon::new(IconName::Plus)
                                                    .size(px(14.0))
                                                    .text_color(t.text_secondary()),
                                            ),
                                    )
                                    .child(
                                        div()
                                            .id("composer-agent-mode-pill")
                                            .px(t.space_8())
                                            .py(px(4.0))
                                            .rounded(t.radius_control())
                                            .hover(|s| s.bg(t.surface_hover()))
                                            .cursor_pointer()
                                            .flex()
                                            .items_center()
                                            .gap(t.space_4())
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(match self.mode {
                                                AgentMode::Plan => t.warning(),
                                                AgentMode::Build => t.text_secondary(),
                                            })
                                            .on_click(move |_, window, cx| {
                                                if let Some(cb) = &on_toggle_mode {
                                                    cb(window, cx);
                                                }
                                            })
                                            .child(match self.mode {
                                                AgentMode::Plan => "Plan",
                                                AgentMode::Build => "Build",
                                            })
                                            .child(
                                                Icon::new(IconName::ChevronDown)
                                                    .size(px(11.0))
                                                    .text_color(t.text_tertiary()),
                                            ),
                                    )
                                    .child(
                                        div()
                                            .id("composer-model-pill")
                                            .px(t.space_8())
                                            .py(px(4.0))
                                            .rounded(t.radius_control())
                                            .hover(|s| s.bg(t.surface_hover()))
                                            .cursor_pointer()
                                            .flex()
                                            .items_center()
                                            .gap(t.space_4())
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_secondary())
                                            .on_click(move |_, window, cx| {
                                                if let Some(cb) = &on_cycle_model {
                                                    cb(window, cx);
                                                }
                                            })
                                            .child(self.model)
                                            .child(
                                                Icon::new(IconName::ChevronDown)
                                                    .size(px(11.0))
                                                    .text_color(t.text_tertiary()),
                                            ),
                                    )
                                    .child(
                                        div()
                                            .id("composer-approval-pill")
                                            .px(t.space_8())
                                            .py(px(4.0))
                                            .rounded(t.radius_control())
                                            .hover(|s| s.bg(t.surface_hover()))
                                            .cursor_pointer()
                                            .flex()
                                            .items_center()
                                            .gap(t.space_4())
                                            .font_family(t.font_ui.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_secondary())
                                            .on_click(move |_, window, cx| {
                                                if let Some(cb) = &on_cycle_approval {
                                                    cb(window, cx);
                                                }
                                            })
                                            .child(self.approval_mode)
                                            .child(
                                                Icon::new(IconName::ChevronDown)
                                                    .size(px(11.0))
                                                    .text_color(t.text_tertiary()),
                                            ),
                                    ),
                            )
                            .child(
                                div()
                                    .flex()
                                    .items_center()
                                    .gap(t.space_8())
                                    .when(self.char_count > 4000, |this| {
                                        this.child(
                                            div()
                                                .font_family(t.font_mono.clone())
                                                .text_size(t.text_caption())
                                                .text_color(t.text_tertiary())
                                                .child(format!("{}", self.char_count)),
                                        )
                                    })
                                    .when(self.is_streaming, |this| {
                                        this.child(
                                            div()
                                                .id("composer-stop-btn")
                                                .w(px(28.0))
                                                .h(px(28.0))
                                                .rounded(t.radius_control())
                                                .bg(t.surface_raised())
                                                .hover(|s| s.bg(t.surface_hover()))
                                                .cursor_pointer()
                                                .flex()
                                                .items_center()
                                                .justify_center()
                                                .on_click(move |_, window, cx| {
                                                    if let Some(cb) = &on_stop {
                                                        cb(window, cx);
                                                    }
                                                })
                                                .child(
                                                    Icon::new(IconName::Square)
                                                        .size(px(12.0))
                                                        .text_color(t.danger()),
                                                ),
                                        )
                                    })
                                    .when(!self.is_streaming, |this| {
                                        this.child(
                                            div()
                                                .id("composer-send-btn")
                                                .w(px(28.0))
                                                .h(px(28.0))
                                                .rounded(t.radius_control())
                                                .flex()
                                                .items_center()
                                                .justify_center()
                                                .bg(if can_send {
                                                    t.accent()
                                                } else {
                                                    t.surface_raised()
                                                })
                                                .when(can_send, |this| {
                                                    this.cursor_pointer()
                                                        .hover(|s| s.opacity(0.9))
                                                        .on_click(move |_, window, cx| {
                                                            if let Some(cb) = &on_send {
                                                                cb(window, cx);
                                                            }
                                                        })
                                                })
                                                .child(
                                                    Icon::new(IconName::ArrowUp)
                                                        .size(px(14.0))
                                                        .text_color(if can_send {
                                                            t.accent_ink()
                                                        } else {
                                                            t.text_tertiary()
                                                        }),
                                                ),
                                        )
                                    }),
                            ),
                    ),
            )
    }
}
