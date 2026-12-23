package io.github.kangwang42.remotecli;

import android.graphics.Color;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 第一次打开 App 时的新手引导：五页，干净的浅色/深色底、大标题、说明和底部的胶囊按钮。
 * 只在第一次启动时出现（SharedPreferences 里的 onboarded），之后不再出现。
 */
final class Onboarding {
    static final int PAGES = 5;
    private final MainActivity activity;
    private final Kit kit;

    Onboarding(MainActivity activity, Kit kit) {
        this.activity = activity;
        this.kit = kit;
    }

    /** 这一页的内容：标题、可选的手写体副标题、说明、若干条「标题 + 说明」、底部按钮。 */
    private static final class Page {
        String title, script, subtitle, button;
        String[][] rows;            // {title, description}
        int[] icons;                // one drawable for each row (null for numbered rows)
        boolean numbered;
        Page(String title, String script, String subtitle, String button, String[][] rows, int[] icons, boolean numbered) {
            this.title = title; this.script = script; this.subtitle = subtitle; this.button = button; this.rows = rows; this.icons = icons; this.numbered = numbered;
        }
    }

    private static final Page[] CONTENT = new Page[] {
        new Page("欢迎来到", "Pocket Agents", "把电脑上的 AI 带到手机上。\n在外面，也能接着问、接着看、接着改。", "下一步", null, null, false),
        new Page("你的 AI，都在电脑上", null, "电脑上已经装好、登录好的 AI，不用在手机上重新配置。", "下一步",
            new String[][] {
                {"Claude Code · Codex · DeepSeek Harness", "还有终端和项目文件，都在同一个列表里。"},
                {"还是原来那段对话", "手机发的话进到电脑上原来那段对话里，回答也出现在原处。"},
            },
            new int[] { R.drawable.ic_computer, R.drawable.ic_say }, false),
        new Page("在外面，也能接着聊", null, "离开电脑之后，任务照样在电脑上跑，你只要看着它。", "下一步",
            new String[][] {
                {"看进度", "任务跑到哪一步、在等你确认什么，一眼就能看到。"},
                {"发一句话", "补充要求、改变方向，不用等回到电脑前。"},
                {"点一下确认", "允许或拒绝，不用守着电脑。"},
            },
            new int[] { R.drawable.ic_clock, R.drawable.ic_say, R.drawable.ic_check }, false),
        new Page("两种连接方式", null, "按你所在的位置选一个就行，之后随时能改。", "下一步",
            new String[][] {
                {"同一个 Wi-Fi：扫码直连", "电脑和手机在同一网络，扫电脑窗口里的二维码就能连上，最快。"},
                {"不在同一网络：公网隧道或自建中转", "电脑在学校或公司内网、人在外面时用；也可以用自己的服务器当中转。"},
            },
            new int[] { R.drawable.ic_link, R.drawable.ic_handoff }, false),
        new Page("连接你的电脑", null, "最后一步，马上就好。", "开始使用",
            new String[][] {
                {"在电脑上打开 Pocket Agents", "第一次启动会显示连接二维码。"},
                {"手机上点「扫码添加电脑」", "对准电脑窗口里的二维码，自动连上。"},
                {"连上后，就能看到电脑上的对话和项目", "随时可以在「我的 → 外观」里切换浅色或深色。"},
            }, null, true),
    };

    /** The handwritten script used for "Pocket Agents": Dancing Script (OFL), falling back to Android's casual family. */
    private Typeface scriptTypeface() {
        try {
            return activity.getResources().getFont(R.font.dancing_script);
        } catch (Throwable missing) {
            return Typeface.create("casual", Typeface.NORMAL);
        }
    }

    View build(final int index) {
        final int page = Math.max(0, Math.min(PAGES - 1, index));
        final Page content = CONTENT[page];
        final int bg = kit.PANEL, ink = kit.INK, muted = kit.MUTED, line = kit.LINE;

        LinearLayout root = new LinearLayout(activity);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bg);
        int pad = kit.dp(24);
        root.setPadding(pad, kit.dp(14), pad, kit.dp(22));

        // ---- 顶栏：左上角圆形返回，右上角「跳过」
        LinearLayout top = new LinearLayout(activity);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setMinimumHeight(kit.dp(48));
        FrameLayout backSlot = new FrameLayout(activity);
        backSlot.setLayoutParams(new LinearLayout.LayoutParams(kit.dp(48), kit.dp(48)));
        if (page > 0) {
            TextView back = kit.text("‹", 30, ink);
            back.setGravity(Gravity.CENTER);
            back.setIncludeFontPadding(false);
            back.setBackground(kit.hairlineShape(bg, kit.cardBorder(), 24));
            back.setContentDescription("上一页");
            kit.elevate(back, 2f);
            kit.press(back, () -> activity.onboard(page - 1));
            FrameLayout.LayoutParams backParams = new FrameLayout.LayoutParams(kit.dp(44), kit.dp(44));
            backParams.gravity = Gravity.CENTER;
            backSlot.addView(back, backParams);
        }
        top.addView(backSlot);
        View spacer = new View(activity);
        top.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));
        if (page < PAGES - 1) {
            TextView skip = kit.medium("跳过", 15.5f, muted);
            skip.setPadding(kit.dp(10), kit.dp(10), kit.dp(4), kit.dp(10));
            skip.setContentDescription("跳过新手引导");
            kit.press(skip, activity::finishOnboarding);
            top.addView(skip);
        }
        root.addView(top);

        // ---- 中间内容，垂直居中
        View topGap = new View(activity);
        root.addView(topGap, new LinearLayout.LayoutParams(1, 0, 1f));

        LinearLayout body = new LinearLayout(activity);
        body.setOrientation(LinearLayout.VERTICAL);

        TextView title = kit.bold(content.title, 31, ink);
        title.setLineSpacing(kit.dp(2), 1f);
        body.addView(title);

        if (content.script != null) {
            TextView script = kit.text(content.script, 36, ink);
            script.setTypeface(scriptTypeface());
            script.setPadding(0, kit.dp(2), 0, 0);
            body.addView(script);
        }

        TextView subtitle = kit.text(content.subtitle, 15.5f, muted);
        subtitle.setLineSpacing(kit.dp(3), 1f);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(-1, -2);
        subParams.topMargin = kit.dp(14);
        body.addView(subtitle, subParams);

        if (content.rows != null) {
            for (int i = 0; i < content.rows.length; i++) {
                LinearLayout row = new LinearLayout(activity);
                row.setOrientation(LinearLayout.HORIZONTAL);
                LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(-1, -2);
                rowParams.topMargin = kit.dp(i == 0 ? 30 : 20);

                View mark;
                if (content.numbered) {
                    TextView number = kit.semibold(String.valueOf(i + 1), 13.5f, ink);
                    number.setGravity(Gravity.CENTER);
                    number.setBackground(kit.shape(kit.RAISED, kit.cardBorder(), 14));
                    number.setContentDescription("");
                    mark = number;
                } else {
                    int glyph = content.icons != null && i < content.icons.length ? content.icons[i] : R.drawable.ic_check;
                    mark = kit.tintedTile(glyph, kit.mix(ink, bg, 0.10f), ink, 28, 8);
                }
                LinearLayout.LayoutParams markParams = new LinearLayout.LayoutParams(kit.dp(28), kit.dp(28));
                markParams.topMargin = kit.dp(1);
                row.addView(mark, markParams);

                LinearLayout words = new LinearLayout(activity);
                words.setOrientation(LinearLayout.VERTICAL);
                LinearLayout.LayoutParams wordsParams = new LinearLayout.LayoutParams(0, -2, 1f);
                wordsParams.leftMargin = kit.dp(12);
                words.addView(kit.semibold(content.rows[i][0], 16.5f, ink));
                TextView detail = kit.text(content.rows[i][1], 13.5f, muted);
                detail.setLineSpacing(kit.dp(2), 1f);
                LinearLayout.LayoutParams detailParams = new LinearLayout.LayoutParams(-1, -2);
                detailParams.topMargin = kit.dp(3);
                words.addView(detail, detailParams);
                row.addView(words, wordsParams);
                body.addView(row, rowParams);
            }
        }
        root.addView(body);

        View bottomGap = new View(activity);
        root.addView(bottomGap, new LinearLayout.LayoutParams(1, 0, 1f));

        // ---- 进度点
        LinearLayout dots = new LinearLayout(activity);
        dots.setOrientation(LinearLayout.HORIZONTAL);
        dots.setGravity(Gravity.CENTER);
        for (int i = 0; i < PAGES; i++) {
            View dot = new View(activity);
            dot.setBackground(kit.shape(i == page ? ink : line, 0, 3));
            LinearLayout.LayoutParams dotParams = new LinearLayout.LayoutParams(kit.dp(i == page ? 18 : 6), kit.dp(6));
            dotParams.leftMargin = kit.dp(i == 0 ? 0 : 6);
            dotParams.rightMargin = kit.dp(i == PAGES - 1 ? 0 : 6);
            dots.addView(dot, dotParams);
        }
        LinearLayout.LayoutParams dotsParams = new LinearLayout.LayoutParams(-1, -2);
        dotsParams.bottomMargin = kit.dp(16);
        root.addView(dots, dotsParams);

        // ---- 底部胶囊按钮：浅色是黑底白字，深色是白底黑字
        TextView action = kit.semibold(content.button, 16.5f, bg);
        action.setGravity(Gravity.CENTER);
        action.setMinHeight(kit.dp(56));
        action.setBackground(kit.shape(ink, 0, 28));
        action.setContentDescription(content.button);
        kit.press(action, () -> { if (page == PAGES - 1) activity.finishOnboarding(); else activity.onboard(page + 1); });
        root.addView(action, new LinearLayout.LayoutParams(-1, kit.dp(56)));

        // 键盘/手势条留白
        View safe = new View(activity);
        root.addView(safe, new LinearLayout.LayoutParams(1, Math.max(kit.dp(6), kit.bottomInset())));
        return root;
    }
}