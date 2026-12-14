<p align="center">
  <img src="docs/assets/banner.gif" alt="Orca Prism Suite — 9 套主题棱镜光束切换动态横幅" width="100%" />
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md"><strong>简体中文</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Fishkiller111/orca-prism-suite/releases/latest">
    <img src="https://img.shields.io/github/v/release/Fishkiller111/orca-prism-suite?style=flat-square&color=669DF6&label=Release" alt="Latest Release" />
  </a>
  <a href="https://github.com/Fishkiller111/orca-prism-suite/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Fishkiller111/orca-prism-suite/ci.yml?branch=main&style=flat-square&label=CI%20(macOS%20%2B%20Windows)" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Platforms-macOS%20(Universal)%20%C2%B7%20Windows-2DD4BF?style=flat-square" alt="支持平台：macOS (Universal) · Windows" />
  <img src="https://img.shields.io/badge/Host%20Mutation-Zero%20(Lossless%20CDP)-9B72CB?style=flat-square" alt="零宿主文件修改（无损 CDP 注入）" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-GPL--3.0-F59E0B?style=flat-square" alt="License: GPL-3.0" />
  </a>
</p>

<h1 align="center">Orca Prism Suite</h1>

<p align="center">
  为 <strong>macOS 与 Windows 版 Orca</strong> 打造的 100% 无损 CDP 光学视觉套件：熏黑磨砂玻璃、WebGL2 交互着色器、实时流式生成遥测、液态物理配额水柱与多主题双萌宠。
</p>

<p align="center">
  <sub>致敬与改编自优秀开源项目 <a href="https://github.com/RMvdesi/obsidian-prism"><strong>RMvdesi/obsidian-prism</strong></a>（GPL-3.0），面向 macOS 与 Windows 版 Orca 进行深度移植与二次扩展。</sub>
</p>

---

## 官方宣传片（中文版 · 1080p）

<p align="center">
  <a href="https://github.com/Fishkiller111/orca-prism-suite/blob/main/docs/assets/promo/zh/orca-prism-promo-zh-1080p.mp4">
    <img src="docs/assets/promo/zh/poster-zh.jpg" alt="Orca Prism Suite 官方宣传片（中文版 · 1080p）" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/Fishkiller111/orca-prism-suite/blob/main/docs/assets/promo/zh/orca-prism-promo-zh-1080p.mp4"><strong>在 GitHub 查看（中文版 · 1080p）</strong></a>
  ·
  <a href="https://raw.githubusercontent.com/Fishkiller111/orca-prism-suite/main/docs/assets/promo/zh/orca-prism-promo-zh-1080p.mp4"><strong>直接下载 MP4（中文版）</strong></a>
  ·
  <a href="https://github.com/Fishkiller111/orca-prism-suite/blob/main/docs/assets/promo/en/orca-prism-promo-en-1080p.mp4"><strong>纯英文版（English · 1080p）</strong></a>
</p>

---

## 核心亮点

- **100% 无损 CDP 运行时注入**：通过 Chromium DevTools Protocol（`--remote-debugging-port=0`）无损注入 `index.html`、`space.html` 与 `popout.html`。**绝不修改、拆包或污染原版 `Orca.app` 或 `Orca.exe`。**
- **终端用户零 Node.js 环境依赖**：macOS 通用包 `Orca Prism.app` 与 Windows 无黑框 GUI 启动器 `OrcaPrism.exe` 均内置无感回退机制——未安装 Node.js &gt;= 22 时自动复用 Orca 自带的 Electron Node 运行时（`ELECTRON_RUN_AS_NODE=1`）。
- **实时 WebGL2 光学渲染**：交互式 ASCII 字符矩阵波纹场、底部自下而上渐变主题极光、300 Hz 棱镜描边高光、丝滑光标、流式羽毛柔化与前景点击光环。
- **内置 SHA-256 自动更新器**：支持在 **Settings → Appearance（外观）** 或 CLI 中一键检查更新、预览 Release 说明、SHA-256 校验与原子备份回滚。
- **冷启动自动接管守护**：默认开启 `autoBridgeColdLaunch`（可在外观设置栏切换 **重开自动接管**），当用户直接重开原版 `Orca.app` / `Orca.exe` 或官方自动更新重启时，守护进程自动无损附加 Prism，且绝不中断已运行的活跃会话。

---

## 9 套内置深色主题（含 3 款典藏 APEX 旗舰主题）

所有内置主题均严格遵循熏黑深色规范（`mode: "dark"`），随附 512×512 液态玻璃圆角方形应用图标（`src/themes/assets/icons/<id>.png`），并通过 `#orca-prism-theme-vars` 实现零闪烁、不中断对话流的原地热切换。

| 主题 ID | 主题名称 | 主色调板 | 萌宠与阶位 | 专属按钮交互光效（Button FX） |
| :--- | :--- | :--- | :--- | :--- |
| `warhammer-chaos` ⭐ **典藏 APEX** | **战锤 40K · 6 大阵营子主题** (`Warhammer 40K`) | `#C9964A` `#C026D3` `#C81E2B` `#130B15` | `L3` 六阵营独立立绘矩阵（`chaos-daemons`、`khorne`、`nurgle`、`tzeentch`、`slaanesh`、`imperium-astartes`）（`sprite-pack` PNG） | `chaos-warp-forge` — **旗舰定制**：6 套超高清 2×–3× 精雕阵营外框（内置 12 种离屏程序化材质纹理；**混沌未分四神合璧**四角雕饰、四象限 78px 八芒星与零串色全局四神光谱渐变，恐虐锯齿铜斧与解剖黄铜颅骨，纳垢双遍 80 节点蔓藤，奸奇星盘与高光全视之眼，色孽玫瑰金与多面紫水晶，帝皇 88px 三层羽翼双头鹰与压纹红蜡纤维纯净印记）+ **四神交替 / 亚空间裂隙**点击特效 |
| `bloodborne` ⭐ **典藏 APEX** | **血源诅咒 · 4 大典藏子主题** (`Bloodborne`) | `#B81D2B` `#C4A470` `#C8D3E6` `#16141D` | `L3` 四大子主题独立立绘矩阵（`yharnam-paleblood`、`beasts-scourge`、`outer-gods`、`great-ones`）（`sprite-pack` PNG） | `paleblood-hunt` — **旗舰定制**：4 套超高清 2× 精雕外框（八角锻铁猎人印记领环与 C² 凝血触手、360° 三层 C¹ 摇曳狼毛配四角与上下中轨染血弯爪及慢滴动脉血珠、星辰钟楼银星盘与角膜灵视之眼、双遍编织 80 节点珠光渊海触手与珊瑚骨冠）+ 血符斩击 / 三连兽爪血痕 / 彼岸呼唤星爆 / 伊碧塔丝先兆点击特效 |
| `cyberpunk-2077` ⭐ **典藏 APEX** | **赛博朋克 2077 · 4 大典藏子主题** (`Cyberpunk 2077`) | `#FCEE0A` `#FF003C` `#00F0FF` `#181526` | `L3` 四大子主题独立立绘矩阵（`night-city` 默认、`edgerunners-1`、`edgerunners-2`、`phantom-liberty`）（`sprite-pack` PNG） | `cyber-glitch` — **旗舰定制**：4 套截然不同的 2× 高清 HUD 外框架构（2077 本体 `RELIC // 2077` 生物芯片甲框、边缘行者 1 倾斜斯安威斯坦脊柱残影框、边缘行者 2 `● REC` 盗播取景器框、往日之影 FIA 铆接装甲与黑墙裂隙框）+ 4 套专属物理点击特效 |
| `obsidian` | **黑曜棱镜** (`Obsidian Prism`) | `#669DF6` `#9B72CB` `#EA4335` `#FBBC04` | `L1` 像素蟹 (`pixel-rig`) | `prism-refraction` — 300 Hz 棱镜折光描边与指针聚光 |
| `vampire` | **暗夜吸血鬼** (`Crimson Nocturne`) | `#E11D48` `#9333EA` `#FB7185` `#FDE68A` | `L2` 吸血鬼伯爵 × 暗夜小蝙蝠 (`pixel-custom`) | `blood-moon` — 猩红血月心跳辉光与哥特边框 |
| `ember` | **炽焰琥珀** (`Ember Caldera`) | `#FF541C` `#DC2626` `#FF8533` `#FFA84C` | `L2` 烈焰火龙 × 熔岩火山 (`pixel-custom`) | `forge-ember` — 炽焰熔岩聚光、龙息斜掠光束与猩红橙脉冲描边 |
| `sakura-noir` | **樱夜灵狐** (`Sakura Noir`) | `#F472B6` `#C084FC` `#FB7185` `#FDE047` | `L2` 樱狐 (`pixel-custom`) | `sakura-shimmer` — 夜樱紫棠流光微闪 |
| `cyber-jade` | **翡翠深海** (`Cyber Jade`) | `#2DD4BF` `#38BDF8` `#34D399` `#A7F3D0` | `L3` 翡翠锦鲤 (`sprite-pack` SVG) | `cyber-scan` — 深海生物荧光声呐脉冲 |
| `aurum-sovereign` | **黑金纪元** (`Aurum Sovereign`) | `#E8C468` `#F8E4A8` `#B89038` `#D4AF37` | `L2` 曜金大亨猫 × 黑金星浮艇 (`pixel-custom`) | `aurum-gild` — 24K 香槟金聚光、金砖斜掠高光与主权金库双层倒角 |

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/obsidian.png" alt="黑曜棱镜主题" width="100%" />
      <br />
      <strong>黑曜棱镜 (Obsidian Prism)</strong> — 冷冽青紫熏黑玻璃、像素蟹 (<code>L1</code>)、WebGL2 ASCII 涟漪与地平线极光
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/vampire.png" alt="暗夜吸血鬼主题" width="100%" />
      <br />
      <strong>暗夜吸血鬼 (Crimson Nocturne)</strong> — 猩红血月自下而上辉光、吸血鬼伯爵 × 暗夜小蝙蝠 (<code>L2</code>)
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/ember.png" alt="炽焰琥珀主题" width="100%" />
      <br />
      <strong>炽焰琥珀 (Ember Caldera)</strong> — 火山玄武岩与炽烈橙红熔岩光晕、烈焰火龙 × 熔岩火山 (<code>L2</code>)
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/sakura-noir.png" alt="樱夜灵狐主题" width="100%" />
      <br />
      <strong>樱夜灵狐 (Sakura Noir)</strong> — 夜樱紫棠氛围、手绘像素樱狐 (<code>L2</code>)
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/cyber-jade.png" alt="翡翠深海主题" width="100%" />
      <br />
      <strong>翡翠深海 (Cyber Jade)</strong> — 深海生物荧光青碧辉光、动态 SVG 翡翠锦鲤帧动画包 (<code>L3</code>)
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/aurum-sovereign.png" alt="黑金纪元主题" width="100%" />
      <br />
      <strong>黑金纪元 (Aurum Sovereign)</strong> — 碳黑奢华玻璃与 24K 香槟金辉光、曜金大亨猫 × 黑金星浮艇 (<code>L2</code>)
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/warhammer-chaos.png" alt="战锤 40K 混沌未分典藏版主题" width="100%" />
      <br />
      <strong>战锤 40K · 混沌未分四神合璧 · 典藏 APEX (Four-Gods Chaos Undivided)</strong> — 恐惧之眼黑曜暗影基底，四角集结<strong>混沌四神</strong>（左上恐虐战斧颅骨锁链、左下纳垢铜绿枯萎藤蔓、右上奸奇 24 刻度星盘晶柱、右下色孽 3D 玫瑰金棘刺紫水晶），搭配四象限 78px <strong>混沌八芒星</strong>、四神四角卡片装饰、隔离于单神阵营的<strong>全局四神光谱渐变</strong>（极光/标题/引用/气泡/卡片/标签/侧栏/按钮）及 4 位 L3 恶魔伴侣（另内置 5 套单神/帝皇热切换子主题）
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/warhammer-fx.png" alt="战锤 40K 四神合璧混沌祭坛、四神交替裂隙点击特效与四位恶魔伴侣" width="100%" />
      <br />
      <strong>战锤 40K · 四神合璧混沌祭坛与交替点击特效（Four-Gods Altar &amp; Click Burst）</strong> — 基于 12 种离屏程序化材质纹理打造的超高清 2×–3× 精雕外框、四象限 78px 混沌八芒星、四角混沌四神专属构件、四神对话卡片装饰、全局四神光谱渐变、<code>chaos-warp-forge</code> 光效与四神交替爆发点击特效
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/cyberpunk-2077.png" alt="赛博朋克 2077 夜之城典藏版主题" width="100%" />
      <br />
      <strong>赛博朋克 2077 · 四大典藏子主题 · 典藏 APEX（默认：2077 夜之城本体）</strong> — 标志性 2077 游戏本体赛博黄（<code>#FCEE0A</code>）× 武侍猩红（<code>#FF003C</code>）× 全息青（<code>#00F0FF</code>）Relic 生物芯片 HUD 与 4 位 L3 伴侣（V × 强尼·银手 × 朱迪 × 亚当·重锤），另内置 3 套可热切换子主题：<strong>边缘行者 1</strong>、<strong>边缘行者 2</strong> 与 <strong>往日之影</strong>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/bloodborne.png" alt="血源诅咒典藏版主题" width="100%" />
      <br />
      <strong>血源诅咒 · 亚楠苍白之血 · 典藏 APEX (Yharnam Paleblood)</strong> — 午夜黑曜与凝血深红明暗对比、八角锻铁猎人印记领环与黑曜紫罗兰 C² 触手及 Beer-Lambert 凝血渗出、统一子主题文本配色，配备 4 位写实手绘 L3 伴侣立绘（梦境人偶 × 古神 × 信使提灯 × 亚楠猎人；另内置 3 套可热切换血源子主题）
    </td>
  </tr>
</table>

---

## 典藏子主题体系 &amp; 统一文本配色同步（共 14 套内置子主题：战锤 40K × 6 · 血源诅咒 × 4 · 赛博朋克 2077 × 4）

典藏 APEX 旗舰主题全面支持 **内置及外置即放即用（`themes/subthemes/<motherId>/*.json`）子主题机制**（通过 `mother:subId` 标识）。可在 **设置 → 外观 → 典藏子主题** 栏一键切换，或使用 CLI（`node bin/orca-prism.mjs theme set cyberpunk-2077:phantom-liberty`）。

全部 **14 套内置典藏子主题**（**6 大战锤 40K 阵营**、**4 大血源诅咒子主题** 与 **4 大赛博朋克 2077 子主题**）均在完整保留母版熏黑布局的前提下，实现 **萌宠矩阵、超高清精雕外框、按钮调色板、点击特效、应用图标以及统一子主题文本与 UI 强调色** 的零残留原地热切换——动态同步 Markdown 标题、加粗强调、正文暖冷色温、行内代码胶囊、链接、引用块、用户气泡、改动文件卡、输入框光标/选区/占位符、激活标签页、侧边栏高亮及模型思考档位（`XHigh`）文字，同时严格保持深色对比度与零残留卸载。

<p align="center">
  <img src="docs/assets/details/warhammer-subthemes.png" alt="战锤 40K — 六大阵营子主题、专属精雕外框与阵营文本配色展示" width="100%" />
</p>

| 战锤子主题 ID | 阵营名称 | 超高清 2×–3× 精雕外框（12 种程序化纹理）与特效特征 | 阵营专属萌宠矩阵（`L3`） |
| :--- | :--- | :--- | :--- |
| `chaos-daemons` | **混沌未分 · 四神合璧** (`Chaos Undivided`) | 四角集结**混沌四神**（左上恐虐战斧/颅骨/锁链、左下纳垢铜绿枯萎藤蔓、右上奸奇 24 刻度星盘晶柱、右下色孽 3D 玫瑰金棘刺紫水晶）、四象限 78px 混沌八芒星、四神对话卡片角饰、四神交替点击爆发与隔离于单神阵营的**全局四神光谱渐变**（覆盖极光、标题、引用、气泡、卡片、标签页、侧边栏与按钮） | 放血鬼 × 纳垢灵 × 粉红惧妖 × 色孽欲魔 |
| `khorne` | **恐虐** (`Khorne`) | 45° 锯齿黄铜战斧角甲、3D 锻铁锁链、解剖级黄铜颅骨与熔炉余烬 | 放血鬼 × 恐虐猎犬 × 嗜血狂魔 |
| `nurgle` | **纳垢** (`Nurgle`) | 锈蚀铜绿青铜、双遍 80 节点 C² 枯萎蔓藤、三环疫印与漂浮孢子 | 纳垢灵 × 瘟疫使者 × 大不净者 |
| `tzeentch` | **奸奇** (`Tzeentch`) | 反向双旋 24 刻度黄金星盘、虹彩水晶立柱与高光全视之眼 | 粉红惧妖 × 奸奇烈焰魔 × 万变魔君 |
| `slaanesh` | **色孽** (`Slaanesh`) | 巴洛克玫瑰金棘刺卷草、多面切工紫水晶宝石与丝缎流光 | 色孽欲魔 × 色孽魔兽 × 守密者 |
| `imperium-astartes` | **帝皇星际战士** (`Imperium Space Marines`) | 倒角极限战士钴蓝与黄金陶钢装甲、哥特扶壁、88px 三层羽翼双头鹰徽、压纹红蜡纤维纯净印记与帝国双头鹰图标 | 原铸星际战士 × 终结者连长 × 伺服颅骨 × 救赎者无畏 |

<p align="center">
  <img src="docs/assets/details/bloodborne-subthemes.png" alt="血源诅咒 — 四大典藏子主题、超高清 2x 精雕外框与子主题文本配色展示" width="100%" />
</p>

| 血源子主题 ID | 子主题名称 | 超高清 2× 精雕外框与特效特征 | 子主题专属萌宠矩阵（`L3`） |
| :--- | :--- | :--- | :--- |
| `yharnam-paleblood` | **亚楠苍白之血**（默认） | 八角锻铁猎人印记领环、黑曜紫罗兰 C² 触手、Beer-Lambert 凝血渗出与锯肉刀血符斩击特效 | 梦境人偶 × 古神 × 信使提灯 × 亚楠猎人 |
| `beasts-scourge` | **野兽瘟疫** (`Scourge of Beasts`) | 四周全周长 360° 三层 C¹ 摇曳缠结狼毛、四角及上下中轨抓握的染血弯爪、避让悬浮胶囊的低矮咆哮兽颚卡扣、错峰慢滴 Beer-Lambert 动脉血珠与三连兽爪动脉血痕特效 | 圣职者野兽 × 阿梅利亚主教 × 渴血兽 |
| `outer-gods` | **外神降临** (`Outer Gods`) | 星辰钟楼镂空银制星盘表盘、拟真高光角膜灵视之眼、哥特星穹彩窗壁柱、苍白之血月蚀轨道徽章与「彼岸的呼唤」星光迸发特效 | 月神 × 亚米达拉 × 星界使者 |
| `great-ones` | **古神低语** (`Great Ones`) | 双遍编织 80 节点珠光渊海青紫 C² 触手、嵌 99 灵视金瞳的钙化珊瑚骨冠、卡丽尔符文石柱、分叉伊碧塔丝骨扇徽章与「伊碧塔丝的先兆」涌动特效 | 宇宙之女伊碧塔丝 × 愚笨蜘蛛罗姆 × 科斯的孤儿 |

<p align="center">
  <img src="docs/assets/details/cyberpunk-subthemes.png" alt="赛博朋克 2077 — 四大典藏子主题、2x 战术 HUD 外框与子主题文本配色展示" width="100%" />
</p>

| 赛博朋克 2077 子主题 ID | 子主题名称 | 超高清 2× 战术 HUD 外框与物理点击特效特征 | 子主题专属萌宠矩阵（`L3`） |
| :--- | :--- | :--- | :--- |
| `night-city` | **夜之城本体**（默认） | 经典 2077 本体配色（赛博黄 `#FCEE0A` × 武侍猩红 `#FF003C` × 全息青 `#00F0FF`）、45° 倒角装甲护翼配斜向警示刻纹、`RELIC // 2077` 生物芯片顶徽、Relic 故障六边形锁定点击特效与对应气泡/文件卡角饰 | V · 雇佣兵 × 强尼·银手 × 朱迪 × 亚当·重锤 |
| `edgerunners-1` | **边缘行者 1** (`Edgerunners S1`) | Trigger 斯安威斯坦酸黄（`#FCEE0A`）× 电光青（`#00F0FF`）× 酸柠绿（`#39FF14`）、22° 倾斜推进翼护角配三重残影、7 节斯安威斯坦脊椎波纹顶徽与斯安威斯坦残影速度线点击特效 | 大卫 × 露西 × 丽贝卡 × 曼恩 |
| `edgerunners-2` | **边缘行者 2** (`Edgerunners S2`) | 暗夜黑色电影品红（`#FF1F7D`）× 警示猩红（`#FF3B30`）× 电光紫罗兰（`#A855F7`）、90° 直角光学取景框（`⌜ ⌝ ⌞ ⌟`）、脉冲 `● REC` 盗播指示灯与动态音浪条及快门切片点击特效 | 威克·金斯利 × 塔莉娅·杨 × 全息摄录无人机（悬浮）× 暗夜黑客 |
| `phantom-liberty` | **往日之影** (`Phantom Liberty`) | 狗镇 × FIA 黑墙猩红（`#FF1744`）× 战术琥珀金（`#F59E0B`）× 装甲钢灰（`#94A3B8`）、三铆钉阶梯式 FIA 装甲护角配蔓延黑墙数据裂隙、六边形 FIA/黑墙核心盾徽与黑墙破碎红魔方点击特效 | 百灵鸟 × 所罗门·李德 × 库尔特·汉森 × 奇美拉机甲蛛 |

---

## 核心细节特写展示

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/bloodborne-fx.png" alt="血源诅咒典藏版专属特效：亚楠祭坛作曲框、锯肉刀血符斩击与苍白猎杀光效" width="100%" />
      <br />
      <strong>血源诅咒 · 典藏版专属特效（Yharnam Paleblood Flagship FX）</strong> — 锻铁与氧化古铜雅南哥特祭坛外框、6 条紧扣外框上下穿插缠绕的湿润古神触手与接缝渗血/缓滴动脉血珠、气泡与文件卡四角 2x 高清古神触手与凝血装饰、冷钢锯肉刀血符斩击（<code>blood-rune-slash</code>）、<code>paleblood-hunt</code> 交互光效与 4 位 L3 写实立绘伴侣
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/cyberpunk-fx.png" alt="赛博朋克 2077 夜之城本体 Relic 生物芯片 HUD 与故障点击特效" width="100%" />
      <br />
      <strong>赛博朋克 2077 · 夜之城 Relic HUD 与故障点击特效（Night City 2077 Flagship FX）</strong> — 2× 高精度 <code>RELIC // 2077</code> 生物芯片战术 HUD 外框（赛博黄 <code>#FCEE0A</code> × 武侍猩红 <code>#FF003C</code> × 全息青 <code>#00F0FF</code>、45° 倒角警示护翼与气泡/文件卡 Relic 角饰）、Relic 故障六边形锁定物理点击特效（<code>sandevistan-glitch</code>）与 4 位 L3 夜之城伴侣（V × 强尼·银手 × 朱迪 × 亚当·重锤），另可一键热切换 3 套子主题
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/mascot-stack.png" alt="可拖拽与叠罗汉萌宠" width="100%" />
      <br />
      <strong>可拖拽与头顶叠罗汉萌宠</strong>
      <br />
      <sub>在输入栏上方直接按住拖拽任意萌宠并叠放到伙伴头顶（如图：暗夜小蝙蝠稳稳停在吸血鬼伯爵头顶，配合底部猩红光晕）。</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/quota-vials.png" alt="WebGL2 液态物理配额水柱" width="100%" />
      <br />
      <strong>WebGL2 液态物理配额水柱</strong>
      <br />
      <sub>点击输入栏底部 <code>5h</code> 配额胶囊，即可弹出双列 WebGL2 流体力学水柱，实时呈现 5 小时与周配额液面波动与气泡。</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/token-telemetry.png" alt="实时 Token 生成速率遥测" width="100%" />
      <br />
      <strong>实时 Token 速率与示波器弹窗</strong>
      <br />
      <sub>完全基于真实 DOM 流式增量实测（绝不虚构速率）：实时 <code>tok/s</code>、首字延迟 TTFT、峰值速率、示波器曲线及近期轮次历史。</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/button-fx.png" alt="主题专属按钮光效与点击涟漪" width="100%" />
      <br />
      <strong>主题专属按钮光效与点击涟漪</strong>
      <br />
      <sub>单 <code>rAF</code> 事件委托驱动指针聚光（<code>--orca-mx</code>/<code>--orca-my</code>）、激活态主题心跳辉光，以及前景多层扩散点击涟漪。</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/settings-appearance.png" alt="设置外观面板" width="100%" />
      <br />
      <strong>设置 → 外观面板（主题切换、典藏子主题与自动更新）</strong>
      <br />
      <sub>零闪烁 3×3 主题切换卡片、典藏子主题切换条（共 14 套内置子主题：战锤 40K 6 大阵营、血源诅咒 4 大子主题与赛博朋克 2077 4 大子主题）、一键 <strong>设为 Orca 图标</strong>、<strong>重开自动接管</strong> 开关，以及内置 SHA-256 版本检查与一键更新栏。</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/icon-picker.png" alt="卡片内直选 Orca 应用图标" width="100%" />
      <br />
      <strong>原生卡片内直选主题图标（免文件弹窗）</strong>
      <br />
      <sub>直接嵌入 Orca 原生「应用图标」卡片内：点击任意主题图标零弹窗直改 Dock 与窗口图标，支持 <strong>跟随主题自动切换</strong> 开关。</sub>
    </td>
  </tr>
</table>

---

## 快速开始与下载

前往 **[GitHub Releases](https://github.com/Fishkiller111/orca-prism-suite/releases/latest)** 下载最新安装包：

### macOS（Universal 通用架构 `arm64 + x86_64`）

1. 下载 **`Orca-Prism-macOS.dmg`**，打开后将 **`Orca Prism.app`** 拖入 **`Applications`（应用程序）**。
2. 双击运行 **`Orca Prism.app`**（无需安装 Node.js，自动回退使用 Orca 内置 Electron 运行时）。
   - 首次启动会自动将运行时同步至 `~/Library/Application Support/orca-prism/`，加载 `io.fishkiller.orca-prism` LaunchAgent，并携带 `--remote-debugging-port=0` 启动 `/Applications/Orca.app`。
   - 若新 Mac 上 Gatekeeper 提示未验证开发者，右键 `Orca Prism.app` → **打开**，或执行 `xattr -cr "/Applications/Orca Prism.app"`。

### Windows（免管理员安装器 &amp; 绿色便携版）

- **安装器（推荐）**：下载 **`Orca-Prism-Windows-Setup.exe`** 直接运行。安装于当前用户目录 `%LOCALAPPDATA%\Orca Prism`（**免 UAC 管理员权限**、**零 Node.js 依赖**），自动注册静默开机启动项 `HKCU\...\Run\OrcaPrismDaemon`，无黑框启动 `OrcaPrism.exe`。
- **便携版**：解压 **`Orca-Prism-Windows.zip`** 至任意目录，双击 **`OrcaPrism.exe`** 即可使用（也可运行 `install.bat` 安装至用户目录并生成桌面/开始菜单快捷方式）。
- 所有配置与自定义主题均保存在 `%APPDATA%\orca-prism\`，升级时 **100% 完整保留**。

### 开发者源码安装与构建

**macOS**（需要 Node.js &gt;= 22 及 `/Applications/Orca.app`）：
```bash
git clone https://github.com/Fishkiller111/orca-prism-suite.git
cd orca-prism-suite
bash scripts/install.sh
```

**Windows**（需要 PowerShell、MinGW `gcc`/`windres` 或 MSVC `cl`/`rc`，制作安装器另需 Inno Setup 6 `iscc.exe`）：
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/build-win.ps1
# 生成 dist/Orca-Prism-Windows.zip、dist/Orca-Prism-Windows-Setup.exe、dist/windows-manifest.json
```

**macOS 发行包 / DMG 打包**：
```bash
npm run build:dmg      # 生成 dist/Orca-Prism-macOS.dmg
npm run build:release  # 生成 .dmg、.app.zip、runtime.tar.gz、SHA256SUMS.txt、latest.json
```

---

## 内置自动更新

- **图形界面**：打开 **Orca → 设置 → 外观** 查看当前版本，开启 **自动检查更新**，点击 **检查更新** 预览更新日志并一键完成 SHA-256 校验、原子备份、覆盖安装与守护进程重启。
- **更新源与代理**：免 Token 直连 GitHub Public Releases（`latest.json` 优先，支持 GitHub Releases API 回退），并自动读取系统代理（macOS `scutil --proxy`、Windows `HKCU\...\Internet Settings` 及 `curl`）。

---

## 自定义主题（`L1` / `L2` / `L3` 与 PNG/SVG 萌宠）

将自定义 `.json` 主题放入对应目录即可热加载：
- **macOS**：`~/Library/Application Support/orca-prism/themes/`（APEX 典藏子主题可放入 `themes/subthemes/<motherId>/*.json`）
- **Windows**：`%APPDATA%\orca-prism\themes\`（APEX 典藏子主题可放入 `themes\subthemes\<motherId>\*.json`）

系统强制校验深色模式（`mode: "dark"`）、路径越界安全限制及 SVG 清洗，并支持三级萌宠能力：
- **`L1` (`pixel-rig`)**：内置双像素伙伴矩阵（`crab`、`r:c1,d1`、`campfire` 及调色盘覆盖）。
- **`L2` (`pixel-custom`)**：自定义像素矩阵角色（通过 `mascot.species` 定义 `palette` 与 `frames.idle/typing/working/sleep`）。
- **`L3` (`sprite-pack`)**：多状态 SVG 或 PNG 序列帧动画包（通过 `mascot.states` 定义帧率与尺寸）。

加载前可使用 CLI 校验主题合法性：
```bash
node bin/orca-prism.mjs theme validate /path/to/my-theme.json
```

---

## CLI 命令参考

```bash
node bin/orca-prism.mjs version [--json]
node bin/orca-prism.mjs status [--json]
node bin/orca-prism.mjs inject
node bin/orca-prism.mjs remove
node bin/orca-prism.mjs watch

# 自动更新命令
node bin/orca-prism.mjs update --check [--json]
node bin/orca-prism.mjs update [--yes] [--force] [--feed <url>] [--no-restart] [--json]

# 主题与应用图标命令
node bin/orca-prism.mjs theme list [--json]
node bin/orca-prism.mjs theme set <id> [--json]                  # 支持 mother:subId（如 warhammer-chaos:khorne）
node bin/orca-prism.mjs theme validate <file> [--json]
node bin/orca-prism.mjs theme icon [--json]
```

---

## 配置文件说明

配置文件位于 `~/Library/Application Support/orca-prism/config.json`（macOS）或 `%APPDATA%\orca-prism\config.json`（Windows）：

```json
{
  "theme": "obsidian",
  "palette": "obsidian",
  "motionLevel": "ultra",
  "performanceMode": "balanced",
  "ambientIntensity": 1,
  "accentTone": "follow",
  "homeRipple": true,
  "prismRim": true,
  "convAura": true,
  "mascot": "crab",
  "smoothCaret": true,
  "streamFade": true,
  "glassmorphism": true,
  "hideVideoWallpaper": true,
  "contextVial": true,
  "effortSlider": true,
  "streamTelemetry": true,
  "clickRipple": true,
  "usageComponent": true,
  "autoCheckUpdates": true,
  "updateCheckIntervalHours": 6,
  "updateRepo": "Fishkiller111/orca-prism-suite",
  "updateFeedUrl": "",
  "includePrereleases": false,
  "orcaExePath": "",
  "autoBridgeColdLaunch": true,
  "coldLaunchWindowSeconds": 15,
  "autoSyncOrcaIcon": true
}
```

---

## 无损架构与干净卸载

- `vendor/obsidian-prism/`：自包含的核心光学着色器与物理动效引擎。
- `src/themes/` 与 `src/theme-resolver.mjs`：内置主题 JSON 目录、深色模式校验器、SVG 清洗器与用户主题加载器。
- `src/app-icon-sync.mjs`：主题 PNG/ICO/ICNS 图标导出与启动器快捷方式同步器。
- `src/orca-*.js` 与 `src/orca-prism.css`：Orca DOM 适配器、熏黑玻璃变量令牌及零残留卸载函数 `window.__orcaPrism.destroy()`。
- `src/cdp-client.mjs`、`src/bundle-builder.mjs`、`src/daemon.mjs`：零外部依赖 Node.js CDP 桥接、`DevToolsActivePort` 监听与实时热更新守护进程。
- `launcher/` 与 `installer/`：macOS 通用 `.app` 启动器、Windows 无黑框 Win32 `OrcaPrism.exe` 启动器与 Inno Setup 安装脚本。

**完全卸载**（全程不触碰原版 `Orca.app` 与 `Orca.exe`）：
- **macOS**：运行 `.dmg` 镜像内的 **`卸载 Orca Prism.command`**，或在源码目录执行 `./scripts/uninstall.sh`。
- **Windows**：通过 **Windows 设置 → 应用 → Orca Prism → 卸载**，或运行 `uninstall.bat` / `powershell -ExecutionPolicy Bypass -File scripts/uninstall-win.ps1`（附加 `-KeepConfig` 参数可保留 `config.json` 与 `themes\`）。

---

## 致敬原项目与开源协议

### 致敬上游项目（`RMvdesi/obsidian-prism`）

Orca Prism Suite 怀着诚挚敬意致敬 **[RMvdesi](https://github.com/RMvdesi)** 与开源项目 **[obsidian-prism](https://github.com/RMvdesi/obsidian-prism)**（`GPL-3.0-only`）。原项目在熏黑光学美学、WebGL2 ASCII 字符矩阵波纹与地平线极光着色器、300 Hz GPU 棱镜描边、浅水物理配额水柱、丝滑打字光标、流式排版动效以及像素双萌宠物理引擎上的开创性工程实践，构成了本项目的核心光学与动效基石。

### 独立衍生与跨平台扩展范围

Orca Prism Suite 是面向 **macOS 与 Windows 版 Orca** 的独立 **GPL-3.0** 衍生与跨平台适配项目。在保留 [`vendor/obsidian-prism/`](vendor/obsidian-prism/) 核心引擎的基础上，本项目独立新增了：
- 零外部依赖的 **Orca CDP 桥接层**（支持 `index.html`、`space.html`、`popout.html` 无损注入与零残留卸载）
- **9 套内置深色主题**（三款典藏 APEX 旗舰领衔，共 **14 套内置子主题**：**战锤 40K 六阵营子主题版** × **血源诅咒四大子主题版** × **赛博朋克 2077 四大子主题版**），配备统一子主题文本配色同步与支持 SVG 安全清洗的 `L1` / `L2` / `L3` **自定义主题及子主题引擎**
- **设置 → 外观面板**（支持零闪烁原地切换主题与**主题配套应用图标**导出）
- **全主题通用萌宠拖拽与头顶叠罗汉**交互
- **原生 macOS `.dmg` 与 Windows `.exe` 启动器及安装器**（终端用户零 Node.js 环境依赖）
- **内置 SHA-256 自动更新器**（支持原子备份与失败自动回滚）

### 上游开源致谢与协议

- **核心上游基础**：[`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) — Copyright (C) 2026 RMvdesi（`GPL-3.0-only`）。
- **承接的上游 MIT 开源启发与致谢**（完整声明保留于 [`vendor/obsidian-prism/THIRD_PARTY_NOTICES.md`](vendor/obsidian-prism/THIRD_PARTY_NOTICES.md)）：
  - [`0DNANCY/agy-claude-style`](https://github.com/0DNANCY/agy-claude-style)（MIT）
  - [`wp3171216237/dsh-TUI`](https://github.com/wp3171216237/dsh-TUI)（MIT）
  - [`Nwflower/dsh-claude-style`](https://github.com/Nwflower/dsh-claude-style)
  - [`LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)（MIT）
- **开源协议**：本项目严格遵照 **GNU General Public License v3.0 (`GPL-3.0-only`)** 开源，详见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 与 [vendor/obsidian-prism/THIRD_PARTY_NOTICES.md](vendor/obsidian-prism/THIRD_PARTY_NOTICES.md)。
