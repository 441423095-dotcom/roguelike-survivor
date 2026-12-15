# 《忍者村保卫战》扩展设计：20 波 + 无尽模式

素材都在仓库 `src/art/` 四个库文件里（每个素材带 name/path/w/h/data，文件头有加载说明）：
- `fx-library.js`：72 个特效
- `actor-library.js`：152 张角色/怪物/Boss 动画图（四方向行走，行序 下/上/左/右）
- `item-library.js`：417 个道具图标
- `ui-library.js`：413 个 UI 与地形图

原则：新敌人、新物品、特效全部从这四个库里取，不再用 emoji，不下载新素材。只加载用到的素材，没用到的不要打包进游戏。

## 一、波次结构（共 20 波，之后无尽）

- 每波 60-90 秒，波间进商店；第 5/10/15/20 波是 Boss 波（小怪减半，Boss 出场有横幅+音效）。
- 难度曲线：敌人数量和血量随波次涨，玩家靠商店和升级跟上；每 5 波是一个台阶（新敌人类型+Boss），台阶之间给喘息。
- 第 20 波打完显示通关结算，可选择进入无尽模式：波次继续编号，敌人血量/速度/数量持续缩放，每 5 波随机一个 Boss，奖励金币递增，直到死亡结算。

| 波次 | 新登场敌人（素材名） | 说明 |
|---|---|---|
| 1 | Slime 史莱姆 | 基础怪，慢速近战 |
| 2 | SpiderRed 红蜘蛛 | 快速冲锋 |
| 3 | Mushroom 蘑菇怪 | 血厚慢速 |
| 4 | BlueBat 蓝蝙蝠 | 飞行，绕过障碍直扑 |
| 5 | Boss: GiantFrog 巨蛙长老 | 跳跃砸地（落地岩石特效） |
| 6 | LanternRed 灯笼妖 | 远程吐火球 |
| 7 | Snake 蛇 | 走 S 形，难瞄准 |
| 8 | Skull 骷髅 | 死亡后 2 秒复活一次（半血） |
| 9 | KappaGreen 河童 | 靠近时加速 |
| 10 | Boss: GiantSlime 巨型史莱姆 | 分裂：半血分裂成 4 个小史莱姆 |
| 11 | Spirit 幽灵 | 半透明，周期性无敌 1 秒 |
| 12 | Octopus 章鱼 | 喷墨减速玩家 |
| 13 | Eye 独眼怪 | 激光蓄力后直线射击（有预警线） |
| 14 | Beast 红毛兽 | 冲锋撞击 |
| 15 | Boss: TenguRed 红天狗 | 飞行 Boss，俯冲+扇风弹幕 |
| 16 | Dragon 小龙 | 喷火扇形 |
| 17 | Cyclope 独眼精英 | 精英怪，掉宝箱 |
| 18 | TRex 霸王龙 | 超高血量慢速，踩踏震屏 |
| 19 | 全种类混合 + 精英率上升 | 决战前夜 |
| 20 | Boss: DemonCyclop 独眼魔王 | 多阶段：弹幕→召唤小怪→狂暴加速 |
| 21+ | 无尽模式 | 随机组合+数值缩放，每 5 波随机 Boss（DragonBlue/GiantRedSamurai/GiantSpirit 等轮换） |

已有敌人（史莱姆/红蜘蛛/红毛兽/灯笼妖/蓝蝙蝠/独眼精英/宝鼠）保留，按上表重新排登场顺序。宝鼠（Mouse）全程低概率出现，击杀掉大量金币。

## 二、新物品（图标取自 item-library，命名与介绍如下）

| 物品名 | 图标素材 | 介绍（商店显示） | 效果 |
|---|---|---|---|
| 火遁卷轴 | Items/Object/ScrollFire | 展开即燃，火势不等人。 | 火焰武器伤害+20%，燃烧持续+1秒 |
| 冰遁卷轴 | Items/Object/ScrollIce | 寒气逼人，脚步都慢了。 | 冰冻减速效果+15% |
| 雷遁卷轴 | Items/Object/ScrollThunder | 天雷滚滚，专劈扎堆的。 | 雷电连锁目标+1 |
| 土遁卷轴 | Items/Object/ScrollRock | 脚下生刺，寸步难行。 | 地刺/岩石类伤害+25% |
| 葫芦酒 | Items/Object/Gourd | 喝一口，胆气壮三分。 | 最大生命+20，移速+5% |
| 铜镜 | Items/Object/Mirror | 妖怪最怕照镜子。 | 10% 概率反弹投射物 |
| 沙漏 | Items/Object/Hourglass | 时间站在你这边。 | 技能冷却-10% |
| 金钥匙 | Items/Treasure/GoldKey | 宝箱见了都要让路。 | 宝箱奖励+50% |
| 银杯 | Items/Treasure/SilverCup | 村长家的传家宝。 | 每波结束+10 金币 |
| 生命药水 | Items/Potion/LifePot | 苦是苦了点，管用。 | 立即回 30% 生命（主动） |
| 牛奶壶 | Items/Potion/MilkPot | 长身体的时候。 | 每波回复 5 点生命 |
| 骰子·二十面 | Items/Object/Dice 20 | 运气也是实力的一部分。 | 暴击率+8% |
| 排箫 | Items/Object/PanFlute | 吹起来，妖怪都犯困。 | 全场敌人移速-8% |
| 钱袋 | Items/Object/MoneyBag | 沉甸甸的，听个响。 | 金币获取+15% |
| 骷髅头 | Items/Object/Skull | 以毒攻毒。 | 中毒伤害+30% |
| 水壶 | Items/Object/Water | 浇花也浇妖怪。 | 水系/植物系特效范围+20% |

已有道具保留，图标统一换成 item-library 里的对应图；名字太现代的（能量电容、地雷发生器、黑洞发生器、弹链等）改成忍者风命名，key 不变、存档兼容。

## 三、特效归属（哪个武器/物品造成什么特效）

特效取自 fx-library，按下表接；同屏特效设上限，满屏时优先保留命中特效，拖尾可降级。

| 来源 | 特效素材 | 触发时机 |
|---|---|---|
| 火焰武器/火遁卷轴 | Elemental/Flam | 命中燃烧 |
| 爆炸武器（爆裂弹/起爆纸鹤/地雷） | Elemental/Explosion + Smoke/SmokeCircular | 爆炸瞬间+烟雾余烬 |
| 雷电武器/雷遁卷轴 | Elemental/Thunder | 落雷命中 |
| 冰冻武器/冰遁卷轴 | Elemental/Ice + Ice/SpriteSheetFlake | 命中冰晶+雪花飘落 |
| 毒/植物武器 | Elemental/Plant | 命中藤蔓 |
| 土遁/地刺 | Elemental/RockSpike | 地刺冒出 |
| 水系/水壶 | Elemental/WaterPillar | 水柱喷涌 |
| 近战挥砍（铁扇/苦无近战） | Attack/SlashCurved、Attack/CutDouble | 挥砍弧光 |
| 爪击类敌人/召唤兽 | Attack/Claw、Attack/ClawDouble | 抓挠命中 |
| 护盾类道具 | Magic/Shield/SpriteSheetBlue | 护盾展开/抵挡 |
| 光环类道具（排箫等） | Magic/Aura | 角色脚下光环 |
| 升级/合成进化 | Magic/Circle/SpriteSheetOrange + Magic/Spark | 升级光圈+火花 |
| Boss 出场/死亡 | Magic/Spirit + Smoke/Smoke | 灵魂升起+烟雾 |
| 击杀普通敌人 | Particle/Spark、Particle/Leaf 等小粒子 | 死亡小爆点，按敌人类型选 |
| 雨雪天气（如有） | Particle/Rain、Particle/Snow | 环境粒子 |

打击感配套：屏幕震动（爆炸/Boss 技能）、命中顿帧（暴击/击杀精英）、伤害数字（普通白/暴击黄/中毒绿/燃烧橙）。

## 四、验收标准

1. 20 波完整可打通，第 20 波后能进无尽模式，结算正常。
2. 新敌人按表登场，动画四方向正确，不倒着走。
3. 商店能刷到新物品，图标/名字/介绍与上表一致，效果生效。
4. 特效按归属表触发，满屏不糊、不明显掉帧。
5. 三种尺寸（390x844 / 820x1180 / 360x740）下商店与战斗界面无遮挡、无重叠，卡片说明全可见。
