use crate::model::{DiffHunk, GooseExtItem, RightTab, SubagentItem, TerminalLine};
use crate::theme::Theme;
use crate::views::diff_panel::{ActiveCommentTarget, DiffPanel};
use crate::views::terminal_pane::TerminalPane;
use gpui_kit::component::input::InputState;
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement,
    RenderOnce, ScrollHandle, SharedString, StatefulInteractiveElement, Styled, Window, div,
    prelude::FluentBuilder as _, px, relative,
};
use std::rc::Rc;

#[derive(Clone, Debug)]
pub struct WorkspaceSummary {
    pub repo: String,
    pub branch: String,
    pub cwd: String,
    pub provider: String,
}

#[derive(IntoElement)]
pub struct RightPanel {
    active_tab: RightTab,
    workspace: WorkspaceSummary,
    subagents: Vec<SubagentItem>,
    goose_extensions: Vec<GooseExtItem>,
    diff_hunks: Vec<DiffHunk>,
    terminal_lines: Vec<TerminalLine>,
    terminal_input: Entity<InputState>,
    terminal_scroll: ScrollHandle,
    active_comment: Option<ActiveCommentTarget>,
    comment_input: Option<Entity<InputState>>,
    pulse_high: bool,
    on_select_tab: Option<Rc<dyn Fn(RightTab, &mut Window, &mut App)>>,
    on_toggle_extension: Option<Rc<dyn Fn(String, &mut Window, &mut App)>>,
    on_cycle_provider: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_open_comment: Option<Rc<dyn Fn(ActiveCommentTarget, &mut Window, &mut App)>>,
    on_submit_comment: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_cancel_comment: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_attach_comments: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_refresh_diff: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_stage_all: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_interrupt_terminal: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_focus_pane: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl RightPanel {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        active_tab: RightTab,
        workspace: WorkspaceSummary,
        subagents: Vec<SubagentItem>,
        goose_extensions: Vec<GooseExtItem>,
        diff_hunks: Vec<DiffHunk>,
        terminal_lines: Vec<TerminalLine>,
        terminal_input: Entity<InputState>,
        terminal_scroll: ScrollHandle,
        active_comment: Option<ActiveCommentTarget>,
        comment_input: Option<Entity<InputState>>,
        pulse_high: bool,
    ) -> Self {
        Self {
            active_tab,
            workspace,
            subagents,
            goose_extensions,
            diff_hunks,
            terminal_lines,
            terminal_input,
            terminal_scroll,
            active_comment,
            comment_input,
            pulse_high,
            on_select_tab: None,
            on_toggle_extension: None,
            on_cycle_provider: None,
            on_open_comment: None,
            on_submit_comment: None,
            on_cancel_comment: None,
            on_attach_comments: None,
            on_refresh_diff: None,
            on_stage_all: None,
            on_interrupt_terminal: None,
            on_focus_pane: None,
        }
    }

    pub fn on_select_tab(
        mut self,
        handler: impl Fn(RightTab, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_select_tab = Some(Rc::new(handler));
        self
    }

    pub fn on_toggle_extension(
        mut self,
        handler: impl Fn(String, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_toggle_extension = Some(Rc::new(handler));
        self
    }

    pub fn on_cycle_provider(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_cycle_provider = Some(Rc::new(handler));
        self
    }

    pub fn on_open_comment(
        mut self,
        handler: impl Fn(ActiveCommentTarget, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_open_comment = Some(Rc::new(handler));
        self
    }

    pub fn on_submit_comment(
        mut self,
        handler: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_submit_comment = Some(Rc::new(handler));
        self
    }

    pub fn on_cancel_comment(
        mut self,
        handler: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_cancel_comment = Some(Rc::new(handler));
        self
    }

    pub fn on_attach_comments(
        mut self,
        handler: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_attach_comments = Some(Rc::new(handler));
        self
    }

    pub fn on_refresh_diff(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_refresh_diff = Some(Rc::new(handler));
        self
    }

    pub fn on_stage_all(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_stage_all = Some(Rc::new(handler));
        self
    }

    pub fn on_interrupt_terminal(
        mut self,
        handler: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_interrupt_terminal = Some(Rc::new(handler));
        self
    }

    pub fn on_focus_pane(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_focus_pane = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for RightPanel {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_select_tab = self.on_select_tab;
        let on_focus = self.on_focus_pane;
        let on_toggle_ext = self.on_toggle_extension;
        let on_cycle_provider = self.on_cycle_provider;

        let enabled_ext_count = self.goose_extensions.iter().filter(|e| e.enabled).count();
        let enabled_tool_count: usize = self
            .goose_extensions
            .iter()
            .filter(|e| e.enabled)
            .map(|e| e.tool_count)
            .sum();

        let tabs: [(RightTab, &'static str); 3] = [
            (RightTab::Tools, "WORKSPACE"),
            (RightTab::Diff, "DIFF"),
            (RightTab::Terminal, "TERMINAL"),
        ];

        let is_goose = self.workspace.provider == "Goose";
        let has_subagents = !self.subagents.is_empty();

        let content = match self.active_tab {
            RightTab::Tools => div()
                .id("right-panel-tools-scroll")
                .size_full()
                .overflow_y_scrollbar()
                .bg(t.sidebar())
                .p(t.space_12())
                .flex()
                .flex_col()
                .gap(t.space_12())
                .child(
                    div()
                        .w_full()
                        .rounded(t.radius_panel())
                        .border_1()
                        .border_color(t.border())
                        .bg(t.surface())
                        .p(t.space_12())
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
                                        .text_size(t.text_body())
                                        .font_weight(FontWeight::MEDIUM)
                                        .text_color(t.text_primary())
                                        .child(self.workspace.repo),
                                )
                                .child(
                                    div()
                                        .id("workspace-provider-toggle")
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
                                            if let Some(cb) = &on_cycle_provider {
                                                cb(window, cx);
                                            }
                                        })
                                        .child(self.workspace.provider),
                                ),
                        )
                        .child(
                            div()
                                .font_family(t.font_mono.clone())
                                .text_size(t.text_caption())
                                .text_color(t.text_tertiary())
                                .truncate()
                                .child(self.workspace.cwd),
                        )
                        .child(
                            div()
                                .w_full()
                                .pt(t.space_4())
                                .border_t_1()
                                .border_color(t.border())
                                .flex()
                                .items_center()
                                .justify_between()
                                .child(
                                    div()
                                        .font_family(t.font_ui.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_tertiary())
                                        .child("Branch"),
                                )
                                .child(
                                    div()
                                        .font_family(t.font_mono.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_secondary())
                                        .child(self.workspace.branch),
                                ),
                        ),
                )
                .when(is_goose, |this| {
                    this.child(
                    div()
                        .w_full()
                        .rounded(t.radius_panel())
                        .border_1()
                        .border_color(t.border())
                        .bg(t.surface())
                        .p(t.space_12())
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
                                        .text_size(t.text_section())
                                        .font_weight(FontWeight::MEDIUM)
                                        .text_color(t.text_secondary())
                                        .child("Goose extensions"),
                                )
                                .child(
                                    div()
                                        .font_family(t.font_mono.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.text_tertiary())
                                        .child(format!(
                                            "{enabled_ext_count}/5 · {enabled_tool_count}/50"
                                        )),
                                ),
                        )
                        .children(self.goose_extensions.into_iter().map(|ext| {
                            let ext_name = ext.name.clone();
                            let cb = on_toggle_ext.clone();
                            div()
                                .id(SharedString::from(format!("goose-ext-{}", ext.name)))
                                .w_full()
                                .h(px(28.0))
                                .px(px(6.0))
                                .rounded(t.radius_control())
                                .flex()
                                .items_center()
                                .justify_between()
                                .gap(t.space_8())
                                .cursor_pointer()
                                .hover(|s| s.bg(t.surface_hover()))
                                .on_click(move |_, window, cx| {
                                    if let Some(handler) = &cb {
                                        handler(ext_name.clone(), window, cx);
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
                                                .w(px(6.0))
                                                .h(px(6.0))
                                                .rounded_full()
                                                .flex_shrink_0()
                                                .bg(if ext.enabled {
                                                    t.success()
                                                } else {
                                                    t.text_tertiary()
                                                }),
                                        )
                                        .child(
                                            div()
                                                .font_family(t.font_mono.clone())
                                                .text_size(t.text_caption())
                                                .text_color(if ext.enabled {
                                                    t.text_primary()
                                                } else {
                                                    t.text_tertiary()
                                                })
                                                .child(ext.name),
                                        )
                                        .child(
                                            div()
                                                .font_family(t.font_ui.clone())
                                                .text_size(t.text_caption())
                                                .text_color(t.text_tertiary())
                                                .truncate()
                                                .child(ext.description),
                                        ),
                                )
                                .child(
                                    div()
                                        .flex_shrink_0()
                                        .font_family(t.font_mono.clone())
                                        .text_size(t.text_caption())
                                        .text_color(if ext.enabled {
                                            t.text_secondary()
                                        } else {
                                            t.text_tertiary()
                                        })
                                        .child(if ext.enabled { "on" } else { "off" }),
                                )
                        })),
                    )
                })
                .when(has_subagents, |this| {
                    this.child(
                        div()
                            .w_full()
                            .rounded(t.radius_panel())
                            .border_1()
                            .border_color(t.border())
                            .bg(t.surface())
                            .p(t.space_12())
                            .flex()
                            .flex_col()
                            .gap(t.space_8())
                            .child(
                                div()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_section())
                                    .font_weight(FontWeight::MEDIUM)
                                    .line_height(relative(1.3))
                                    .text_color(t.text_secondary())
                                    .child("Subagents"),
                            )
                            .children(self.subagents.into_iter().map(|sub| {
                                let mut dot =
                                    if sub.running { t.warning() } else { t.success() };
                                if sub.running {
                                    dot.a = if self.pulse_high { 1.0 } else { 0.3 };
                                }
                                div()
                                    .w_full()
                                    .h(px(26.0))
                                    .flex()
                                    .items_center()
                                    .justify_between()
                                    .gap(t.space_8())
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
                                                    .bg(dot),
                                            )
                                            .child(
                                                div()
                                                    .font_family(t.font_ui.clone())
                                                    .text_size(t.text_caption())
                                                    .text_color(t.text_primary())
                                                    .truncate()
                                                    .child(sub.role),
                                            ),
                                    )
                                    .child(
                                        div()
                                            .flex_shrink_0()
                                            .font_family(t.font_mono.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_tertiary())
                                            .child(sub.status),
                                    )
                            })),
                    )
                })
                .into_any_element(),
            RightTab::Diff => {
                let mut diff =
                    DiffPanel::new(self.diff_hunks, self.active_comment, self.comment_input);
                if let Some(cb) = self.on_open_comment {
                    diff = diff.on_open_comment(move |target, window, cx| cb(target, window, cx));
                }
                if let Some(cb) = self.on_submit_comment {
                    diff = diff.on_submit_comment(move |window, cx| cb(window, cx));
                }
                if let Some(cb) = self.on_cancel_comment {
                    diff = diff.on_cancel_comment(move |window, cx| cb(window, cx));
                }
                if let Some(cb) = self.on_attach_comments {
                    diff = diff.on_attach_comments(move |window, cx| cb(window, cx));
                }
                if let Some(cb) = self.on_refresh_diff {
                    diff = diff.on_refresh(move |window, cx| cb(window, cx));
                }
                if let Some(cb) = self.on_stage_all {
                    diff = diff.on_stage_all(move |window, cx| cb(window, cx));
                }
                diff.into_any_element()
            }
            RightTab::Terminal => {
                let mut term = TerminalPane::new(
                    self.terminal_lines,
                    self.terminal_input,
                    self.terminal_scroll,
                );
                if let Some(cb) = self.on_interrupt_terminal {
                    term = term.on_interrupt(move |window, cx| cb(window, cx));
                }
                term.into_any_element()
            }
        };

        div()
            .id("right-panel")
            .w(t.right_panel_width())
            .h_full()
            .flex_shrink_0()
            .flex()
            .flex_col()
            .bg(t.sidebar())
            .border_l_1()
            .border_color(t.border())
            .on_mouse_down(MouseButton::Left, move |_, window, cx| {
                if let Some(cb) = &on_focus {
                    cb(window, cx);
                }
            })
            .child(
                div()
                    .w_full()
                    .h(t.tab_strip_height())
                    .flex_shrink_0()
                    .px(t.space_12())
                    .border_b_1()
                    .border_color(t.border())
                    .bg(t.sidebar())
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_8())
                            .children(tabs.into_iter().map(|(tab, label)| {
                                let is_active = self.active_tab == tab;
                                let cb = on_select_tab.clone();
                                div()
                                    .id(SharedString::from(format!("right-tab-{label}")))
                                    .relative()
                                    .h(t.tab_strip_height())
                                    .px(t.space_8())
                                    .flex()
                                    .items_center()
                                    .cursor_pointer()
                                    .hover(|s| s.text_color(t.text_primary()))
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_caption())
                                    .font_weight(if is_active {
                                        FontWeight::MEDIUM
                                    } else {
                                        FontWeight::NORMAL
                                    })
                                    .text_color(if is_active {
                                        t.text_primary()
                                    } else {
                                        t.text_tertiary()
                                    })
                                    .on_click(move |_, window, cx| {
                                        if let Some(handler) = &cb {
                                            handler(tab, window, cx);
                                        }
                                    })
                                    .when(is_active, |this| {
                                        this.child(
                                            div()
                                                .absolute()
                                                .left(px(4.0))
                                                .right(px(4.0))
                                                .bottom_0()
                                                .h(px(1.5))
                                                .bg(t.accent()),
                                        )
                                    })
                                    .child(label)
                            })),
                    ),
            )
            .child(div().flex_1().min_h_0().w_full().child(content))
    }
}
