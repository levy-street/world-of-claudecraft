// Deed name / desc / title locale table for zh_CN (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  cmb_balgath: {
    name: '工头不再',
    desc: '将埋葬工头送回他的坟冢。',
  },
  cmb_balgath_ten: {
    name: '坟冢留不住',
    desc: '击败埋葬工头十次。',
  },
  cmb_point_taken: {
    name: '一矛中的',
    desc: '在征召营训练场熄灭稻草工头的灯笼，让它的木板承受实打实的攻击。',
  },
  dgn_olen_buttress: {
    name: '守住城墙',
    desc: '击败骑士指挥官奥伦，且其回弹壁盾从未击中第二名玩家。',
  },
  dgn_ossick_moored: {
    name: '安全港湾',
    desc: '击败狱卒奥西克，且无人被拖入溺亡之坑。',
  },
  dgn_vael_beacon: {
    name: '灯塔之光',
    desc: '击败缚雾者维尔，且未引爆任何雾影。',
  },
  dgn_turretback: {
    name: '驱逐令',
    desc: '击败海难船长，且无人被幽灵舷炮齐射击中。',
  },
  dgn_selthe_pitch: {
    name: '声声和谐',
    desc: '击败唱诗母塞尔瑟，每次合唱均由两人或以上分担，且独唱从未触及其他人。',
  },
  dgn_colossus_mirror: {
    name: '击碎镜面',
    desc: '击败潮镜巨像，且每个倒影均在出现后 15 秒内被击碎。',
  },
  dgn_ysolei_high_and_dry: {
    name: '滴水不沾',
    desc: '击败伊索蕾，溺月化身，且无人被她的潮汐冲击击中。',
  },
  dgn_mere_hydra: {
    name: '三首俱灭',
    desc: '在 10 秒的时间差内杀死湖泊九头蛇的全部三个头颅。',
  },
  dgn_crypt_knellwyrm: {
    name: '毫发未焦',
    desc: '击败丧钟巨龙，且无人被它的火葬扫射烧伤。',
  },
  dgn_turnkey_cage: {
    name: '牢笼困不住我们',
    desc: '击败牢狱钥匙官，且无人被铁笼碾压。',
  },
  dgn_beastmaster_apart: {
    name: '保持距离',
    desc: '击败獠牙领主驯兽师及其巨型美洲豹，且兽群羁绊生效的总时间少于 10 秒。',
  },
  dgn_gorgebloom_clean: {
    name: '除草能手',
    desc: '击败噬花，且没有任何荆棘幼芽长出。',
  },
  dgn_zulgar_uncaught: {
    name: '从未被捕',
    desc: '击败盆地之声祖尔加，且无人受到撕咬重伤。',
  },
  dgn_great_saurian: {
    name: '巨兽倾覆',
    desc: '在 20 秒的时间差内击败巨型蜥脚兽及其驮轿巫咒师。',
  },
  dgn_korgath_all_chains: {
    name: '仁慈的终结',
    desc: '击败被缚者科加斯，并打断他的全部四条锁链。',
  },
  dgn_korgath_still_bound: {
    name: '锁链仍固',
    desc: '在英雄难度击败被缚者科加斯，且至少两条锁链始终未被打断。',
  },
  dgn_velkhar_cold: {
    name: '冰冷慰藉',
    desc: '击败大死灵法师维尔卡，且没有任何复生骨行者第二次站起。',
  },
  dgn_korzul_thin_ice: {
    name: '如履薄冰',
    desc: '击败墓龙科祖尔，且湖面的十九块冰板中至少十二块未破碎。',
  },
  dgn_sledge_tusker: {
    name: '冰冷货物',
    desc: '击败拖橇巨牙兽，且无人被它的践踏击中。',
  },
  dgn_drowned_temple_cantor: {
    name: '最后的诗节',
    desc: '在苍白唱诗班最后的领唱陪伴下，击败伊索蕾，溺月化身。',
    title: '唱诗班的见证者',
  },
  dgn_marrow_tidy: {
    name: '整洁的教堂墓园',
    desc: '击败司事马罗，且每个敞开之墓均放置在钟庭边缘。',
  },
  dgn_lady_nobody_hanging: {
    name: '无人悬而未决',
    desc: '击败寒骨夫人，且她从未从冰封之拥中摔落任何人。',
  },
  dgn_ilvane_hush: {
    name: '归于寂静',
    desc: '击败领唱者伊尔凡，且她的空洞挽歌从未击中任何人。',
  },
  dgn_morthen_candlelight: {
    name: '烛火长明',
    desc: '击败唤墓者莫森，并在其不息护盾出现后 20 秒内重新点燃全部四支追思蜡烛。',
  },
  exp_arcane_calligraphy: {
    name: '稳健的笔触',
    desc: '在东溪谷完成奥术书法。',
  },
  exp_arcane_calligraphy_gold: {
    name: '星光写就',
    desc: '在“奥术书法”中获得黄金评级。',
    title: '符文召唤者',
  },
  exp_dawnhold_castle: {
    name: '花园中敞开的门',
    desc: '造访晨曦堡，漫步于它洒满阳光的花园厅堂。',
  },
  exp_the_last_keep: {
    name: '寂静厅堂',
    desc: '步入最后的堡垒，走过它寂静的厅堂。',
  },
  pvp_bg_first_capture: {
    name: '旗帜在手',
    desc: '在荆谷原野夺取一面旗帜。',
  },
  pvp_bg_first_win: {
    name: '荆谷首胜',
    desc: '赢得一场荆谷原野战场。',
  },
  pvp_bg_wins_25: {
    name: '荆谷守护者',
    desc: '赢得25场荆谷原野战场。',
    title: '旗手',
  },
  pvp_bg_captures_100: {
    name: '百面战旗',
    desc: '生涯累计在荆谷原野夺取100面旗帜。',
  },
  dgn_rift: {
    name: '裂隙行者',
    desc: '击败裂隙的楼层首领，清除该裂隙。',
  },
  dgn_rift_s_rank: {
    name: '裂隙君主',
    desc: '清除一个S级裂隙，这是裂隙传送门能够生成的最高难度等级。',
  },
  dgn_helper_helper: {
    name: '援手',
    desc: '在已持有本次副本战利品锁定的情况下，协助队伍击败团队副本或英雄地下城的最终首领10次。',
    title: '援手',
  },
  dgn_helper_assistant: {
    name: '助手',
    desc: '在已持有本次副本战利品锁定的情况下，协助队伍击败团队副本或英雄地下城的最终首领25次。',
    title: '助手',
  },
  dgn_helper_oathkeeper: {
    name: '守誓者',
    desc: '在已持有本次副本战利品锁定的情况下，协助队伍击败团队副本或英雄地下城的最终首领50次。',
    title: '守誓者',
  },
  dgn_helper_lightbearer: {
    name: '执光者',
    desc: '在已持有本次副本战利品锁定的情况下，协助队伍击败团队副本或英雄地下城的最终首领100次。',
    title: '执光者',
  },
  dgn_helper_selfless: {
    name: '无私者',
    desc: '在已持有本次副本战利品锁定的情况下，协助队伍击败团队副本或英雄地下城的最终首领250次。',
    title: '无私者',
  },
  dgn_riftforged: {
    name: '裂隙锻造',
    desc: '锻造你的第一枚裂隙锻造之戒。',
  },
  dgn_bound_to_the_beyond: {
    name: '与彼岸相系',
    desc: '将裂隙锻造之戒升级为传说品质的超凡之戒。',
  },
  dgn_flawless_resonance: {
    name: '完美共鸣',
    desc: '在超凡之戒的全部四个插槽中镶嵌SS级或更高等级的宝石。',
  },
  dgn_transcendence: {
    name: '超凡',
    desc: '在超凡之戒的全部四个插槽中镶嵌SSS级宝石。',
  },
  dgn_master_of_the_rift: {
    name: '裂隙大师',
    desc: '达成“裂隙锻造”“与彼岸相系”“完美共鸣”和“超凡”。',
    title: '裂隙大师',
  },
  col_reliquary_rank_2: {
    name: '战利品保管者',
    desc: '在圣物库达到策展人等级 2（收录 10 件不同圣物）。',
    title: '战利品保管者',
  },
  col_reliquary_rank_3: {
    name: '编目师',
    desc: '在圣物库达到策展人等级 3（收录 25 件不同圣物）。',
    title: '编目师',
  },
  col_reliquary_rank_4: {
    name: '首席策展人',
    desc: '在圣物库达到策展人等级 4（收录 50 件不同圣物）。',
    title: '首席策展人',
  },
  col_reliquary_rank_5: {
    name: '永恒的战利品',
    desc: '在圣物库达到策展人等级 5（收录 100 件不同圣物）。',
  },
  pvp_honor_sergeant: {
    name: '破阵者',
    desc: '生涯累计获得10,000点荣誉。花费荣誉不会剥夺你的军阶。',
    title: '破阵者',
  },
  pvp_honor_knight_lieutenant: {
    name: '掠野者',
    desc: '生涯累计获得40,000点荣誉，那是一整个赛季真枪实弹的战争。',
    title: '掠野者',
  },
  pvp_honor_field_marshal: {
    name: '战冠者',
    desc: '生涯累计获得150,000点荣誉。在任何王国都十分罕见，理应如此。',
    title: '战冠者',
  },
  col_reliquary_complete: {
    name: '圣物库大全',
    desc: '将角色能够保有的圣物库中每一件圣物收录在册。此后目录再增添，也不会收回这份记录。',
    title: '宝库策展人',
  },
  col_reliquary_conquerors: {
    name: '征服者书架',
    desc: '将圣物库征服者书架上的每一件圣物收录在册。此后目录再增添，也不会收回这份记录。',
    title: '破库者',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: '点亮尼思拉克西斯',
    desc: '点亮圣物库的“英雄：尼思拉克西斯团队副本”页面。',
    title: '尼思拉克西斯之光',
  },
  col_reliquary_illum_thunzharr: {
    name: '点亮桑扎尔',
    desc: '点亮圣物库的“桑扎尔，觉醒之峰”页面。',
    title: '桑扎尔之光',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: '点亮圣所',
    desc: '点亮圣物库的“英雄：墓龙圣所”页面。',
    title: '圣所之光',
  },
  chr_drakemaw_broodlord: {
    name: '碎卵者',
    desc: '在满是龙卵的巢穴中击杀一头龙喉巢主，挺过它的怒吼、顺劈与烈焰。',
  },
  chr_maw_matriarch: {
    name: '长空归寂',
    desc: '在龙喉上空的火山口栖地中，击杀辛德拉蕾丝，龙喉之母。',
  },
  chr_frostveil_gatherer: {
    name: '梯田收获',
    desc: '在Frostveil采集一处矿脉、一片木料和一块草药地。',
  },
  chr_frostveil_first_cast: {
    name: '山湖初冰',
    desc: '在Frostveil水域钓上一条鱼。',
  },
  chr_amberfall_gatherer: {
    name: 'Amberfall的收获',
    desc: '在Amberfall采集一处矿脉、一片木料和一块草药地。',
  },
  chr_amberfall_first_cast: {
    name: '大沼泽之获',
    desc: '在Amberfall水域钓上一条鱼。',
  },
  chr_nightbloom_gatherer: {
    name: '梦中收获',
    desc: '在Nightbloom采集一处矿脉、一片木料和一块草药地。',
  },
  chr_nightbloom_first_cast: {
    name: '月泉涟漪',
    desc: '在Nightbloom水域钓上一条鱼。',
  },
  chr_wraithwood_gatherer: {
    name: '树冠下的收获',
    desc: '在Wraithwood采集一处矿脉、一片木料和一块草药地。',
  },
  chr_wraithwood_first_cast: {
    name: '镜湾一投',
    desc: '在Wraithwood水域钓上一条鱼。',
  },
  chr_palmreach_gatherer: {
    name: '棕榈滩收获',
    desc: '在Palmreach采集一处矿脉、一片木料和一块草药地。',
  },
  chr_palmreach_first_cast: {
    name: '蓝宝石潟湖垂钓',
    desc: '在Palmreach水域钓上一条鱼。',
  },
  chr_evergarden_gatherer: {
    name: '花坛馈赠',
    desc: '在Evergarden采集一处矿脉、一片木料和一块草药地。',
  },
  chr_evergarden_first_cast: {
    name: '花瓣池一投',
    desc: '在Evergarden水域钓上一条鱼。',
  },
  pvp_card_duel_first_win: {
    name: '以牌为规',
    desc: '在牌局大师处赢得一场纸牌对决。',
  },
  prog_first_steps: { name: '千里之行', desc: '达到2级，在漫漫长路上迈出你的第一步。' },
  prog_finding_your_feet: { name: '站稳脚跟', desc: '达到5级；荒野看上去已经小了一些。' },
  prog_double_digits: { name: '迈入两位数', desc: '达到10级，解锁你的天赋。' },
  prog_the_long_middle: { name: '漫长中途', desc: '达到15级。' },
  prog_level_cap: { name: '会当凌绝顶', desc: '达到20级，也就是等级上限。' },
  prog_well_rested: { name: '养精蓄锐', desc: '在旅店中安顿下来，直到获得休息经验。' },
  prog_talented: { name: '花得其所', desc: '花费你的第一点天赋点。' },
  prog_specialized: { name: '志向已定', desc: '选择一门专精，并习得它的招牌技能。' },
  prog_deep_roots: { name: '根深蒂固', desc: '将一点天赋点投入最后一排的天赋。' },
  prog_full_build: {
    name: '六行俱全',
    desc: '在同一套配置的六行天赋中各选择一个选项。',
  },
  prog_veteran: { name: '老兵', desc: '生涯累计获得250,000点经验。', title: '老兵' },
  prog_champion: { name: '冠军', desc: '生涯累计获得500,000点经验。', title: '冠军' },
  prog_paragon: { name: '典范', desc: '生涯累计获得1,000,000点经验。', title: '典范' },
  prog_mythic: { name: '神话', desc: '生涯累计获得2,500,000点经验。', title: '神话' },
  prog_eternal: { name: '永恒', desc: '生涯累计获得5,000,000点经验。', title: '永恒' },
  prog_prestige: { name: '从头再来', desc: '达到等级上限，再次填满经验条，获得转生1阶。' },
  prog_prestige_5: { name: '积习难改', desc: '达到转生5阶。' },
  prog_prestige_10: { name: '永动不息', desc: '达到转生10阶。' },
  prog_first_harvest: { name: '田野的馈赠', desc: '采收你的第一处采集点。' },
  prog_mining_100: { name: '血脉藏矿', desc: '采矿熟练度达到100点。' },
  prog_logging_100: { name: '直取心木', desc: '伐木熟练度达到100点。' },
  prog_herbalism_100: { name: '草甸之主', desc: '草药学熟练度达到100点。' },
  prog_master_gatherer: {
    name: '采集大师',
    desc: '任意三种采集行业的熟练度达到100点。',
  },
  prog_first_craft: { name: '亲手所制', desc: '完成你的第一次成功制造。' },
  prog_craft_specialist: {
    name: '独门手艺',
    desc: '将任意一门工艺的技能提升至75点，解锁它的专精特长。',
  },
  prog_around_the_ring: { name: '环行百艺', desc: '在五门不同的工艺上各达到25点技能。' },
  cmb_first_blood: { name: '第一滴血', desc: '击败你的第一个敌人。' },
  cmb_slayer: { name: '杀戮者', desc: '击败1,000个敌人。' },
  cmb_legion_of_one: { name: '一人军团', desc: '击败10,000个敌人。' },
  cmb_heavy_hitter: { name: '势大力沉', desc: '累计造成500,000点伤害。' },
  cmb_critical_eye: { name: '致命慧眼', desc: '打出500次致命一击。' },
  cmb_giantslayer: { name: '屠巨者', desc: '对一个至少比你高出五级的敌人打出最后一击。' },
  cmb_first_fall: { name: '掸土再战', desc: '迎来你的第一次死亡；再强的英雄也难免此劫。' },
  dgn_hollow_crypt: { name: '破墓者', desc: '在空洞墓穴中击败唤墓者莫森。' },
  dgn_sunken_bastion: { name: '雾散缚解', desc: '在沉没堡垒中击败缚雾者维尔。' },
  dgn_drowned_temple: { name: '月沉水底', desc: '在溺亡神殿中击败“伊索蕾，溺月化身”。' },
  dgn_gravewyrm_sanctum: { name: '地底之龙', desc: '在墓龙圣所中击败墓龙科祖尔。' },
  dgn_hollow_crypt_heroic: {
    name: '英雄：空洞墓穴',
    desc: '在英雄难度的空洞墓穴中击败唤墓者莫森。',
  },
  dgn_sunken_bastion_heroic: {
    name: '英雄：沉没堡垒',
    desc: '在英雄难度的沉没堡垒中击败缚雾者维尔。',
  },
  dgn_drowned_temple_heroic: {
    name: '英雄：溺亡神殿',
    desc: '在英雄难度的溺亡神殿中击败“伊索蕾，溺月化身”。',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: '英雄：墓龙圣所',
    desc: '在英雄难度的墓龙圣所中击败墓龙科祖尔。',
  },
  dgn_nythraxis: { name: '灾祸不再', desc: '穿过封印的王室之门，击败“尼思拉克西斯，荆峰之灾”。' },
  dgn_nythraxis_heroic: {
    name: '英雄：灾祸不再',
    desc: '在英雄难度下击败“尼思拉克西斯，荆峰之灾”。',
  },
  dgn_thornpeak_rounds: { name: '例行巡礼', desc: '通关空洞墓穴、沉没堡垒、溺亡神殿与墓龙圣所。' },
  dgn_deepward: { name: '深境尽守', desc: '在英雄难度下征服每一座地下城、团队副本以及两处探秘。' },
  dgn_mark_circuit: { name: '全线贯通', desc: '在同一天内从全部四座英雄难度地下城赢得英雄徽记。' },
  dgn_boss_clears_50: { name: '五十重门', desc: '击败50个地下城最终首领。' },
  dgn_morthen_flawless: {
    name: '尸骨无存',
    desc: '在英雄难度下击败唤墓者莫森，全程无一名队友死亡。',
  },
  dgn_morthen_trio: { name: '三人敌墓', desc: '以三名或更少的玩家击败唤墓者莫森。' },
  dgn_olen_arc: {
    name: '侧身避镰',
    desc: '击败骑士指挥官奥伦，且他的收割弧斩从未击中当前目标以外的任何人。',
  },
  dgn_vael_thralls: { name: '绝不为奴', desc: '击败缚雾者维尔时，他召来的溺亡奴仆已尽数被斩。' },
  dgn_ysolei_moonspawn: { name: '月孽尽除', desc: '击败伊索蕾时，她召来的月之孽生已尽数被斩。' },
  dgn_ysolei_flawless: {
    name: '眼中无泪',
    desc: '在英雄难度下击败“伊索蕾，溺月化身”，全程无一名队友死亡。',
  },
  dgn_velkhar_bonewalkers: {
    name: '长眠勿起',
    desc: '击败大死灵法师维尔卡，且所有复生骨行者都在他倒下之前被摧毁。',
  },
  dgn_korzul_flawless: {
    name: '屠龙者',
    desc: '在英雄难度下击败墓龙科祖尔，全程无一名队友死亡。',
    title: '屠龙者',
  },
  dgn_sanctum_speed: {
    name: '圣所竞速',
    desc: '在你的队伍进驻墓龙圣所后的15分钟内击败墓龙科祖尔。',
  },
  dgn_nythraxis_gravebreaker: {
    name: '绝不称臣',
    desc: '击败尼思拉克西斯，且他的碎墓从未击中当前目标以外的任何人。',
  },
  dgn_nythraxis_wardens: {
    name: '护符石守护者',
    desc: '击败尼思拉克西斯，且每一次不死之怒都在落下之前被破除。',
  },
  dgn_nythraxis_deathless: {
    name: '我们才是不死者',
    desc: '在英雄难度下击败“尼思拉克西斯，荆峰之灾”，全程无一名团队成员死亡。',
    title: '不死者',
  },
  cmb_thunzharr: { name: '山岳倾颓', desc: '在风暴岩击倒“桑扎尔，觉醒之峰”。' },
  cmb_thunzharr_unbroken: {
    name: '碎峰者',
    desc: '击倒“桑扎尔，觉醒之峰”，从你的第一击到他的最后一息全程不死。',
    title: '碎峰者',
  },
  cmb_thunzharr_ten: { name: '屠山成习', desc: '将“桑扎尔，觉醒之峰”击倒十次。' },
  dlv_reliquary: { name: '圣物库探路人', desc: '通关坍塌的圣物库。' },
  dlv_reliquary_heroic: { name: '英雄：坍塌的圣物库', desc: '以英雄级通关坍塌的圣物库。' },
  dlv_litany: { name: '噤声连祷', desc: '通关溺亡连祷。' },
  dlv_litany_heroic: { name: '英雄：溺亡连祷', desc: '以英雄级通关溺亡连祷。' },
  dlv_lore_journal: { name: '页边批注', desc: '解锁探秘日志的全部五条记录。' },
  dlv_companion_max: { name: '深处有友', desc: '将一位探秘伙伴培养至最高阶。' },
  dlv_companions_both: {
    name: '双灯同明',
    desc: '将侍僧泰莎与艾达·芦手两位探秘伙伴都培养至最高阶。',
  },
  dlv_clears_50: { name: '五十英寻', desc: '完成 50 次探秘。' },
  dlv_solo_heroic: {
    name: '二人成军',
    desc: '在没有其他玩家的情况下通关一场英雄级探秘，只有你和你的伙伴。',
  },
  dlv_tumbler_premium: {
    name: '锁簧之道，臻于大成',
    desc: '以最高赌注开启一只设有护符封印的圣物库宝箱，仅此一次尝试，完美无误。',
  },
  dlv_rite_flawless: { name: '一字不差', desc: '完成溺亡圣物库仪式，全程没有一处失误。' },
  dlv_varric_ringers: {
    name: '钟声止息',
    desc: '击败执事万德里克时，他唤起的每一个丧葬鸣钟者都已先行伏诛。',
  },
  dlv_nhalia_bells: {
    name: '止钟人',
    desc: '击败“娜哈莉亚修女，溺亡的圣歌”，且没有任何队员被鸣钟击中。',
    title: '止钟人',
  },
  chr_vale_chapter_i: {
    name: '溪谷编年史·第一章',
    desc: '完成绍尔编年史的第一章：办完东溪的最初差事，摸清溪谷的山川地势，初尝这里的行当滋味。',
  },
  chr_vale_chapter_ii: {
    desc: '完成绍尔编年史的第二章：剿灭强盗、鱼人和矿洞害兽，并勇闯圣物库。',
    name: '溪谷编年史·第二章',
  },
  chr_vale_chapter_iii: {
    name: '溪谷编年史·全卷',
    desc: '见证溪谷故事的始末：揭穿唤墓者的真面目，涤净空洞墓穴，将溪谷每一个恶名之敌尽数讨灭。',
    title: '溪谷之子',
  },
  chr_vale_gatherer: { name: '靠山吃山', desc: '在东溪谷采集一处矿脉、一片林木与一丛草药。' },
  chr_vale_first_cast: { name: '镜湖有物', desc: '在东溪谷的水域钓起一条鱼。' },
  chr_vale_packbreaker: { name: '破群者', desc: '在 10 秒内斩杀 3 只森林狼。' },
  chr_vale_cup_debut: {
    name: '铜桶新秀',
    desc: '在母猪场参加一场野猪球比赛并触球。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  chr_vale_rares: {
    name: '溪谷群凶',
    desc: '斩杀东溪谷的五大恶名之敌：老灰颚、莫格、隧道之王格里克斯、维尔兰队长与缚魂者玛尔德雷克。',
  },
  chr_marsh_chapter_i: {
    name: '泥沼编年史·第一章',
    desc: '完成奥斯里克·芬恩编年史的第一章：响应芬桥集结令，守住堤道，摸清沼泽的地势轮廓。',
  },
  chr_marsh_chapter_ii: {
    name: '泥沼编年史·第二章',
    desc: '完成奥斯里克·芬恩编年史的第二章：焚净寡妇蛛，安葬溺亡死者，钓起鳕鱼教父，并闯过溺亡连祷。',
  },
  chr_marsh_chapter_iii: {
    name: '泥沼编年史·全卷',
    desc: '见证沼泽故事的始末：捣毁邪教营地，在沉没堡垒中让缚雾者噤声，将雾中每一个恶名之敌尽数讨灭。',
    title: '泥沼之子',
  },
  chr_marsh_gatherer: { name: '芬桥采撷', desc: '在泥沼湿地采集一处矿脉、一片林木与一丛草药。' },
  chr_marsh_unburst: {
    name: '不要站在孢子里',
    desc: '斩杀 8 只沼泽臃肿兽，且从未被它们的腐蚀孢子爆裂波及。',
  },
  chr_marsh_hush_the_mending: {
    name: '让医者噤声',
    desc: '在唤墓者营地中，抢在它照料的任何教徒倒下之前斩杀一名唤墓者医者。',
  },
  chr_marsh_rares: {
    name: '雾中恶名',
    desc: '斩杀泥沼湿地的三大恶名之敌：贪食者泥颚、溺亡者涝牙与娜莉娅修女。',
  },
  chr_peaks_chapter_i: {
    name: '荆峰编年史·第一章',
    desc: '完成赞茜编年史的第一章：肃清山脊道路，扫空地洞，认熟高望镇守的每一条山径。',
  },
  chr_peaks_chapter_ii: {
    name: '荆峰编年史·第二章',
    desc: '完成赞茜编年史的第二章：捣毁德罗格玛战争营地，参透正在苏醒的风暴，站上微光湖泛光之处。',
  },
  chr_peaks_chapter_iii: {
    name: '荆峰编年史·全卷',
    desc: '见证高山故事的始末：击溃龙誓，肃清墓龙圣所，扳倒觉醒之峰，将峭壁间每一个恶名之敌尽数讨灭。',
    title: '荆峰之子',
  },
  chr_peaks_sparring: { name: '城墙操练', desc: '对训练假人造成总计 1,000 点伤害。' },
  chr_peaks_glimmer_cast: { name: '水冷，光更冷', desc: '在微光湖钓起一条鱼。' },
  chr_peaks_moongate: { name: '穿过冰冷之门', desc: '踏入微光湖岸边的月门。' },
  chr_peaks_waking_witness: {
    name: '行走的高山',
    desc: '亲眼目睹“桑扎尔，觉醒之峰”阔步行于山间。',
  },
  chr_peaks_rares: {
    name: '刻在峭壁上的名字',
    desc: '斩杀荆峰高地的四大恶名之敌：铁脉工头、碎颅者布鲁托克、炽翼沃斯卡与髓王瓦尔卡斯。',
  },
  col_discovery_25: {
    name: '囤积鼠',
    desc: '发现 25 件不同的物品（一件物品在首次归你所有时即被计入）。',
  },
  col_discovery_75: { name: '喜鹊', desc: '发现 75 件不同的物品。' },
  col_discovery_150: { name: '珍奇柜', desc: '发现 150 件不同的物品。', title: '馆长' },
  col_discovery_250: { name: '万物名录', desc: '发现 250 件不同的物品。' },
  col_first_rare: { name: '一抹湛蓝', desc: '获得你的第一件稀有品质物品。' },
  col_first_epic: { name: '紫气东来', desc: '获得你的第一件史诗品质物品。' },
  col_first_legendary: { name: '橙心如意', desc: '获得你的第一件传说品质物品。' },
  col_set_vale_arcanist: { name: '溪谷奥法师装束', desc: '发现溪谷奥法师装束的每一个部件。' },
  col_set_boundstone_vanguard: { name: '缚石先锋', desc: '发现缚石先锋的每一个部件。' },
  col_set_greyjaw_stalker: { name: '灰颚潜猎者行装', desc: '发现灰颚潜猎者行装的每一个部件。' },
  col_set_deathlord: { name: '冢主战装', desc: '发现冢主战装的每一个部件。' },
  col_set_wyrmshadow: { name: '夜牙法衣', desc: '发现夜牙法衣的每一个部件。' },
  col_set_necromancers: { name: '哀织衣装', desc: '发现哀织衣装的每一个部件。' },
  col_set_crownforged: { name: '骨铸装束', desc: '发现骨铸装束的每一个部件。' },
  col_set_nighttalon: { name: '恐牙毛皮', desc: '发现恐牙毛皮的每一个部件。' },
  col_set_soulflame: { name: '魂焰装束', desc: '发现魂焰装束的每一个部件。' },
  col_set_stormcallers: { name: '唤风法衣', desc: '发现唤风法衣的每一个部件。' },
  col_seven_regalia: {
    name: '七重衣橱',
    desc: '发现全部七个史诗护甲系列的每一个部件。',
    title: '辉煌者',
  },
  col_true_colors: { name: '真我本色', desc: '穿着你职业默认之外的任意外观登场。' },
  col_all_slots: { name: '十一分讲究', desc: '让全部十一个装备栏位同时都有装备。' },
  col_quartermaster_buyout: { name: '老主顾', desc: '发现军需官维克斯所售的全部十件装备。' },
  col_glimmerfin: {
    name: '一线微光',
    desc: '钓起一条日辉锦鲤。',
  },
  col_full_creel: { name: '满载鱼篓', desc: '发现来自溪谷、湿地与高地水域的全部六种常见渔获。' },
  col_junk_drawer: { name: '杂物抽屉', desc: '发现 10 件不同的粗糙品质物品。' },
  pvp_arena_first_match: { name: '靴中黄沙', desc: '在灰烬竞技场打一场评级赛，任一组别皆可。' },
  pvp_arena_first_win: { name: '满场喝彩', desc: '在任一组别中赢下一场竞技场评级赛。' },
  pvp_arena_1v1_1600: { name: '竞技场挑战者', desc: '在竞技场1v1组别中将评级提升至1600。' },
  pvp_arena_1v1_1750: { name: '竞技场劲敌', desc: '在竞技场1v1组别中将评级提升至1750。' },
  pvp_arena_1v1_1900: {
    name: '角斗士',
    desc: '在竞技场1v1组别中将评级提升至1900。',
    title: '角斗士',
  },
  pvp_arena_2v2_1600: { name: '二人同心', desc: '在竞技场2v2组别中将评级提升至1600。' },
  pvp_arena_2v2_1750: { name: '绝命双煞', desc: '在竞技场2v2组别中将评级提升至1750。' },
  pvp_arena_2v2_1900: { name: '天作之合', desc: '在竞技场2v2组别中将评级提升至1900。' },
  pvp_duel_first_win: { name: '门外了断', desc: '赢得一场决斗。' },
  pvp_duel_grace: { name: '谦逊一课', desc: '输掉一场决斗，体面大致还在。' },
  pvp_vcup_first_match: {
    name: '踏上赛场',
    desc: '在母猪场打完一场野猪球比赛，不论胜负。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_first_win: {
    name: '首座奖杯',
    desc: '赢得一场评级野猪球比赛。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_wins_10: {
    name: '野猪球老手',
    desc: '赢得 10 场评级野猪球比赛。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_wins_25: {
    name: '野猪球传奇',
    title: '野猪球传奇',
    desc: '赢得 25 场评级野猪球比赛。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_first_goal: {
    name: '首开纪录',
    desc: '在评级野猪球比赛中射入一球。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_hat_trick: {
    name: '帽子戏法',
    desc: '在一场 3v3 或更高组别的评级野猪球比赛中射入三球。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_golden_goal: {
    name: '黄金一刻',
    desc: '射入决定评级野猪球比赛胜负的金球。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_first_save: {
    name: '一双稳手',
    desc: '在一场 3v3 或更高组别的评级野猪球比赛中担任守门员并完成一次扑救。只有足以考验接球手感的快速射门才计入，轻柔接球不计入。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_clean_sheet: {
    name: '此路不通',
    desc: '在一场 3v3 或更高组别的评级野猪球比赛中担任守门员，零封对手并获胜。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_vcup_guild_win: {
    name: '为了旗帜',
    desc: '在公会旗帜下参加并赢得一场评级野猪球比赛。野猪球比赛已不再开放，因此无法再新获得此成就。',
  },
  pvp_fiesta_first_bout: {
    name: '不请自来',
    desc: '完成一场 Fiesta 2v2 对局，不论胜负。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
  },
  pvp_fiesta_first_win: {
    name: '狂欢之魂',
    desc: '赢得一场 Fiesta 2v2 对局。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
  },
  pvp_fiesta_double: {
    name: '祸不单行',
    desc: '在四秒内完成两次 Fiesta 击倒。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
  },
  pvp_fiesta_shutdown: {
    desc: '击倒一名连胜三场或以上的 Fiesta 对手。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
    name: '扫兴大师',
  },
  pvp_fiesta_full_build: {
    desc: '在三波中都锁定一项强化，并赢得一场 Fiesta 对局。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
    name: '盛装出席',
  },
  pvp_fiesta_powerups: {
    desc: '至少各拾取一次四种圆环强化：速度恶魔、巨像、月靴和狂战士。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
    name: '样样来一份',
  },
  pvp_fiesta_five_kills: {
    name: '全场我来扛',
    desc: '在一场 Fiesta 对局中完成五次击倒。Fiesta 对局已不再出现在竞技场队列中，因此无法再新获得此成就。',
  },
  soc_first_party: { name: '结伴同行', desc: '与另一名玩家组成队伍。' },
  soc_full_house: { name: '满堂彩', desc: '以五人满编队伍通关一座地下城。' },
  soc_guild_joined: { name: '同旗之下', desc: '成为一个公会的成员。' },
  soc_guild_founded: { name: '创立者之笔', desc: '创立一个属于你自己的公会。' },
  soc_first_trade: { name: '公平交易', desc: '与另一名玩家完成一笔交易。' },
  soc_first_sale: { name: '开张大吉', desc: '领取你在世界市场首笔成交的货款。' },
  soc_steady_custom: { name: '细水长流', desc: '从你的世界市场销售中生涯累计收取10金币。' },
  soc_market_magnate: {
    name: '市场巨贾',
    desc: '从你的世界市场销售中生涯累计收取100金币。',
    title: '巨贾',
  },
  soc_by_ravens_wing: { name: '凭鸦之翼', desc: '寄出一封附带钱币或包裹的渡鸦邮件。' },
  soc_room_for_more: { name: '还能再装', desc: '购买你的第一次银行扩容。' },
  soc_gilded_strongbox: { name: '镀金保险箱', desc: '买下司库们愿意卖给你的每一次银行扩容。' },
  soc_meet_bursar: { name: '吾信费尔南多', desc: '前去拜会司库费尔南多，东溪镀金保险箱的看守人。' },
  soc_pocket_money: { name: '零花钱', desc: '生涯累计拾取1金币的钱币。' },
  soc_heavy_purse: { name: '沉甸甸的钱袋', desc: '生涯累计拾取10金币的钱币。' },
  soc_wyrms_hoard: { name: '巨龙的宝藏', desc: '生涯累计拾取100金币的钱币。' },
  soc_civic_duty: { name: '公民义务', desc: '分配你的第一个城镇专注点。' },
  exp_long_road_north: { name: '北上长路', desc: '造访全部三座主城：东溪、芬桥与高望。' },
  exp_vale_wayfarer: { name: '溪谷远行者', desc: '造访东溪谷的全部11处具名之地。' },
  exp_marsh_wayfarer: { name: '湿地远行者', desc: '造访泥沼湿地的全部8处具名之地。' },
  exp_peaks_wayfarer: { name: '高地远行者', desc: '造访荆峰高地的全部10处具名之地。' },
  exp_world_traveler: { name: '周游世界', desc: '赢得全部三个区域的远行者功绩。', title: '远行者' },
  exp_something_shiny: { name: '闪光之物', desc: '从地上捡起一件闪闪发光的物品。' },
  prog_guildsworn: {
    name: '誓艺者',
    desc: '向一个原型组合完成调谐，正式踏上它所代表的两门技艺之路。',
    title: '誓艺者',
  },
  exp_first_ore: {
    name: '镐遇石鸣',
    desc: '采集你的第一处矿石点。',
  },
  exp_first_timber: { name: '顺山倒！', desc: '采集你的第一处木材点。' },
  exp_first_herb: { name: '绿手指', desc: '采集你的第一处草药点。' },
  feat_era_cap: { name: '第一纪元之子', desc: '在第一纪元仍为当前纪元时达到20级。' },
  feat_book_complete: { name: '全书功成', desc: '赢得功绩之书中的每一项功绩。' },
  feat_brightwood_relic: { name: '铭记明木', desc: '保有一件旧日明木的遗物：棘皮皮衣或君主之冠。' },
  hid_saul_footnote: {
    name: '历史的注脚',
    desc: '缠了编年史者绍尔9次，中途未曾停歇。',
    title: '注脚',
  },
  hid_gilded_tour: { name: '镀金巡礼', desc: '与镀金保险箱的全部三家分号都做过生意。' },
  hid_fall_death: { name: '重力永胜', desc: '死于与地面的一场漫长对话。' },
  hid_keepers_toll_twice: { name: '看守者二度收账', desc: '在看守者的代价仍压在你身上时死去。' },
  hid_roll_hundred: { name: '天生一百', desc: '在一次普通的 /roll 中掷出完美的100点。' },
  hid_yumi_cheer: { name: '由美的头号粉丝', desc: '在比赛正酣时，于由美听得见的地方为她欢呼。' },
  hid_bountiful_coffer: { name: '紫色宝匣', desc: '赶在丰饶宝匣卡死之前将它撬开。' },
  hid_companion_save: { name: '有她看着呢', desc: '你的探秘伙伴把一名倒下的队友重新拉了起来。' },
  hid_codfather: { name: '加入家族', desc: '将鳕鱼教父从深沼浅滩中拖了上来。' },
  prog_crown_below: {
    name: '地底王冠',
    desc: '追随那顶王冠，从骸骨不宁的荒地一路走到尼思拉克西斯王的陵墓，将“灾祸之终”进行到底。',
  },
  prog_mere_at_rest: {
    name: '湖水安眠',
    desc: '陪守潮者翁德雷尔守望到底：唱诗班归于沉寂，苍盘者授首，溺月安然长眠。',
  },
  prog_callused_hands: {
    name: '磨出老茧',
    desc: '完成“人手一艺”，在东溪的各行手艺中磨出你的第一个老茧。',
  },
  prog_tools_of_the_trade: {
    name: '吃饭的家伙',
    desc: '在制作站完成一次制作。',
  },
  dgn_nythraxis_crypt: {
    name: '墓穴深藏之物',
    desc: '闯入废弃墓穴，从其守卫者手中取回墓穴钥石的上下两半与古老日记。',
  },
  chr_marsh_first_cast: { name: '苇丛藏鳗', desc: '在泥沼湿地的水域钓起一条鱼。' },
  prog_masterwright: {
    name: '杰作锻师',
    desc: '制作出你的第一件杰作，令整片区域都传颂这份匠心。',
    title: '杰作锻师',
  },
  prog_fishing_100: {
    name: '老渔翁',
    desc: '钓鱼熟练度达到100点。',
  },
  prog_master_angler: {
    name: '垂钓宗师',
    desc: '钓鱼熟练度达到200点，攀至垂钓技艺的绝顶。',
    title: '垂钓宗师',
  },
  prog_engineering_50: {
    name: '齿轮与弹簧',
    desc: '工程学技能达到50点。',
  },
  prog_alchemy_50: {
    name: '奇药异酿',
    desc: '炼金术技能达到50点。',
  },
  prog_cooking_50: {
    name: '老练厨师',
    desc: '烹饪技能达到50点。',
  },
  prog_leatherworking_50: {
    name: '制皮人的手艺',
    desc: '制皮技能达到50点。',
  },
  prog_tailoring_50: {
    name: '一针一线',
    desc: '裁缝技能达到50点。',
  },
  prog_enchanting_50: {
    name: '奥术微光',
    desc: '附魔技能达到50点。',
  },
  prog_weaponcrafting_50: {
    name: '锋刃与淬炼',
    desc: '武器锻造技能达到50点。',
  },
  prog_armorcrafting_50: {
    name: '锤砧与钢板',
    desc: '护甲锻造技能达到50点。',
  },
  prog_grandmaster_engineering: {
    name: '工程学宗师',
    desc: '工程学技能达到125点，登顶此门技艺的至高境界。',
    title: '工程学宗师',
  },
  prog_grandmaster_alchemy: {
    name: '炼金术宗师',
    desc: '炼金术技能达到125点，登顶此门技艺的至高境界。',
    title: '炼金术宗师',
  },
  prog_grandmaster_cooking: {
    name: '烹饪宗师',
    desc: '烹饪技能达到125点，登顶此门技艺的至高境界。',
    title: '烹饪宗师',
  },
  prog_grandmaster_leatherworking: {
    name: '制皮宗师',
    desc: '制皮技能达到125点，登顶此门技艺的至高境界。',
    title: '制皮宗师',
  },
  prog_grandmaster_tailoring: {
    name: '裁缝宗师',
    desc: '裁缝技能达到125点，登顶此门技艺的至高境界。',
    title: '裁缝宗师',
  },
  prog_grandmaster_enchanting: {
    name: '附魔宗师',
    desc: '附魔技能达到125点，登顶此门技艺的至高境界。',
    title: '附魔宗师',
  },
  prog_grandmaster_weaponcrafting: {
    name: '武器锻造宗师',
    desc: '武器锻造技能达到125点，登顶此门技艺的至高境界。',
    title: '武器锻造宗师',
  },
  prog_grandmaster_armorcrafting: {
    name: '护甲锻造宗师',
    desc: '护甲锻造技能达到125点，登顶此门技艺的至高境界。',
    title: '护甲锻造宗师',
  },
  col_pristine_vein: {
    name: '纯净矿脉',
    desc: '凿开一条纯净的矿脉，令整片区域都传扬这一发现。',
  },
  col_ancient_heartwood: {
    name: '远古心木',
    desc: '从倒下的古木中取出一段远古心木。',
  },
  col_moonlit_bloom: {
    name: '月光之花',
    desc: '在月光之花恰好绽放的瞬间将其采摘。',
  },
  col_perfect_specimen: {
    name: '完美标本',
    desc: '从猎获的野兽身上取下一份完美标本，不留半点割痕或瑕疵。',
  },
  soc_first_salvage: {
    name: '物尽其用',
    desc: '将一件装备拆解还原为原始材料。',
  },
  soc_salvage_50: {
    name: '拆解行家',
    desc: '将50件装备拆解还原为原始材料。',
  },
  dgn_wildheart_basin: { name: '盆地反击', desc: '在荒野之心盆地中击败盆地之声祖尔加。' },
  dgn_wildheart_basin_heroic: {
    name: '英雄：荒野之心盆地',
    desc: '在英雄难度的荒野之心盆地中击败盆地之声祖尔加。',
  },
  chr_peaks_gatherer: {
    name: '高地馈赠',
    desc: '在荆峰高地采集一处矿脉、一片林木与一丛草药。',
  },
  chr_marsh_rares_ii: {
    name: '暴食者，终得清算',
    desc: '斩杀暴食者蛆颚，泥沼湿地第四位恶名之敌，首次清算时被漏记在册。',
  },
  chr_peaks_rares_ii: {
    name: '峭壁上新刻的名字',
    desc: '斩杀老岩颚与碎片领主卡兹克斯，荆峰高地又两位恶名之敌，首次清算时被漏记在册。',
  },
  chr_gleamstag: {
    name: '从不先出手的传说',
    desc: '斩杀微光雄鹿，一头稀有而避世的精英，只有被逼入绝境才会出手。',
  },
  chr_hollow_rares: {
    name: '鹿群不忘',
    desc: '斩杀老髓壳与鹿群之首金辉角，帷幕幽谷的两位游荡稀有首领。',
  },
  chr_willowfen_gatherer: {
    name: '柳泽丰饶',
    desc: '在柳泽沼地采集一处矿脉、一片林木与一丛草药。',
  },
  chr_willowfen_first_cast: {
    name: '睡莲泽的涟漪',
    desc: '在柳泽沼地的水域钓起一条鱼。',
  },
  chr_galecrest_gatherer: {
    name: '海岬收成',
    desc: '在疾风崖采集一处矿脉、一片林木与一丛草药。',
  },
  chr_galecrest_first_cast: {
    name: '镜湖垂纶',
    desc: '在疾风崖的水域钓起一条鱼。',
  },
  chr_farshore_gatherer: {
    name: '岛上补给',
    desc: '在远岸采集一处矿脉、一片林木与一丛草药。',
  },
  chr_farshore_first_cast: {
    name: '海鸥知晓',
    desc: '在远岸的水域钓起一条鱼。',
  },
  prog_engineering_rare: {
    name: '精密工程',
    desc: '在工程学中制作你的第一件稀有品质物品。',
  },
  prog_alchemy_rare: {
    name: '稀世佳酿',
    desc: '在炼金术中制作你的第一件稀有品质物品。',
  },
  prog_cooking_rare: {
    name: '令人难忘的佳肴',
    desc: '在烹饪中制作你的第一件稀有品质物品。',
  },
  prog_leatherworking_rare: {
    name: '精细鞣制',
    desc: '在制皮中制作你的第一件稀有品质物品。',
  },
  prog_tailoring_rare: {
    name: '大师的针脚',
    desc: '在裁缝中制作你的第一件稀有品质物品。',
  },
  prog_weaponcrafting_rare: {
    name: '淬炼至光亮',
    desc: '在武器锻造中制作你的第一件稀有品质物品。',
  },
  prog_armorcrafting_rare: {
    name: '锻造至完美',
    desc: '在护甲锻造中制作你的第一件稀有品质物品。',
  },
  prog_jewelcrafting_rare: {
    name: '打磨至璀璨',
    desc: '在珠宝加工中制作你的第一件稀有品质物品。',
  },
  prog_jewelcrafting_50: {
    name: '琢面与花丝',
    desc: '珠宝加工技能达到50点。',
  },
  prog_grandmaster_jewelcrafting: {
    name: '珠宝加工宗师',
    desc: '珠宝加工技能达到125点，登顶此门技艺的至高境界。',
    title: '珠宝加工宗师',
  },
  prog_inscription_rare: {
    name: '笔精墨妙',
    desc: '在铭文中制作你的第一件稀有品质物品。',
  },
  prog_inscription_50: {
    name: '羽笔与颜料',
    desc: '铭文技能达到50点。',
  },
  prog_grandmaster_inscription: {
    name: '铭文宗师',
    desc: '铭文技能达到125点，登顶此门技艺的至高境界。',
    title: '铭文宗师',
  },
  prog_ready_for_an_adventure: {
    name: '整装待发',
    desc: '从试炼之滨毕业：完成岛上的每一堂课，然后敲响渡船铃回到东溪镇。',
  },
  soc_strongbox_outfitter: {
    name: '保险箱装备师',
    desc: '解锁你的第一个银行背包栏位。',
  },
  soc_four_bags_deep: {
    name: '四袋俱全',
    desc: '解锁银行的全部四个背包栏位。',
  },
  dgn_ignivar: {
    name: '使者陨落',
    desc: '在最后泉源熔炉击败"伊格尼瓦，末焰使者"。',
  },
  dgn_ignivar_heroic: {
    name: '英雄：使者陨落',
    desc: '在英雄难度下击败"伊格尼瓦，末焰使者"。',
  },
  dgn_varkhul: {
    name: '熔炉渐冷',
    desc: '在内环熔炉击败"末焰锻父瓦尔库尔"。',
  },
  dgn_varkhul_heroic: {
    name: '英雄：熔炉渐冷',
    desc: '在英雄难度下击败"末焰锻父瓦尔库尔"。',
  },
  dgn_varkhul_flawless: {
    name: '余烬不灭',
    desc: '在英雄难度下击败"末焰锻父瓦尔库尔"，全程无一名团队成员死亡。',
    title: '未焚者',
  },
  hid_forgebreaker: {
    name: '解放之泉',
    desc: '亲手锻造碎炉者，携带完成的战锤回到梅琳身边。',
  },
  col_set_bramblehide: {
    name: '鲁茨的荆棘皮甲',
    desc: '发现鲁茨的荆棘皮甲的每一个部件。',
  },
  col_deepest_cast: {
    desc: '获得Clockreel鱼竿，这是唯一能钓到最深处鱼获的鱼竿。',
    name: '最深一掷',
  },
  prog_first_planting: { desc: '在一块田畦里种下你的第一株作物。', name: '播种伊始' },
  chr_vale_first_harvest: {
    desc: '在东溪谷的一块田畦里采收你的第一株茁壮作物。',
    name: '谷地初果',
  },
  chr_marsh_first_harvest: {
    desc: '在泥沼湿地的一块田畦里采收你的第一株茁壮作物。',
    name: '泥炭新芽',
  },
  chr_peaks_first_harvest: {
    desc: '在荆峰高地的一块田畦里采收你的第一株茁壮作物。',
    name: '峭壁间的收成',
  },
  chr_evergarden_first_harvest: {
    desc: '在Evergarden的一块田畦里采收你的第一株茁壮作物。',
    name: '乐土方寸田',
  },
  col_golden_harvest: { desc: '收获一次黄金丰收，让整个区域都听见消息。', name: '金色丰收' },
  prog_farming_100: { desc: '耕作熟练度达到100点。', name: '丰收大师', title: '丰收大师' },
  col_farm_roster: { desc: '采收四座花园种出的每一种作物。', name: '田垄无遗' },
  prog_field_to_feast: {
    desc: '烹饪一顿顶级盛宴，让整个团队都能在这桌上用餐。',
    name: '从田间到盛宴',
  },
  prog_legendmaker: {
    desc: '用造物契据将一件臻至完美的作品提升为传奇，并为它取一个独一无二的名字。',

    name: '传奇缔造者',
  },
  exp_harbor_to_harbor: {
    name: '港口到港口',
    desc: '乘坐两条渡船各往返一次：东溪至月栖镇，烛港至望龙哨。',
  },
  exp_forge_helper: {
    name: '助一臂之锤',
    desc: '在望龙哨帮助铁匠玛拉打造一面盾牌。',
  },
  exp_last_barricade: {
    name: '最后的壁垒',
    desc: '守住林间隘口，抵御亡灵大军。',
  },
  exp_borrowed_face: {
    name: '借来的面孔',
    desc: '揭穿并击败潜伏在芬桥守卫中的内奸。',
  },
  exp_windrider_slalom: {
    name: '御风回旋赛',
    desc: '完成穿越疾风崖峡谷的机械滑翔翼滑降。',
  },
  exp_duskweave_dispatches: {
    name: '暮织军令',
    desc: '身穿瓦莱丽的附魔斗篷，夺回强盗的军令。',
  },
  exp_wisp_maze: {
    name: '迷宫中的光',
    desc: '找回被盗的钱袋，逃出常青园的迷宫。',
  },
  prog_rift_watch_trusted: {
    name: '获得裂隙守望的信任',
    desc: '与裂隙守望的声望达到信任等级。',
  },
  prog_church_order_trusted: {
    name: '获得教会修会的信任',
    desc: '与教会修会的声望达到信任等级。',
  },
  prog_automatons_trusted: {
    name: '获得机械造物的信任',
    desc: '与机械造物的声望达到信任等级。',
  },
  prog_rift_watch_champion: {
    name: '裂隙守望的冠军',
    desc: '与裂隙守望的声望达到冠军等级。',
    title: '裂隙守卫',
  },
  prog_church_order_champion: {
    name: '教会修会的冠军',
    desc: '与教会修会的声望达到冠军等级。',
    title: '晨曦守护者',
  },
  prog_automatons_champion: {
    name: '机械造物的冠军',
    desc: '与机械造物的声望达到冠军等级。',
    title: '锻造大师',
  },
  prog_faction_champion_all: {
    name: '三旗冠军',
    desc: '与裂隙守望、教会修会和机械造物的声望都达到冠军等级。',
  },
  exp_clue_first_casket: {
    name: '寻得珍宝',
    desc: '打开一只在寻宝之旅结束时挖出的宝匣。',
  },
  exp_clue_ten_caskets: {
    name: '寻宝猎人',
    desc: '打开10只在寻宝之旅结束时挖出的宝匣。',
    title: '寻宝猎人',
  },
  cmb_coinsack_caught: {
    name: '人赃俱获',
    desc: '在埋藏的宝藏中击杀钱袋窜贼，在它带着金币逃脱前。',
  },
  exp_wisp_maze_hard: {
    name: '比暗影更明亮',
    desc: '在困难难度下找回被盗的钱袋，逃出常青园的迷宫。',
  },
  prog_titan: { name: '泰坦', desc: '累计获得10,000,000点终身经验。', title: '泰坦' },
  pvp_flag_1h: {
    name: '勇毅者',
    desc: '在存活且位于开放世界或PvP比赛时，保持世界PvP开启，累计游玩1小时。庇护所、PvE副本、死亡和下线都会暂停进度；关闭世界PvP会重置进度。获得的头衔永久保留。',
    title: '勇毅者',
  },
  pvp_flag_3h: {
    name: '抗争者',
    desc: '在存活且位于开放世界或PvP比赛时，保持世界PvP开启，累计游玩3小时。庇护所、PvE副本、死亡和下线都会暂停进度；关闭世界PvP会重置进度。获得的头衔永久保留。',
    title: '抗争者',
  },
  pvp_flag_6h: {
    name: '无畏者',
    desc: '在存活且位于开放世界或PvP比赛时，保持世界PvP开启，累计游玩6小时。庇护所、PvE副本、死亡和下线都会暂停进度；关闭世界PvP会重置进度。获得的头衔永久保留。',
    title: '无畏者',
  },
  pvp_flag_24h: {
    name: '不屈者',
    desc: '在存活且位于开放世界或PvP比赛时，保持世界PvP开启，累计游玩24小时。庇护所、PvE副本、死亡和下线都会暂停进度；关闭世界PvP会重置进度。获得的头衔永久保留。',
    title: '不屈者',
  },
  pvp_flag_168h: {
    name: '不败者',
    desc: '在存活且位于开放世界或PvP比赛时，保持世界PvP开启，累计游玩7天。庇护所、PvE副本、死亡和下线都会暂停进度；关闭世界PvP会重置进度。获得的头衔永久保留。',
    title: '不败者',
  },
  dgn_guild_first_contract: {
    name: '契约已签',
    desc: '完成一份灯火大厅的每周地下城契约。',
  },
  dgn_guild_ten_contracts: {
    name: '告示板常客',
    desc: '完成10份灯火大厅的每周地下城契约。',
  },
  dgn_guild_fifty_contracts: {
    name: '契约老手',
    desc: '完成50份灯火大厅的每周地下城契约。',
  },
  feat_guild_writ_runner: {
    name: '令状信使',
    desc: '以6枚灯火印章从灯火大厅军需官加里克·霍尔特处购得。',
    title: '令状信使',
  },
  feat_guild_hallsworn: {
    name: '大厅誓约者',
    desc: '以14枚灯火印章从灯火大厅军需官加里克·霍尔特处购得。',
    title: '大厅誓约者',
  },
  feat_guild_of_lantern_hall: {
    name: '灯火大厅之人',
    desc: '以24枚灯火印章从灯火大厅军需官加里克·霍尔特处购得。',
    title: '灯火大厅之人',
  },
  feat_gourdlight_doorsteps: {
    name: '家家门前',
    desc: '在南瓜灯之夜期间，向三座城镇中每一位会应门的居民说“不给糖就捣蛋”。',
  },
  feat_gourdlight_errands: {
    name: '赫丝特的跑腿',
    desc: '赫丝特·葫芦芯每日轮换的南瓜灯之夜差事，每一项至少完成一次。',
  },
  feat_gourdlight_frights: {
    name: '三镇惊魂',
    desc: '在赫丝特的“哇！”差事中，分别吓唬三座城镇里的一位居民。',
  },
  feat_gourdlight_eve_complete: {
    name: '南瓜灯之夜，从头到尾',
    desc: '完整经历南瓜灯之夜：击败老稻草狞笑，找到所有闹鬼南瓜，完成赫丝特的每一项差事，敲遍每一扇门，并在三座城镇各吓唬一位居民。',
    title: '南瓜誓约者',
  },
  feat_gourdlight_guise: {
    name: '南瓜灯伪装',
    desc: '在南瓜灯之夜期间，从野猪草地外田地里的老稻草狞笑身上获得并拥有一顶雕刻南瓜头。',
  },
  feat_old_thatchgrin: {
    name: '残茬与灰烬',
    desc: '在南瓜灯之夜期间，协助击败野猪草地外南瓜田里的老稻草狞笑。',
  },
  feat_title_gourdlit: {
    name: '南瓜灯辉者',
    desc: '在南瓜灯之夜期间，用南瓜灯糖向赫丝特·葫芦芯换取南瓜灯辉令状并阅读。',
    title: '南瓜灯辉者',
  },
  feat_title_trickster: {
    name: '捣蛋鬼',
    desc: '在南瓜灯之夜期间，用南瓜灯糖向赫丝特·葫芦芯换取捣蛋鬼令状并阅读。',
    title: '捣蛋鬼',
  },
  feat_title_hollow_grinned: {
    name: '空洞笑脸者',
    desc: '在南瓜灯之夜期间，用南瓜灯糖向赫丝特·葫芦芯换取空洞笑脸令状并阅读。',
    title: '空洞笑脸者',
  },
  feat_pumpkin_hunter: {
    name: '南瓜猎人',
    desc: '在南瓜灯之夜期间，找到藏在世界各处的所有闹鬼南瓜。',
    title: '空心者',
  },
};
