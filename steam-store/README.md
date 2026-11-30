# Steam 商店页素材包

本目录用于准备《坏了！我穿进作业本了！》的 Steam 商店页，不代表已经上传、通过审核或上架。

## 已完成

- `screenshots/`：6 张真实游戏场景 JPEG 截图，均为 2880 × 1620、16:9。
- `screenshots-contact-sheet.jpg`：六张截图的总览联系表，仅供预览，不作为商店截图上传。
- `store-page-zh-CN.md`：中文简短介绍、关于游戏、标签和截图顺序。
- `store-page-en.md`：自然英文商店文案；英文工作名尚未确认。
- `upload-checklist.md`：Steamworks 商店、库与客户端素材的规格、现有文件、缺口和上传顺序。
- `capsules/main/steam-main-capsule.kanva.pptd`：1232 × 706 主胶囊可编辑设计。
- `capsules/header/steam-header-capsule.kanva.pptd`：920 × 430 头图可编辑设计。
- `capsules/vertical/steam-vertical-capsule.kanva.pptd`：748 × 896 竖版胶囊可编辑设计。
- `capsules/small/steam-small-capsule.kanva.pptd`：462 × 174 小胶囊可编辑设计。
- `background/steam-page-background.kanva.pptd`：1438 × 810 商店页背景可编辑设计。
- `library/capsule/steam-library-capsule.kanva.pptd`：600 × 900 Steam 库胶囊可编辑设计，已检查 300 × 450 半尺寸可读性。
- `library/hero/steam-library-hero.kanva.pptd`：3840 × 1240 无字库主页横幅，关键主体位于中央安全区。
- `library/logo/steam-library-logo.kanva.pptd`：1280 × 320 透明背景标题设计，仅含游戏名与手绘下划线；导出后需检查透明通道。
- `library-previews/`：库胶囊、横幅、透明标题及左下角叠加效果的校验预览；叠加图使用临时去底副本，不是正式上传文件。
- `client/shortcut/steam-shortcut-icon.kanva.pptd`：256 × 256 快捷方式图标设计，可导出 PNG 或 ICO。
- `client/app/steam-app-icon.kanva.pptd`：184 × 184 应用图标设计，正式上传时导出 JPG。
- `client-previews/readability/`：两种客户端图标的多档缩小检查图，快捷方式图标已检查至 32 × 32。
- `capsule-previews/`：四种胶囊图的校验预览，仅用于检查排版；正式图片请从设计编辑器导出。
- `capsule-previews/small-readability/`：小胶囊在 462 × 174、184 × 69、120 × 45 下的可读性检查图。
- `background-previews/`：商店页背景的校验预览，仅用于检查正文留白与两侧装饰。

## 截图顺序

| 文件 | Steam 分类建议 | 中文说明 |
| --- | --- | --- |
| `01-notebook-combat.jpg` | Gameplay | 多主动技能综合战斗 |
| `02-four-color-finisher.jpg` | Gameplay | 四色猎人第四段环斩 |
| `03-ten-hit-ink-surge.jpg` | Gameplay | 四色十段墨潮 |
| `04-paper-companions.jpg` | Gameplay | 纸偶独立成长、羽化与代笔 |
| `05-dragon-boss-fight.jpg` | Gameplay | 空想巨龙 Boss 战 |
| `06-active-support-build.jpg` | Gameplay / 特色界面 | 四主动与每主动四辅助构筑 |

前五张均为战斗画面，第六张展示对构筑理解至关重要的实际游戏内界面。上传时仍应在 Steamworks 中确认每张图的分类和全年龄适用标记。

## 捕获方式

截图由项目根目录的 `steam-capture-test.js` 通过真实 Electron 游戏和 Canvas 渲染生成，不是概念图或后期拼接宣传图。脚本使用 `.steam-capture/` 隔离存档，不读取或覆盖正式进度。

为保证构图稳定，脚本会布置敌人位置、提高测试角色和敌人生命，并在特定技能帧暂停更新。这些是可重复的真实游戏场景捕获，不应被描述为一次自然完整对局的连续录像。

重新生成：

```bash
node desktop-launcher.js steam-capture-test.js
python make-steam-contact-sheet.py
```

## 语言与功能边界

- 当前游戏内只有简体中文。英文文件是商店翻译稿，不代表游戏已支持英文。
- 文案没有宣称 Steam 成就、云存档、手柄、创意工坊或其他尚未实装的功能。
- 当前桌面版本是未签名的 Windows x64 候选版；商店素材准备不等于发布构建已经最终验收。

## 胶囊图使用方式

四种胶囊图共用同一套真实四色环斩素材，并分别针对横版、窄横版、竖版和小尺寸横版重新排版。画面只包含游戏标题，不含奖项、宣传口号或其他额外文案。

小胶囊已实际检查 462 × 174、184 × 69 和 120 × 45 三档尺寸；完整标题“坏了！我穿进作业本了！”均保持可辨认。小尺寸版减少了纸张线条和装饰，仅保留短下划线与低对比四色笔触。

点击对应设计卡片后，可在编辑器中继续修改，并从右上角导出正式图片。`capsule-previews/` 中的 PNG 是校验渲染结果，不代替从编辑器导出的正式上传文件。

## 商店页背景

`background/steam-page-background.kanva.pptd` 为 1438 × 810 的可编辑 Page Background。中央 978 像素宽的正文阅读区保持素净，低对比环斩、真实战斗画面和四色笔触只放在两侧；背景不含标题或宣传文字。`background-previews/` 中的 PNG 仅用于校验，正式图片请从设计编辑器导出。

本素材包规划的四张胶囊图和可选商店页背景均已完成。Steam 库资产、Steam 上传、年龄分级、价格、发售日期、隐私与税务资料、构建签名和审核尚未完成。

## 官方规范

- [标准商店图形资产](https://partner.steamgames.com/doc/store/assets/standard)
- [商店页面描述规则](https://partner.steamgames.com/doc/store/page/description)
