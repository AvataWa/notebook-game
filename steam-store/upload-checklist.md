# 《坏了！我穿进作业本了！》Steamworks 素材上传清单

本清单对应当前 `steam-store/` 中的实际文件。状态“待导出”表示可编辑设计已完成，但尚未生成正式上传图片；不代表已经上传或通过 Steam 审核。

## 一、商店页图形素材

| 上传项 | 要求 | 当前文件 | 状态与操作 |
| --- | --- | --- | --- |
| Header Capsule | 必需；920 × 430 | `capsules/header/steam-header-capsule.kanva.pptd` | 待导出；从设计编辑器导出 920 × 430 正式图片 |
| Small Capsule | 必需；462 × 174 | `capsules/small/steam-small-capsule.kanva.pptd` | 待导出；已检查 184 × 69、120 × 45 缩小可读性 |
| Main Capsule | 必需；1232 × 706 | `capsules/main/steam-main-capsule.kanva.pptd` | 待导出；从设计编辑器导出原尺寸图片 |
| Vertical Capsule | 必需；748 × 896 | `capsules/vertical/steam-vertical-capsule.kanva.pptd` | 待导出；从设计编辑器导出原尺寸图片 |
| Screenshots | 必需；至少 1920 × 1080，16:9 | `screenshots/01-notebook-combat.jpg` 至 `06-active-support-build.jpg` | 可上传；6 张均已核验为 2880 × 1620 JPEG |
| Page Background | 可选；1438 × 810 | `background/steam-page-background.kanva.pptd` | 待导出；中央正文区已留白，两侧为低对比装饰 |

截图按文件名前缀顺序上传。`screenshots-contact-sheet.jpg` 只是总览联系表，不要作为商店截图上传。`capsule-previews/`、`background-previews/` 和 `small-readability/` 中的图片只用于校验，不代替从设计编辑器导出的正式上传文件。

## 二、Steam 库与客户端素材

| 上传项 | 要求 | 当前状态与操作 |
| --- | --- | --- |
| Library Capsule | 必需；600 × 900；包含清晰游戏标题和主视觉 | 待导出；`library/capsule/steam-library-capsule.kanva.pptd` 已按 2:3 重新排版，并检查 300 × 450 半尺寸可读性 |
| Library Hero | 必需；3840 × 1240 PNG；只能包含画面，不能出现任何文字 | 待导出；`library/hero/steam-library-hero.kanva.pptd` 无文字，已检查中央 860 × 380 安全区 |
| Library Logo | 必需；透明背景 PNG；宽 1280 像素和/或高 720 像素 | 待导出；`library/logo/steam-library-logo.kanva.pptd` 为 1280 × 320，仅含标题与下划线；导出后必须检查透明通道 |
| Library Header Capsule | 必需；920 × 430 | 可复用商店 Header Capsule；官方说明未单独设置时会回退到商店头图 |
| Shortcut Icon | 必需；256 × 256，ICO 或 PNG | 待导出；`client/shortcut/steam-shortcut-icon.kanva.pptd`，已检查 128、64、32 像素缩小辨识度 |
| App Icon | 必需；184 × 184 JPG | 待导出；`client/app/steam-app-icon.kanva.pptd`，与快捷方式图标共用环斩小人标志，已检查 92 像素效果 |

Library Hero 与 Library Logo 会分层显示，并在滚动时产生轻微视差。上传后需在 Steamworks 预览工具中检查标题位置、对比度和不同窗口尺寸下的裁切。

## 三、商店文案与信息

| 项目 | 当前文件或状态 | 上传前检查 |
| --- | --- | --- |
| 中文简短介绍、关于游戏、标签与截图顺序 | `store-page-zh-CN.md` | 将文字分别填入 Steamworks 对应字段，不要整篇放入单一描述框 |
| 英文商店文案 | `store-page-en.md` | 英文工作名尚未确认；确认后统一标题、胶囊和 Library Logo |
| 游戏语言 | 当前游戏内只有简体中文 | 不要把英文商店翻译稿误标成游戏已支持英文 |
| 功能声明 | 桌面候选版功能以实际构建为准 | 不宣称尚未实装的成就、云存档、手柄或创意工坊支持 |

## 四、按需制作，不必为首发商店页预先上传

| 素材 | 触发条件与规格 |
| --- | --- |
| Bundle Header | 只有设置捆绑包时需要；707 × 232 |
| Event Cover | 发布活动或公告时使用；800 × 450 |
| Event Header | 活动页可选；1920 × 622 |

## 五、建议上传顺序

1. 从五份可编辑设计中分别导出原尺寸正式图片，并核对导出后的像素尺寸。
2. 上传四张商店胶囊和六张截图；确认截图分类、顺序与全年龄适用标记。
3. 上传可选 Page Background，并在商店预览中检查正文可读性。
4. 制作并上传 Library Capsule、Library Hero、Library Logo 和两个客户端图标。
5. 在库页面预览中检查 Hero 裁切、透明 Logo 位置及标题可读性。
6. 填写中文文案、标签、语言支持等字段；英文页在英文工作名确认后再定稿。
7. 最后检查所有胶囊：只包含游戏画面、游戏名或官方副标题，不含奖项、评分、折扣、行动号召或杂项文字，且画面符合 PG-13 要求。

## 官方依据

- [Graphical Assets - Overview](https://partner.steamgames.com/doc/store/assets)
- [Store Graphical Assets](https://partner.steamgames.com/doc/store/assets/standard)
- [Library Assets](https://partner.steamgames.com/doc/store/assets/libraryassets)
- [Graphical Asset Rules](https://partner.steamgames.com/doc/store/assets/rules)
