use crate::model::{AgentMode, BackendStatus, StreamEntry, ThreadRow, format_tokens};
use crate::theme::Theme;
use crate::widgets::{
    Composer, ComposerSuggestion, EmptyState, MessageBlock, PermissionCard, ThinkingIndicator,
    ToolCallBlock,
};
use alkaloid_rt::permission::PermissionDecision;
use gpui_kit::component::input::TextareaState;
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::component::{Icon, IconName};
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement,
    RenderOnce, ScrollHandle, SharedString, StatefulInteractiveElement, Styled, Window, div,
    prelude::FluentBuilder as _, px,
};
use std::rc::Rc;

#[derive(IntoElement)]
pub struct ConversationStream {
    thread: Option<ThreadRow>,
    entries: Vec<StreamEntry>,
    is_thinking: bool,
    thinking_phase: usize,
    pulse_high: bool,
    backend_status: BackendStatus,
    scroll_handle: ScrollHandle,
    textarea: Entity<TextareaState>,
    composer_char_count: usize,
    composer_chips: Vec<String>,
    agent_mode: AgentMode,
    approval_mode: SharedString,
    composer_focused: bool,
    right_panel_open: bool,
    suggestions: Vec<ComposerSuggestion>,
    selected_suggestion: usize,
    on_toggle_tool: Option<Rc<dyn Fn(String, &mut Window, &mut App)>>,
    on_permission_decide: Option<Rc<dyn Fn(String, PermissionDecision, &mut Window, &mut App)>>,
    on_send: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_stop: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_attach: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_remove_chip: Option<Rc<dyn Fn(String, &mut Window, &mut App)>>,
    on_toggle_mode: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_cycle_approval: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_cycle_model: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_retry_backend: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_apply_suggestion: Option<Rc<dyn Fn(usize, &mut Window, &mut App)>>,
    on_quick_prompt: Option<Rc<dyn Fn(String, &mut Window, &mut App)>>,
    on_new_thread: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_toggle_right_panel: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_focus_pane: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl ConversationStream {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        thread: Option<ThreadRow>,
        entries: Vec<StreamEntry>,
        is_thinking: bool,
        thinking_phase: usize,
        pulse_high: bool,
        backend_status: BackendStatus,
        scroll_handle: ScrollHandle,
        textarea: Entity<TextareaState>,
        composer_char_count: usize,
        composer_chips: Vec<String>,
        agent_mode: AgentMode,
        approval_mode: impl Into<SharedString>,
        composer_focused: bool,
        right_panel_open: bool,
        suggestions: Vec<ComposerSuggestion>,
        selected_suggestion: usize,
    ) -> Self {
        Self {
            thread,
            entries,
            is_thinking,
            thinking_phase,
            pulse_high,
            backend_status,
            scroll_handle,
            textarea,
            composer_char_count,
            composer_chips,
            agent_mode,
            approval_mode: approval_mode.into(),
            composer_focused,
            right_panel_open,
            suggestions,
            selected_suggestion,
            on_toggle_tool: None,
            on_permission_decide: None,
            on_send: None,
            on_stop: None,
            on_attach: None,
            on_remove_chip: None,
            on_toggle_mode: None,
            on_cycle_approval: None,
            on_cycle_model: None,
            on_retry_backend: None,
            on_apply_suggestion: None,
            on_quick_prompt: None,
            on_new_thread: None,
            on_toggle_right_panel: None,
            on_focus_pane: None,
        }
    }

    pub fn on_toggle_tool(
        mut self,
        handler: impl Fn(String, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_toggle_tool = Some(Rc::new(handler));
        self
    }

    pub fn on_permission_decide(
        mut self,
        handler: impl Fn(String, PermissionDecision, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_permission_decide = Some(Rc::new(handler));
        self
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

    pub fn on_quick_prompt(
        mut self,
        handler: impl Fn(String, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_quick_prompt = Some(Rc::new(handler));
        self
    }

    pub fn on_new_thread(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_new_thread = Some(Rc::new(handler));
        self
    }

    pub fn on_toggle_right_panel(
        mut self,
        handler: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_toggle_right_panel = Some(Rc::new(handler));
        self
    }

    pub fn on_focus_pane(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_focus_pane = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for ConversationStream {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_focus = self.on_focus_pane;

        let Some(thread) = self.thread else {
            let mut empty = EmptyState::new();
            if let Some(cb) = self.on_new_thread {
                empty = empty.on_new_thread(move |window, cx| cb(window, cx));
            }
            return div()
                .flex_1()
                .min_w_0()
                .h_full()
                .child(empty)
                .into_any_element();
        };

        let on_toggle_tool = self.on_toggle_tool;
        let on_permission_decide = self.on_permission_decide;
        let on_toggle_panel = self.on_toggle_right_panel;
        let on_quick = self.on_quick_prompt;

        let mut composer = Composer::new(
            self.textarea,
            self.composer_char_count,
            self.composer_chips,
            self.agent_mode,
            thread.model.clone(),
            self.approval_mode,
            self.backend_status,
            self.composer_focused,
            self.is_thinking,
            self.suggestions,
            self.selected_suggestion,
        );
        if let Some(cb) = self.on_send {
            composer = composer.on_send(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_stop {
            composer = composer.on_stop(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_attach {
            composer = composer.on_attach(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_remove_chip {
            composer = composer.on_remove_chip(move |chip, window, cx| cb(chip, window, cx));
        }
        if let Some(cb) = self.on_toggle_mode {
            composer = composer.on_toggle_mode(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_cycle_approval {
            composer = composer.on_cycle_approval(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_cycle_model {
            composer = composer.on_cycle_model(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_retry_backend {
            composer = composer.on_retry_backend(move |window, cx| cb(window, cx));
        }
        if let Some(cb) = self.on_apply_suggestion {
            composer = composer.on_apply_suggestion(move |idx, window, cx| cb(idx, window, cx));
        }

        let repo_name = thread.repo.clone();
        let branch_name = thread.branch.clone();
        let quick_actions = [
            ("Run cargo check", "/run cargo check"),
            ("Inspect workspace", "/run dir"),
            ("Switch to Plan mode", "/plan"),
        ];

        div()
            .id("conversation-main-pane")
            .flex_1()
            .min_w_0()
            .h_full()
            .flex()
            .flex_col()
            .bg(t.canvas())
            .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                if let Some(cb) = &on_focus {
                    cb(window, cx);
                }
            })
            .child(
                div()
                    .w_full()
                    .h(t.header_height())
                    .flex_shrink_0()
                    .px(t.space_16())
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
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_body())
                                    .text_color(t.text_secondary())
                                    .child(thread.repo),
                            )
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_body())
                                    .text_color(t.text_tertiary())
                                    .child("/"),
                            )
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_body())
                                    .font_weight(FontWeight::MEDIUM)
                                    .text_color(t.text_primary())
                                    .truncate()
                                    .child(thread.title),
                            ),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_12())
                            .flex_shrink_0()
                            .child(
                                div()
                                    .font_family(t.font_mono.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_tertiary())
                                    .child(format_tokens(thread.token_count)),
                            )
                            .child(
                                div()
                                    .id("header-toggle-right-panel")
                                    .w(px(28.0))
                                    .h(px(28.0))
                                    .rounded(t.radius_control())
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .cursor_pointer()
                                    .flex()
                                    .items_center()
                                    .justify_center()
                                    .on_click(move |_, window, cx| {
                                        if let Some(cb) = &on_toggle_panel {
                                            cb(window, cx);
                                        }
                                    })
                                    .child(
                                        Icon::new(if self.right_panel_open {
                                            IconName::PanelRightClose
                                        } else {
                                            IconName::PanelRightOpen
                                        })
                                        .size(px(15.0))
                                        .text_color(t.text_secondary()),
                                    ),
                            ),
                    ),
            )
            .child(
                div()
                    .id("conversation-stream-scroll")
                    .track_scroll(&self.scroll_handle)
                    .flex_1()
                    .min_h_0()
                    .w_full()
                    .overflow_y_scrollbar()
                    .px(t.space_24())
                    .py(t.space_16())
                    .flex()
                    .flex_col()
                    .items_center()
                    .child(
                        div()
                            .w_full()
                            .max_w(px(740.0))
                            .flex_1()
                            .flex()
                            .flex_col()
                            .gap(t.space_16())
                            .when(self.entries.is_empty() && !self.is_thinking, |this| {
                                this.justify_center().items_center().child(
                                    div()
                                        .flex()
                                        .flex_col()
                                        .items_center()
                                        .gap(t.space_12())
                                        .child(
                                            div()
                                                .font_family(t.font_ui.clone())
                                                .text_size(t.text_hero())
                                                .font_weight(FontWeight::SEMIBOLD)
                                                .text_color(t.text_primary())
                                                .child(repo_name),
                                        )
                                        .child(
                                            div()
                                                .font_family(t.font_mono.clone())
                                                .text_size(t.text_caption())
                                                .text_color(t.text_tertiary())
                                                .child(branch_name),
                                        )
                                        .child(
                                            div()
                                                .pt(t.space_8())
                                                .flex()
                                                .items_center()
                                                .gap(t.space_8())
                                                .children(quick_actions.into_iter().map(
                                                    |(label, cmd)| {
                                                        let cb = on_quick.clone();
                                                        let cmd_owned = cmd.to_owned();
                                                        div()
                                                            .id(SharedString::from(format!(
                                                                "quick-chip-{label}"
                                                            )))
                                                            .px(t.space_12())
                                                            .py(px(6.0))
                                                            .rounded(t.radius_control())
                                                            .border_1()
                                                            .border_color(t.border())
                                                            .bg(t.surface())
                                                            .hover(|s| s.bg(t.surface_hover()))
                                                            .cursor_pointer()
                                                            .font_family(t.font_ui.clone())
                                                            .text_size(t.text_caption())
                                                            .text_color(t.text_secondary())
                                                            .on_click(move |_, window, cx| {
                                                                if let Some(handler) = &cb {
                                                                    handler(
                                                                        cmd_owned.clone(),
                                                                        window,
                                                                        cx,
                                                                    );
                                                                }
                                                            })
                                                            .child(label)
                                                    },
                                                )),
                                        ),
                                )
                            })
                            .children(self.entries.into_iter().map(|entry| match entry {
                                StreamEntry::Message(msg) => {
                                    MessageBlock::new(msg).into_any_element()
                                }
                                StreamEntry::ToolCall(item) => {
                                    let mut block = ToolCallBlock::new(item, self.pulse_high);
                                    if let Some(cb) = &on_toggle_tool {
                                        let cb = cb.clone();
                                        block = block.on_toggle(move |id, window, cx| {
                                            cb(id, window, cx)
                                        });
                                    }
                                    block.into_any_element()
                                }
                                StreamEntry::Permission(perm) => {
                                    let mut card = PermissionCard::new(perm);
                                    if let Some(cb) = &on_permission_decide {
                                        let cb = cb.clone();
                                        card = card.on_decide(move |id, decision, window, cx| {
                                            cb(id, decision, window, cx)
                                        });
                                    }
                                    card.into_any_element()
                                }
                            }))
                            .when(self.is_thinking, |this| {
                                this.child(ThinkingIndicator::new(self.thinking_phase))
                            }),
                    ),
            )
            .child(composer)
            .into_any_element()
    }
}
