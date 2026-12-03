use crate::model::{DiffHunk, DiffLineKind};
use crate::theme::Theme;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::scroll::ScrollableElement as _;
use gpui_kit::{
    App, Entity, FontWeight, InteractiveElement, IntoElement, MouseButton, ParentElement,
    RenderOnce, SharedString, StatefulInteractiveElement, Styled, Window, div,
    prelude::FluentBuilder as _, px, relative,
};
use std::rc::Rc;

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ActiveCommentTarget {
    pub hunk_id: String,
    pub line_index: usize,
    pub line_number: usize,
}

#[derive(IntoElement)]
pub struct DiffPanel {
    hunks: Vec<DiffHunk>,
    active_comment: Option<ActiveCommentTarget>,
    comment_input: Option<Entity<InputState>>,
    on_open_comment: Option<Rc<dyn Fn(ActiveCommentTarget, &mut Window, &mut App)>>,
    on_submit_comment: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_cancel_comment: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_attach_comments: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_refresh: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
    on_stage_all: Option<Rc<dyn Fn(&mut Window, &mut App)>>,
}

impl DiffPanel {
    pub fn new(
        hunks: Vec<DiffHunk>,
        active_comment: Option<ActiveCommentTarget>,
        comment_input: Option<Entity<InputState>>,
    ) -> Self {
        Self {
            hunks,
            active_comment,
            comment_input,
            on_open_comment: None,
            on_submit_comment: None,
            on_cancel_comment: None,
            on_attach_comments: None,
            on_refresh: None,
            on_stage_all: None,
        }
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

    pub fn on_refresh(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_refresh = Some(Rc::new(handler));
        self
    }

    pub fn on_stage_all(mut self, handler: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.on_stage_all = Some(Rc::new(handler));
        self
    }
}

impl RenderOnce for DiffPanel {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let t = Theme::current();
        let on_open = self.on_open_comment;
        let on_submit = self.on_submit_comment;
        let on_cancel = self.on_cancel_comment;
        let on_attach = self.on_attach_comments;
        let on_refresh = self.on_refresh;
        let on_stage_all = self.on_stage_all;

        if self.hunks.is_empty() {
            return div()
                .size_full()
                .flex()
                .flex_col()
                .items_center()
                .justify_center()
                .gap(t.space_4())
                .bg(t.canvas())
                .child(
                    div()
                        .font_family(t.font_ui.clone())
                        .text_size(t.text_body())
                        .text_color(t.text_secondary())
                        .child("No unstaged changes"),
                )
                .child(
                    div()
                        .font_family(t.font_ui.clone())
                        .text_size(t.text_caption())
                        .text_color(t.text_tertiary())
                        .child("Edits made in this thread appear here"),
                )
                .into_any_element();
        }

        let mut added_count = 0usize;
        let mut deleted_count = 0usize;
        let mut comment_count = 0usize;
        let file_count = self.hunks.len();

        for hunk in &self.hunks {
            comment_count += hunk.comments.len();
            for line in &hunk.lines {
                match line.kind {
                    DiffLineKind::Add => added_count += 1,
                    DiffLineKind::Delete => deleted_count += 1,
                    DiffLineKind::Context => {}
                }
            }
        }

        div()
            .size_full()
            .bg(t.canvas())
            .flex()
            .flex_col()
            .child(
                div()
                    .w_full()
                    .h(px(32.0))
                    .flex_shrink_0()
                    .px(t.space_12())
                    .border_b_1()
                    .border_color(t.border())
                    .bg(t.surface())
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_8())
                            .font_family(t.font_mono.clone())
                            .text_size(t.text_caption())
                            .child(
                                div()
                                    .text_color(t.text_secondary())
                                    .child(format!("{file_count} files")),
                            )
                            .child(
                                div()
                                    .text_color(t.diff_add_fg())
                                    .child(format!("+{added_count}")),
                            )
                            .child(
                                div()
                                    .text_color(t.diff_del_fg())
                                    .child(format!("-{deleted_count}")),
                            ),
                    )
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap(t.space_4())
                            .child(
                                div()
                                    .id("diff-refresh-btn")
                                    .px(t.space_8())
                                    .py(px(2.0))
                                    .rounded(t.radius_control())
                                    .bg(t.surface_raised())
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .cursor_pointer()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_secondary())
                                    .on_click(move |_, window, cx| {
                                        if let Some(cb) = &on_refresh {
                                            cb(window, cx);
                                        }
                                    })
                                    .child("Refresh"),
                            )
                            .child(
                                div()
                                    .id("diff-stage-all-btn")
                                    .px(t.space_8())
                                    .py(px(2.0))
                                    .rounded(t.radius_control())
                                    .bg(t.surface_raised())
                                    .hover(|s| s.bg(t.surface_hover()))
                                    .cursor_pointer()
                                    .font_family(t.font_ui.clone())
                                    .text_size(t.text_caption())
                                    .text_color(t.text_secondary())
                                    .on_click(move |_, window, cx| {
                                        if let Some(cb) = &on_stage_all {
                                            cb(window, cx);
                                        }
                                    })
                                    .child("Stage"),
                            )
                            .when(comment_count > 0, |this| {
                                this.child(
                                    div()
                                        .id("diff-send-comments")
                                        .px(t.space_8())
                                        .py(px(2.0))
                                        .rounded(t.radius_control())
                                        .bg(t.surface_raised())
                                        .hover(|s| s.bg(t.surface_hover()))
                                        .cursor_pointer()
                                        .font_family(t.font_ui.clone())
                                        .text_size(t.text_caption())
                                        .text_color(t.accent())
                                        .on_click(move |_, window, cx| {
                                            if let Some(cb) = &on_attach {
                                                cb(window, cx);
                                            }
                                        })
                                        .child("Send to prompt"),
                                )
                            }),
                    ),
            )
            .child(
                div()
                    .id("diff-panel-scroll")
                    .flex_1()
                    .min_h_0()
                    .w_full()
                    .overflow_y_scrollbar()
                    .flex()
                    .flex_col()
                    .children(self.hunks.into_iter().map(|hunk| {
                        let hunk_id = hunk.id.clone();
                        let active_for_hunk = self.active_comment.clone();
                        let input_for_hunk = self.comment_input.clone();
                        let on_open_hunk = on_open.clone();
                        let on_submit_hunk = on_submit.clone();
                        let on_cancel_hunk = on_cancel.clone();
                        let comments = hunk.comments;

                        div()
                            .w_full()
                            .border_b_1()
                            .border_color(t.border())
                            .flex()
                            .flex_col()
                            .child(
                                div()
                                    .w_full()
                                    .px(t.space_12())
                                    .py(px(6.0))
                                    .bg(t.surface())
                                    .border_b_1()
                                    .border_color(t.border())
                                    .flex()
                                    .items_center()
                                    .justify_between()
                                    .gap(t.space_8())
                                    .child(
                                        div()
                                            .font_family(t.font_mono.clone())
                                            .text_size(t.text_caption())
                                            .font_weight(FontWeight::MEDIUM)
                                            .text_color(t.text_primary())
                                            .truncate()
                                            .child(hunk.file_path),
                                    )
                                    .child(
                                        div()
                                            .font_family(t.font_mono.clone())
                                            .text_size(t.text_caption())
                                            .text_color(t.text_tertiary())
                                            .truncate()
                                            .child(hunk.header),
                                    ),
                            )
                            .child(
                                div()
                                    .id(SharedString::from(format!("diff-hunk-x-{hunk_id}")))
                                    .w_full()
                                    .overflow_x_scrollbar()
                                    .flex()
                                    .flex_col()
                                    .children(hunk.lines.into_iter().enumerate().map(
                                        |(line_idx, line)| {
                                            let line_num = line
                                                .new_line
                                                .or(line.old_line)
                                                .unwrap_or(line_idx + 1);
                                            let line_num_str = line
                                                .new_line
                                                .or(line.old_line)
                                                .map(|n| format!("{n}"))
                                                .unwrap_or_else(|| " ".into());

                                            let (bg, fg, prefix) = match line.kind {
                                                DiffLineKind::Add => {
                                                    (t.diff_add_bg(), t.diff_add_fg(), "+")
                                                }
                                                DiffLineKind::Delete => {
                                                    (t.diff_del_bg(), t.diff_del_fg(), "-")
                                                }
                                                DiffLineKind::Context => {
                                                    (t.canvas(), t.text_secondary(), " ")
                                                }
                                            };

                                            let target = ActiveCommentTarget {
                                                hunk_id: hunk_id.clone(),
                                                line_index: line_idx,
                                                line_number: line_num,
                                            };
                                            let is_commenting =
                                                active_for_hunk.as_ref() == Some(&target);
                                            let cb_open = on_open_hunk.clone();

                                            let matching_comments: Vec<_> = comments
                                                .iter()
                                                .filter(|c| c.line_index == line_idx)
                                                .cloned()
                                                .collect();

                                            div()
                                                .w_full()
                                                .flex()
                                                .flex_col()
                                                .child(
                                                    div()
                                                        .w_full()
                                                        .bg(bg)
                                                        .flex()
                                                        .items_center()
                                                        .child(
                                                            div()
                                                                .id(SharedString::from(format!(
                                                                    "diff-gutter-{hunk_id}-{line_idx}"
                                                                )))
                                                                .w(px(36.0))
                                                                .flex_shrink_0()
                                                                .px(px(6.0))
                                                                .py(px(2.0))
                                                                .border_r_1()
                                                                .border_color(t.border())
                                                                .cursor_pointer()
                                                                .hover(|s| s.bg(t.surface_hover()))
                                                                .font_family(t.font_mono.clone())
                                                                .text_size(t.text_caption())
                                                                .text_color(t.text_tertiary())
                                                                .on_mouse_down(
                                                                    MouseButton::Left,
                                                                    move |_, window, cx| {
                                                                        if let Some(cb) = &cb_open {
                                                                            cb(
                                                                                target.clone(),
                                                                                window,
                                                                                cx,
                                                                            );
                                                                        }
                                                                    },
                                                                )
                                                                .child(line_num_str),
                                                        )
                                                        .child(
                                                            div()
                                                                .w(px(16.0))
                                                                .flex_shrink_0()
                                                                .px(px(4.0))
                                                                .font_family(t.font_mono.clone())
                                                                .text_size(t.text_caption())
                                                                .text_color(fg)
                                                                .child(prefix),
                                                        )
                                                        .child(
                                                            div()
                                                                .flex_1()
                                                                .min_w_0()
                                                                .pr(t.space_12())
                                                                .py(px(2.0))
                                                                .whitespace_nowrap()
                                                                .font_family(t.font_mono.clone())
                                                                .text_size(t.text_caption())
                                                                .line_height(relative(1.35))
                                                                .text_color(fg)
                                                                .child(line.text),
                                                        ),
                                                )
                                                .children(matching_comments.into_iter().map(
                                                    |comment| {
                                                        div()
                                                            .w_full()
                                                            .px(t.space_12())
                                                            .py(px(5.0))
                                                            .bg(t.surface())
                                                            .border_y_1()
                                                            .border_color(t.border())
                                                            .child(
                                                                div()
                                                                    .relative()
                                                                    .w_full()
                                                                    .pl(t.space_8())
                                                                    .flex()
                                                                    .items_baseline()
                                                                    .gap(t.space_8())
                                                                    .child(
                                                                        div()
                                                                            .absolute()
                                                                            .left_0()
                                                                            .top_0()
                                                                            .bottom_0()
                                                                            .w(px(2.0))
                                                                            .bg(t.accent()),
                                                                    )
                                                                    .child(
                                                                        div()
                                                                            .flex_shrink_0()
                                                                            .font_family(
                                                                                t.font_mono.clone(),
                                                                            )
                                                                            .text_size(
                                                                                t.text_caption(),
                                                                            )
                                                                            .text_color(
                                                                                t.text_tertiary(),
                                                                            )
                                                                            .child(format!(
                                                                                "L{}",
                                                                                comment.line_number
                                                                            )),
                                                                    )
                                                                    .child(
                                                                        div()
                                                                            .font_family(
                                                                                t.font_ui.clone(),
                                                                            )
                                                                            .text_size(
                                                                                t.text_caption(),
                                                                            )
                                                                            .text_color(
                                                                                t.text_primary(),
                                                                            )
                                                                            .child(comment.body),
                                                                    ),
                                                            )
                                                    },
                                                ))
                                                .when(is_commenting, |this| {
                                                    let cb_sub = on_submit_hunk.clone();
                                                    let cb_can = on_cancel_hunk.clone();
                                                    this.when_some(
                                                        input_for_hunk.clone(),
                                                        |this, input| {
                                                            this.child(
                                                                div()
                                                                    .w_full()
                                                                    .px(t.space_12())
                                                                    .py(t.space_8())
                                                                    .bg(t.surface_raised())
                                                                    .border_y_1()
                                                                    .border_color(t.border_strong())
                                                                    .flex()
                                                                    .items_center()
                                                                    .gap(t.space_8())
                                                                    .child(
                                                                        div()
                                                                            .flex_1()
                                                                            .min_w_0()
                                                                            .rounded(
                                                                                t.radius_control(),
                                                                            )
                                                                            .border_1()
                                                                            .border_color(
                                                                                t.accent(),
                                                                            )
                                                                            .bg(t.canvas())
                                                                            .px(t.space_4())
                                                                            .child(
                                                                                Input::new(&input)
                                                                                    .appearance(
                                                                                        false,
                                                                                    )
                                                                                    .bordered(false),
                                                                            ),
                                                                    )
                                                                    .child(
                                                                        div()
                                                                            .id(SharedString::from(
                                                                                format!(
                                                                                    "diff-comment-save-{hunk_id}-{line_idx}"
                                                                                ),
                                                                            ))
                                                                            .px(t.space_8())
                                                                            .py(t.space_4())
                                                                            .rounded(
                                                                                t.radius_control(),
                                                                            )
                                                                            .bg(t.accent())
                                                                            .text_color(
                                                                                t.accent_ink(),
                                                                            )
                                                                            .cursor_pointer()
                                                                            .font_family(
                                                                                t.font_ui.clone(),
                                                                            )
                                                                            .text_size(
                                                                                t.text_caption(),
                                                                            )
                                                                            .font_weight(
                                                                                FontWeight::MEDIUM,
                                                                            )
                                                                            .on_click(
                                                                                move |_,
                                                                                      window,
                                                                                      cx| {
                                                                                    if let Some(
                                                                                        cb,
                                                                                    ) = &cb_sub
                                                                                    {
                                                                                        cb(
                                                                                            window,
                                                                                            cx,
                                                                                        );
                                                                                    }
                                                                                },
                                                                            )
                                                                            .child("Add"),
                                                                    )
                                                                    .child(
                                                                        div()
                                                                            .id(SharedString::from(
                                                                                format!(
                                                                                    "diff-comment-cancel-{hunk_id}-{line_idx}"
                                                                                ),
                                                                            ))
                                                                            .px(t.space_8())
                                                                            .py(t.space_4())
                                                                            .rounded(
                                                                                t.radius_control(),
                                                                            )
                                                                            .border_1()
                                                                            .border_color(
                                                                                t.border(),
                                                                            )
                                                                            .bg(t.surface())
                                                                            .text_color(
                                                                                t.text_secondary(),
                                                                            )
                                                                            .cursor_pointer()
                                                                            .font_family(
                                                                                t.font_ui.clone(),
                                                                            )
                                                                            .text_size(
                                                                                t.text_caption(),
                                                                            )
                                                                            .on_click(
                                                                                move |_,
                                                                                      window,
                                                                                      cx| {
                                                                                    if let Some(
                                                                                        cb,
                                                                                    ) = &cb_can
                                                                                    {
                                                                                        cb(
                                                                                            window,
                                                                                            cx,
                                                                                        );
                                                                                    }
                                                                                },
                                                                            )
                                                                            .child("Esc"),
                                                                    ),
                                                            )
                                                        },
                                                    )
                                                })
                                        },
                                    )),
                            )
                    })),
            )
            .into_any_element()
    }
}
