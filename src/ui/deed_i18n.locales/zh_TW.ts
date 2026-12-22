// Deed name / desc / title locale table for zh_TW (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  cmb_balgath: {
    name: '工頭不再',
    desc: '將埋葬工頭送回他的墳塚。',
  },
  cmb_balgath_ten: {
    name: '墳塚留不住',
    desc: '擊敗埋葬工頭十次。',
  },
  cmb_point_taken: {
    name: '一矛中的',
    desc: '在徵召營訓練場熄滅稻草工頭的燈籠，讓它的木板承受實打實的攻擊。',
  },
  dgn_olen_buttress: {
    name: '守住城牆',
    desc: '擊敗騎士指揮官奧倫，且其回彈壁盾從未擊中第二名玩家。',
  },
  dgn_ossick_moored: {
    name: '安全港灣',
    desc: '擊敗獄卒奧西克，且無人被拖入溺亡之坑。',
  },
  dgn_vael_beacon: {
    name: '燈塔之光',
    desc: '擊敗縛霧者維爾，且未引爆任何霧影。',
  },
  dgn_turretback: {
    name: '驅逐令',
    desc: '擊敗海難船長，且無人被幽靈舷炮齊射擊中。',
  },
  dgn_selthe_pitch: {
    name: '聲聲和諧',
    desc: '擊敗唱詩母塞爾瑟，每次合唱均由兩人或以上分擔，且獨唱從未觸及其他人。',
  },
  dgn_colossus_mirror: {
    name: '擊碎鏡面',
    desc: '擊敗潮鏡巨像，且每個倒影均在出現後 15 秒內被擊碎。',
  },
  dgn_ysolei_high_and_dry: {
    name: '滴水不沾',
    desc: '擊敗伊索蕾，溺月化身，且無人被她的潮汐衝擊擊中。',
  },
  dgn_mere_hydra: {
    name: '三首俱滅',
    desc: '在 10 秒的時間差內殺死湖泊九頭蛇的全部三個頭顱。',
  },
  dgn_crypt_knellwyrm: {
    name: '毫髮未焦',
    desc: '擊敗喪鐘巨龍，且無人被它的火葬掃射燒傷。',
  },
  dgn_turnkey_cage: {
    name: '牢籠困不住我們',
    desc: '擊敗牢獄鑰匙官，且無人被鐵籠碾壓。',
  },
  dgn_beastmaster_apart: {
    name: '保持距離',
    desc: '擊敗獠牙領主馴獸師及其巨型美洲豹，且獸群羈絆生效的總時間少於 10 秒。',
  },
  dgn_gorgebloom_clean: {
    name: '除草能手',
    desc: '擊敗噬花，且沒有任何荊棘幼芽長出。',
  },
  dgn_zulgar_uncaught: {
    name: '從未被捕',
    desc: '擊敗盆地之聲祖爾加，且無人受到撕咬重傷。',
  },
  dgn_great_saurian: {
    name: '巨獸傾覆',
    desc: '在 20 秒的時間差內擊敗巨型蜥腳獸及其馱轎巫咒師。',
  },
  dgn_korgath_all_chains: {
    name: '仁慈的終結',
    desc: '擊敗被縛者科加斯，並打斷他的全部四條鎖鏈。',
  },
  dgn_korgath_still_bound: {
    name: '鎖鏈仍固',
    desc: '在英雄難度擊敗被縛者科加斯，且至少兩條鎖鏈始終未被打斷。',
  },
  dgn_velkhar_cold: {
    name: '冰冷慰藉',
    desc: '擊敗大死靈法師維爾卡，且沒有任何復生骨行者第二次站起。',
  },
  dgn_korzul_thin_ice: {
    name: '如履薄冰',
    desc: '擊敗墓龍科祖爾，且湖面的十九塊冰板中至少十二塊未破碎。',
  },
  dgn_sledge_tusker: {
    name: '冰冷貨物',
    desc: '擊敗拖橇巨牙獸，且無人被它的踐踏擊中。',
  },
  dgn_drowned_temple_cantor: {
    name: '最後的詩節',
    desc: '在蒼白唱詩班最後的領唱陪伴下，擊敗伊索蕾，溺月化身。',
    title: '唱詩班的見證者',
  },
  dgn_marrow_tidy: {
    name: '整潔的教堂墓園',
    desc: '擊敗司事馬羅，且每個敞開之墓均放置在鐘庭邊緣。',
  },
  dgn_lady_nobody_hanging: {
    name: '無人懸而未決',
    desc: '擊敗寒骨夫人，且她從未從冰封之擁中摔落任何人。',
  },
  dgn_ilvane_hush: {
    name: '歸於寂靜',
    desc: '擊敗領唱者伊爾凡，且她的空洞輓歌從未擊中任何人。',
  },
  dgn_morthen_candlelight: {
    name: '燭火長明',
    desc: '擊敗喚墓者莫森，並在其不息護盾出現後 20 秒內重新點燃全部四支追思蠟燭。',
  },
  exp_arcane_calligraphy: {
    name: '穩健的筆觸',
    desc: '在東溪谷完成奧術書法。',
  },
  exp_arcane_calligraphy_gold: {
    name: '星光寫就',
    desc: '在「祕法書法」中獲得黃金評級。',
    title: '符文召喚者',
  },
  exp_dawnhold_castle: {
    name: '花園中敞開的門',
    desc: '造訪晨曦堡，漫步於它灑滿陽光的花園廳堂。',
  },
  exp_the_last_keep: {
    name: '寂靜廳堂',
    desc: '步入最後的堡壘，走過它寂靜的廳堂。',
  },
  pvp_bg_first_capture: {
    name: '旗幟在手',
    desc: '在荊谷原野奪取一面旗幟。',
  },
  pvp_bg_first_win: {
    name: '荊谷凱旋',
    desc: '贏得一場荊谷原野戰場。',
  },
  pvp_bg_wins_25: {
    name: '荊谷原野守護者',
    desc: '贏得25場荊谷原野戰場。',
    title: '旗手',
  },
  pvp_bg_captures_100: {
    name: '百面旗幟',
    desc: '在荊谷原野生涯累計奪旗100次。',
  },
  dgn_rift: {
    name: '裂隙行者',
    desc: '擊敗裂隙的樓層首領，清除該裂隙。',
  },
  dgn_rift_s_rank: {
    name: '裂隙至尊',
    desc: '清除一個S級裂隙，裂隙傳送門所能生成的最高分級。',
  },
  dgn_helper_helper: {
    name: '援手',
    desc: '在已持有本次副本戰利品鎖定的情況下，協助隊伍擊敗團隊副本或英雄地城的最終首領10次。',
    title: '援手',
  },
  dgn_helper_assistant: {
    name: '助手',
    desc: '在已持有本次副本戰利品鎖定的情況下，協助隊伍擊敗團隊副本或英雄地城的最終首領25次。',
    title: '助手',
  },
  dgn_helper_oathkeeper: {
    name: '守誓者',
    desc: '在已持有本次副本戰利品鎖定的情況下，協助隊伍擊敗團隊副本或英雄地城的最終首領50次。',
    title: '守誓者',
  },
  dgn_helper_lightbearer: {
    name: '執光者',
    desc: '在已持有本次副本戰利品鎖定的情況下，協助隊伍擊敗團隊副本或英雄地城的最終首領100次。',
    title: '執光者',
  },
  dgn_helper_selfless: {
    name: '無私者',
    desc: '在已持有本次副本戰利品鎖定的情況下，協助隊伍擊敗團隊副本或英雄地城的最終首領250次。',
    title: '無私者',
  },
  dgn_riftforged: {
    name: '裂隙鍛造',
    desc: '鍛造你的第一枚裂隙鍛造之戒。',
  },
  dgn_bound_to_the_beyond: {
    name: '與彼岸相繫',
    desc: '將裂隙鍛造之戒升級為傳說品質的超凡之戒。',
  },
  dgn_flawless_resonance: {
    name: '完美共鳴',
    desc: '在超凡之戒的全部四個插槽中鑲嵌SS級或更高等級的寶石。',
  },
  dgn_transcendence: {
    name: '超凡',
    desc: '在超凡之戒的全部四個插槽中鑲嵌SSS級寶石。',
  },
  dgn_master_of_the_rift: {
    name: '裂隙大師',
    desc: '達成「裂隙鍛造」「與彼岸相繫」「完美共鳴」和「超凡」。',
    title: '裂隙大師',
  },
  col_reliquary_rank_2: {
    name: '戰利品保管者',
    desc: '在聖物庫達到策展人等級 2（收錄 10 種不同聖物）。',
    title: '戰利品保管者',
  },
  col_reliquary_rank_3: {
    name: '編目師',
    desc: '在聖物庫達到策展人等級 3（收錄 25 種不同聖物）。',
    title: '編目師',
  },
  col_reliquary_rank_4: {
    name: '首席策展人',
    desc: '在聖物庫達到策展人等級 4（收錄 50 種不同聖物）。',
    title: '首席策展人',
  },
  col_reliquary_rank_5: {
    name: '永恆的戰利品',
    desc: '在聖物庫達到策展人等級 5（收錄 100 種不同聖物）。',
  },
  pvp_honor_sergeant: {
    name: '破陣者',
    desc: '生涯累計獲得10,000點榮譽。花費榮譽不會讓你失去此階級。',
    title: '破陣者',
  },
  pvp_honor_knight_lieutenant: {
    name: '掠野者',
    desc: '生涯累計獲得40,000點榮譽，象徵你已歷經一季真正的戰爭。',
    title: '掠野者',
  },
  pvp_honor_field_marshal: {
    name: '戰冠者',
    desc: '生涯累計獲得150,000點榮譽。在任何王國都極為罕見，而它本該如此。',
    title: '戰冠者',
  },
  col_reliquary_complete: {
    name: '聖物庫大全',
    desc: '將角色能夠保有的聖物庫中每一件聖物收錄在冊。此後目錄再增添，也不會收回這份紀錄。',
    title: '寶庫策展人',
  },
  col_reliquary_conquerors: {
    name: '征服者書架',
    desc: '將聖物庫征服者書架上的每一件聖物收錄在冊。此後目錄再增添，也不會收回這份紀錄。',
    title: '破庫者',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: '點亮尼思拉克西斯',
    desc: '點亮聖物庫的「英雄：尼思拉克西斯團隊副本」頁面。',
    title: '尼思拉克西斯之光',
  },
  col_reliquary_illum_thunzharr: {
    name: '點亮桑扎爾',
    desc: '點亮聖物庫的「桑扎爾，覺醒之峰」頁面。',
    title: '桑扎爾之光',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: '點亮聖所',
    desc: '點亮聖物庫的「英雄：墓龍聖所」頁面。',
    title: '聖所之光',
  },
  chr_drakemaw_broodlord: {
    name: '碎巢者',
    desc: '在龍喉巢主的卵群之間將牠擊殺，撐過牠的怒吼、順劈斬與烈焰。',
  },
  chr_maw_matriarch: {
    name: '長空歸寂',
    desc: '在龍喉上方的火山口棲地中，擊殺辛卓蕾絲，龍喉之母。',
  },
  chr_frostveil_gatherer: {
    name: '梯田收穫',
    desc: '在Frostveil採集一處礦脈、一片木料和一塊草藥地。',
  },
  chr_frostveil_first_cast: {
    name: '山湖初冰',
    desc: '在Frostveil水域釣上一條魚。',
  },
  chr_amberfall_gatherer: {
    name: 'Amberfall的收穫',
    desc: '在Amberfall採集一處礦脈、一片木料和一塊草藥地。',
  },
  chr_amberfall_first_cast: {
    name: '大沼澤之獲',
    desc: '在Amberfall水域釣上一條魚。',
  },
  chr_nightbloom_gatherer: {
    name: '夢中收穫',
    desc: '在Nightbloom採集一處礦脈、一片木料和一塊草藥地。',
  },
  chr_nightbloom_first_cast: {
    name: '月泉漣漪',
    desc: '在Nightbloom水域釣上一條魚。',
  },
  chr_wraithwood_gatherer: {
    name: '樹冠下的收穫',
    desc: '在Wraithwood採集一處礦脈、一片木料和一塊草藥地。',
  },
  chr_wraithwood_first_cast: {
    name: '鏡灣一投',
    desc: '在Wraithwood水域釣上一條魚。',
  },
  chr_palmreach_gatherer: {
    name: '棕櫚灘收穫',
    desc: '在Palmreach採集一處礦脈、一片木料和一塊草藥地。',
  },
  chr_palmreach_first_cast: {
    name: '藍寶石潟湖垂釣',
    desc: '在Palmreach水域釣上一條魚。',
  },
  chr_evergarden_gatherer: {
    name: '花壇饋贈',
    desc: '在Evergarden採集一處礦脈、一片木料和一塊草藥地。',
  },
  chr_evergarden_first_cast: {
    name: '花瓣池一投',
    desc: '在Evergarden水域釣上一條魚。',
  },
  pvp_card_duel_first_win: {
    name: '我的地盤我的規矩',
    desc: '在牌局大師處贏得一場紙牌對決。',
  },
  prog_first_steps: { name: '最初的腳步', desc: '達到2級，在漫漫長路上踏出你的第一步。' },
  prog_finding_your_feet: { name: '站穩腳步', desc: '達到5級；荒野在你眼中已經小了一些。' },
  prog_double_digits: { name: '邁入兩位數', desc: '達到10級並解鎖你的天賦。' },
  prog_the_long_middle: { name: '漫漫中程', desc: '達到15級。' },
  prog_level_cap: { name: '頂峰風光', desc: '達到20級，也就是等級上限。' },
  prog_well_rested: { name: '充分休息', desc: '在旅店安歇，直到獲得充分休息經驗值。' },
  prog_talented: { name: '用在刀口上', desc: '花費你的第一點天賦點數。' },
  prog_specialized: { name: '志向宣言', desc: '選擇一項專精並習得其招牌技能。' },
  prog_deep_roots: { name: '根深柢固', desc: '將一點天賦點數投入最後一列的天賦。' },
  prog_full_build: {
    name: '六列俱全',
    desc: '在同一套配置的六列天賦中各選擇一個選項。',
  },
  prog_veteran: { name: '老兵', desc: '生涯累計獲得250,000點經驗值。', title: '老兵' },
  prog_champion: { name: '冠軍', desc: '生涯累計獲得500,000點經驗值。', title: '冠軍' },
  prog_paragon: { name: '典範', desc: '生涯累計獲得1,000,000點經驗值。', title: '典範' },
  prog_mythic: { name: '神話', desc: '生涯累計獲得2,500,000點經驗值。', title: '神話' },
  prog_eternal: { name: '永恆', desc: '生涯累計獲得5,000,000點經驗值。', title: '永恆' },
  prog_prestige: { name: '重新啟程', desc: '達到等級上限，再次填滿經驗條，並取得威望階級1。' },
  prog_prestige_5: { name: '積習難改', desc: '達到威望階級5。' },
  prog_prestige_10: { name: '永動不息', desc: '達到威望階級10。' },
  prog_first_harvest: { name: '田野的果實', desc: '採收你的第一個採集點。' },
  prog_mining_100: { name: '血中礦脈', desc: '採礦熟練度達到100。' },
  prog_logging_100: { name: '心材伐手', desc: '伐木熟練度達到100。' },
  prog_herbalism_100: { name: '百草宗師', desc: '草藥學熟練度達到100。' },
  prog_master_gatherer: {
    name: '採集大師',
    desc: '任意三種採集行當的熟練度達到100。',
  },
  prog_first_craft: { name: '親手打造', desc: '完成你的第一次成功製作。' },
  prog_craft_specialist: { name: '不傳之秘', desc: '任一工藝技能達到75，並解鎖其專精特長。' },
  prog_around_the_ring: { name: '環座巡禮', desc: '五種不同工藝的技能各達到25。' },
  cmb_first_blood: { name: '首開殺戒', desc: '擊敗你的第一個敵人。' },
  cmb_slayer: { name: '殺戮者', desc: '擊敗1,000個敵人。' },
  cmb_legion_of_one: { name: '一人成軍', desc: '擊敗10,000個敵人。' },
  cmb_heavy_hitter: { name: '出手千鈞', desc: '累計造成500,000點傷害。' },
  cmb_critical_eye: { name: '致命之眼', desc: '打出500次致命一擊。' },
  cmb_giantslayer: { name: '屠巨者', desc: '對高出你至少五級的敵人打出最後一擊。' },
  cmb_first_fall: {
    name: '拍拍塵土再出發',
    desc: '迎來你的第一次死亡；再出色的冒險者也難免如此。',
  },
  dgn_hollow_crypt: { name: '破墓者', desc: '在空洞墓穴擊敗喚墓者莫森。' },
  dgn_sunken_bastion: { name: '霧散縛解', desc: '在沉沒堡壘擊敗縛霧者維爾。' },
  dgn_drowned_temple: { name: '溺月終溺', desc: '在溺亡神殿擊敗「伊索蕾，溺月化身」。' },
  dgn_gravewyrm_sanctum: { name: '地底之龍', desc: '在墓龍聖所擊敗墓龍科祖爾。' },
  dgn_hollow_crypt_heroic: { name: '英雄：空洞墓穴', desc: '以英雄難度在空洞墓穴擊敗喚墓者莫森。' },
  dgn_sunken_bastion_heroic: {
    name: '英雄：沉沒堡壘',
    desc: '以英雄難度在沉沒堡壘擊敗縛霧者維爾。',
  },
  dgn_drowned_temple_heroic: {
    name: '英雄：溺亡神殿',
    desc: '以英雄難度在溺亡神殿擊敗「伊索蕾，溺月化身」。',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: '英雄：墓龍聖所',
    desc: '以英雄難度在墓龍聖所擊敗墓龍科祖爾。',
  },
  dgn_nythraxis: { name: '災禍止息', desc: '在封印的王室之門後，擊敗「尼思拉克西斯，荊峰之災」。' },
  dgn_nythraxis_heroic: {
    name: '英雄：災禍止息',
    desc: '以英雄難度擊敗「尼思拉克西斯，荊峰之災」。',
  },
  dgn_thornpeak_rounds: { name: '逐一登門', desc: '通關空洞墓穴、沉沒堡壘、溺亡神殿與墓龍聖所。' },
  dgn_deepward: { name: '深淵之衛', desc: '以英雄難度征服每一座地城、團隊副本，以及兩座秘探。' },
  dgn_mark_circuit: { name: '全套巡迴', desc: '在同一天內從全部四座英雄地城獲得英雄徽記。' },
  dgn_boss_clears_50: { name: '五十扇門之後', desc: '擊敗50個地城最終首領。' },
  dgn_morthen_flawless: {
    name: '屍骨無存',
    desc: '以英雄難度擊敗喚墓者莫森，且沒有任何隊伍成員死亡。',
  },
  dgn_morthen_trio: { name: '三人抗墓', desc: '以三名或更少的玩家擊敗喚墓者莫森。' },
  dgn_olen_arc: {
    name: '側身避鐮',
    desc: '擊敗騎士指揮官奧倫，且他的收割弧斬從未擊中其當前目標以外的任何人。',
  },
  dgn_vael_thralls: {
    name: '奴僕一個不留',
    desc: '擊敗縛霧者維爾時，他召喚的所有溺亡奴僕都已被斬殺。',
  },
  dgn_ysolei_moonspawn: {
    name: '月之裔一個不剩',
    desc: '擊敗伊索蕾時，她召喚的所有月之裔都已被斬殺。',
  },
  dgn_ysolei_flawless: {
    name: '無淚可流',
    desc: '以英雄難度擊敗「伊索蕾，溺月化身」，且沒有任何隊伍成員死亡。',
  },
  dgn_velkhar_bonewalkers: {
    name: '乖乖入土',
    desc: '擊敗大死靈法師維爾卡，且每一個復生骨行者都在他倒下之前被摧毀。',
  },
  dgn_korzul_flawless: {
    name: '屠龍者',
    desc: '以英雄難度擊敗墓龍科祖爾，且沒有任何隊伍成員死亡。',
    title: '屠龍者',
  },
  dgn_sanctum_speed: {
    name: '聖所競走',
    desc: '在你的隊伍進駐墓龍聖所後的15分鐘內擊敗墓龍科祖爾。',
  },
  dgn_nythraxis_gravebreaker: {
    name: '不向王者屈膝',
    desc: '擊敗尼思拉克西斯，且他的「破墓」從未擊中其當前目標以外的任何人。',
  },
  dgn_nythraxis_wardens: {
    name: '護符石的守護者',
    desc: '擊敗尼思拉克西斯，且每一次「不死之怒」都在落下之前被破除。',
  },
  dgn_nythraxis_deathless: {
    name: '不死莫過於此',
    desc: '以英雄難度擊敗「尼思拉克西斯，荊峰之災」，且沒有任何團隊成員死亡。',
    title: '不死者',
  },
  cmb_thunzharr: { name: '山嶽傾頹', desc: '在風暴岩擊倒「桑扎爾，覺醒之峰」。' },
  cmb_thunzharr_unbroken: {
    name: '碎峰者',
    desc: '擊倒「桑扎爾，覺醒之峰」，且從你出手的第一擊到他的最後一口氣，你不曾死亡。',
    title: '碎峰者',
  },
  cmb_thunzharr_ten: { name: '屠山成癖', desc: '擊倒「桑扎爾，覺醒之峰」十次。' },
  dlv_reliquary: { name: '聖物庫行者', desc: '清剿崩塌的聖物庫。' },
  dlv_reliquary_heroic: { name: '英雄：崩塌的聖物庫', desc: '以英雄層級清剿崩塌的聖物庫。' },
  dlv_litany: { name: '止息連禱', desc: '清剿溺亡連禱。' },
  dlv_litany_heroic: { name: '英雄：溺亡連禱', desc: '以英雄層級清剿溺亡連禱。' },
  dlv_lore_journal: { name: '頁邊眉批', desc: '解鎖秘探日誌的全部五則記述。' },
  dlv_companion_max: { name: '深處的摯友', desc: '將一名秘探同伴培養至她的最高階級。' },
  dlv_companions_both: {
    name: '雙燈皆明',
    desc: '將兩名秘探同伴，侍僧泰莎與艾達·蘆手，都培養至最高階級。',
  },
  dlv_clears_50: { name: '五十噚深', desc: '完成 50 次秘探。' },
  dlv_solo_heroic: {
    name: '二人足矣',
    desc: '在沒有其他玩家的情況下清剿一場英雄層級的秘探，只有你和你的同伴。',
  },
  dlv_tumbler_premium: {
    name: '鎖簧之道，臻於化境',
    desc: '在最高賭注下開啟一口設有結界的聖物庫寶箱，僅有的一次嘗試毫無失誤。',
  },
  dlv_rite_flawless: { name: '一字不差', desc: '完成溺亡聖物庫儀式，全程沒有一次失誤。' },
  dlv_varric_ringers: {
    name: '鐘聲止息',
    desc: '擊敗執事凡德里克時，他喚起的每一名喪儀鳴鐘者都已被斬殺。',
  },
  dlv_nhalia_bells: {
    name: '止鐘者',
    desc: '擊敗娜哈莉亞修女，溺亡的聖歌，且沒有任何隊伍成員被鳴鐘擊中。',
    title: '止鐘者',
  },
  chr_vale_chapter_i: {
    name: '溪谷編年史，第一章',
    desc: '完成紹爾編年史的第一章：辦妥東溪最初的差事、認識溪谷的地勢，並初嘗當地的百工。',
  },
  chr_vale_chapter_ii: {
    desc: '完成紹爾編年史的第二章：剿滅強盜、魚人和礦洞害獸，並勇闖聖物庫。',
    name: '溪谷編年史，第二章',
  },
  chr_vale_chapter_iii: {
    name: '溪谷編年史全卷',
    desc: '見證溪谷故事的始末：揭穿喚墓者的真面目、滌淨空洞墓穴，並剷除溪谷每一個有名有姓的惡煞。',
    title: '溪谷之譽',
  },
  chr_vale_gatherer: { name: '靠山吃山', desc: '在東溪谷採集一處礦脈、一處林木與一叢草藥。' },
  chr_vale_first_cast: { name: '鏡湖有物', desc: '在東溪谷的水域釣起一條魚。' },
  chr_vale_packbreaker: { name: '狼群剋星', desc: '在 10 秒內斬殺 3 隻森林狼。' },
  chr_vale_cup_debut: {
    name: '銅桶新秀',
    desc: '在母豬場參加一場野豬球比賽並觸球。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  chr_vale_rares: {
    name: '溪谷惡煞',
    desc: '斬殺東溪谷五個有名有姓的惡煞：老灰顎、莫格、隧道之王葛瑞克斯、維爾蘭隊長與縛魂者瑪爾德雷克。',
  },
  chr_marsh_chapter_i: {
    name: '泥沼編年史，第一章',
    desc: '完成奧斯里克·芬恩編年史的第一章：響應芬橋的集結令、守穩堤道，並摸清沼地的輪廓。',
  },
  chr_marsh_chapter_ii: {
    name: '泥沼編年史，第二章',
    desc: '完成奧斯里克·芬恩編年史的第二章：燒盡寡婦蛛、讓溺亡死者安息、釣起鱈魚教父，並闖過連禱。',
  },
  chr_marsh_chapter_iii: {
    name: '泥沼編年史全卷',
    desc: '見證沼地故事的始末：搗毀邪教營地、在沉沒堡壘讓縛霧者噤聲，並剷除迷霧中每一個有名有姓的惡煞。',
    title: '泥沼之譽',
  },
  chr_marsh_gatherer: { name: '芬橋採拾', desc: '在泥沼濕地採集一處礦脈、一處林木與一叢草藥。' },
  chr_marsh_unburst: {
    name: '別站在孢子裡',
    desc: '斬殺 8 隻沼澤腫脹獸，且不被其腐蝕孢子的爆裂波及。',
  },
  chr_marsh_hush_the_mending: {
    name: '先誅醫者',
    desc: '在喚墓者營地中，趕在一名喚墓者醫者所照料的任何教徒倒下之前，先將這名醫者斬殺。',
  },
  chr_marsh_rares: {
    name: '霧中之名',
    desc: '斬殺泥沼濕地三個有名有姓的惡煞：貪食者泥顎、溺亡者澇牙與娜莉亞修女。',
  },
  chr_peaks_chapter_i: {
    name: '荊峰編年史，第一章',
    desc: '完成贊西編年史的第一章：肅清山脊道路、掃空地穴，並認熟高望所守望的每一條路徑。',
  },
  chr_peaks_chapter_ii: {
    name: '荊峰編年史，第二章',
    desc: '完成贊西編年史的第二章：攻破德羅格瑪的戰爭營地、看懂正在甦醒的風暴，並站上微光湖生輝之地。',
  },
  chr_peaks_chapter_iii: {
    name: '荊峰編年史全卷',
    desc: '見證山嶽故事的始末：擊潰龍誓、讓聖所歸於沉寂、擊倒覺醒之峰，並剷除峭壁間每一個有名有姓的惡煞。',
    title: '荊峰之譽',
  },
  chr_peaks_sparring: { name: '城牆操練', desc: '對訓練假人造成總計 1,000 點傷害。' },
  chr_peaks_glimmer_cast: { name: '水寒，光更寒', desc: '在微光湖釣起一條魚。' },
  chr_peaks_moongate: { name: '穿過寒門', desc: '穿過微光湖畔的月門。' },
  chr_peaks_waking_witness: {
    name: '行走的山嶽',
    desc: '親眼目睹桑扎爾，覺醒之峰跨行山間的身影。',
  },
  chr_peaks_rares: {
    name: '刻在峭壁上的名字',
    desc: '斬殺荊峰高地四個有名有姓的惡煞：鐵脈工頭、碎顱者布魯托克、熾翼沃斯卡與髓王瓦爾卡斯。',
  },
  col_discovery_25: {
    name: '囤積鼠',
    desc: '發現 25 種不同的物品（每件物品在首次歸你所有時計入）。',
  },
  col_discovery_75: { name: '喜鵲', desc: '發現 75 種不同的物品。' },
  col_discovery_150: { name: '珍奇櫃', desc: '發現 150 種不同的物品。', title: '館長' },
  col_discovery_250: { name: '萬物總錄', desc: '發現 250 種不同的物品。' },
  col_first_rare: { name: '一抹湛藍', desc: '獲得你的第一件稀有品質物品。' },
  col_first_epic: { name: '紫氣東來', desc: '獲得你的第一件史詩品質物品。' },
  col_first_legendary: { name: '橙心如意', desc: '獲得你的第一件傳說品質物品。' },
  col_set_vale_arcanist: { name: '溪谷秘法師華服', desc: '發現溪谷秘法師華服的每一個部件。' },
  col_set_boundstone_vanguard: { name: '縛石先鋒', desc: '發現縛石先鋒的每一個部件。' },
  col_set_greyjaw_stalker: { name: '灰顎潛獵者裝束', desc: '發現灰顎潛獵者裝束的每一個部件。' },
  col_set_deathlord: { name: '塚陵領主戰裝', desc: '發現塚陵領主戰裝的每一個部件。' },
  col_set_wyrmshadow: { name: '夜牙法衣', desc: '發現夜牙法衣的每一個部件。' },
  col_set_necromancers: { name: '哀織衣裝', desc: '發現哀織衣裝的每一個部件。' },
  col_set_crownforged: { name: '骨鑄華服', desc: '發現骨鑄華服的每一個部件。' },
  col_set_nighttalon: { name: '厲牙毛皮', desc: '發現厲牙毛皮的每一個部件。' },
  col_set_soulflame: { name: '怨焰華服', desc: '發現怨焰華服的每一個部件。' },
  col_set_stormcallers: { name: '喚風法衣', desc: '發現喚風法衣的每一個部件。' },
  col_seven_regalia: {
    name: '七重華櫥',
    desc: '發現全部七個史詩護甲系列的每一個部件。',
    title: '絢爛者',
  },
  col_true_colors: { name: '本色登場', desc: '穿上職業預設以外的任一外觀上場。' },
  col_all_slots: { name: '十一分體面', desc: '同時在全部十一個裝備欄位裝上物品。' },
  col_quartermaster_buyout: { name: '老主顧', desc: '發現軍需官維克斯所販售的全部十件裝備。' },
  col_glimmerfin: {
    name: '一線微光',
    desc: '釣起一條日輝錦鯉。',
  },
  col_full_creel: { name: '滿簍而歸', desc: '發現溪谷、沼澤與高地水域的全部六種常見漁獲。' },
  col_junk_drawer: { name: '雜物抽屜', desc: '發現 10 種不同的粗糙品質物品。' },
  pvp_arena_first_match: { name: '靴中之沙', desc: '在灰燼競技場打一場積分賽，任一組別皆可。' },
  pvp_arena_first_win: { name: '歡聲雷動', desc: '在任一組別贏得一場競技場積分賽。' },
  pvp_arena_1v1_1600: { name: '競技場挑戰者', desc: '在 1v1 競技場組別達到 1600 積分。' },
  pvp_arena_1v1_1750: { name: '競技場勁敵', desc: '在 1v1 競技場組別達到 1750 積分。' },
  pvp_arena_1v1_1900: {
    name: '劍鬥士',
    desc: '在 1v1 競技場組別達到 1900 積分。',
    title: '劍鬥士',
  },
  pvp_arena_2v2_1600: { name: '二人成軍', desc: '在 2v2 競技場組別達到 1600 積分。' },
  pvp_arena_2v2_1750: { name: '悍勇雙煞', desc: '在 2v2 競技場組別達到 1750 積分。' },
  pvp_arena_2v2_1900: { name: '天作之合', desc: '在 2v2 競技場組別達到 1900 積分。' },
  pvp_duel_first_win: { name: '到外頭解決', desc: '贏得一場決鬥。' },
  pvp_duel_grace: { name: '謙遜的一課', desc: '輸掉一場決鬥，尊嚴大致無損。' },
  pvp_vcup_first_match: {
    name: '踏上球場',
    desc: '在母豬場打完一場野豬球比賽，不論勝負。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_first_win: {
    name: '首座獎盃',
    desc: '贏得一場評級野豬球比賽。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_wins_10: {
    name: '野豬球老手',
    desc: '贏得 10 場評級野豬球比賽。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_wins_25: {
    name: '野豬球傳奇',
    title: '野豬球傳奇',
    desc: '贏得 25 場評級野豬球比賽。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_first_goal: {
    name: '首開紀錄',
    desc: '在評級野豬球比賽中射入一球。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_hat_trick: {
    desc: '在一場 3v3 或更高組別的評級野豬球比賽中射入三球。野豬球比賽已不再開放，因此無法再新取得此成就。',
    name: '帽子戲法英雄',
  },
  pvp_vcup_golden_goal: {
    name: '黃金時刻',
    desc: '射入決定評級野豬球比賽勝負的金球。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_first_save: {
    name: '穩健雙手',
    desc: '在一場 3v3 或更高組別的評級野豬球比賽中擔任守門員並完成一次撲救。只有足以考驗接球手感的快速射門才計入，輕柔接球不計入。野豬球比賽已不再開放，因此無法再新取得此成就。',
  },
  pvp_vcup_clean_sheet: {
    desc: '在一場 3v3 或更高組別的評級野豬球比賽中擔任守門員，零封對手並獲勝。野豬球比賽已不再開放，因此無法再新取得此成就。',
    name: '一夫當關',
  },
  pvp_vcup_guild_win: {
    desc: '在公會旗幟下參加並贏得一場評級野豬球比賽。野豬球比賽已不再開放，因此無法再新取得此成就。',
    name: '為了旗幟',
  },
  pvp_fiesta_first_bout: {
    name: '不請自來',
    desc: '完成一場 Fiesta 2v2 對局，不論勝負。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
  },
  pvp_fiesta_first_win: {
    name: '嘉年華的靈魂人物',
    desc: '贏得一場 Fiesta 2v2 對局。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
  },
  pvp_fiesta_double: {
    name: '雙重打擊',
    desc: '在四秒內完成兩次 Fiesta 擊倒。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
  },
  pvp_fiesta_shutdown: {
    name: '掃興鬼',
    desc: '擊倒一名連勝三場或以上的 Fiesta 對手。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
  },
  pvp_fiesta_full_build: {
    desc: '在三波中都鎖定一項強化，並贏得一場 Fiesta 對局。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
    name: '盛裝赴會',
  },
  pvp_fiesta_powerups: {
    desc: '至少各拾取一次四種圓環強化：速度惡魔、巨像、月靴和狂戰士。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
    name: '樣樣來一份',
  },
  pvp_fiesta_five_kills: {
    name: '全場我來扛',
    desc: '在一場 Fiesta 對局中完成五次擊倒。Fiesta 對局已不再出現在競技場佇列中，因此無法再新取得此成就。',
  },
  soc_first_party: { name: '結伴同行', desc: '與另一名玩家組成隊伍。' },
  soc_full_house: { name: '五人滿座', desc: '以五人滿編隊伍通關一座地城。' },
  soc_guild_joined: { name: '同旗之下', desc: '成為公會的一員。' },
  soc_guild_founded: { name: '創會者之筆', desc: '創立一個屬於你自己的公會。' },
  soc_first_trade: { name: '公平交易', desc: '與另一名玩家完成一筆交易。' },
  soc_first_sale: { name: '開張大吉', desc: '領取你在世界市場首筆成交的貨款。' },
  soc_steady_custom: { name: '細水長流', desc: '從你的世界市場銷售累計領取 10 金幣。' },
  soc_market_magnate: {
    name: '市場巨賈',
    desc: '從你的世界市場銷售累計領取 100 金幣。',
    title: '巨賈',
  },
  soc_by_ravens_wing: { name: '鴉翼傳書', desc: '寄出一封附有錢幣或包裹的鴉郵信件。' },
  soc_room_for_more: { name: '還裝得下', desc: '購買你的第一項銀行擴充。' },
  soc_gilded_strongbox: { name: '鍍金保險箱', desc: '買下司庫們願意賣給你的每一項銀行擴充。' },
  soc_meet_bursar: {
    name: '信託費爾南多',
    desc: '向司庫費爾南多致意：他是東溪鍍金保險箱的看守人。',
  },
  soc_pocket_money: { name: '零用錢', desc: '累計拾取 1 金幣的錢幣。' },
  soc_heavy_purse: { name: '沉甸甸的錢袋', desc: '累計拾取 10 金幣的錢幣。' },
  soc_wyrms_hoard: { name: '巨龍的寶藏', desc: '累計拾取 100 金幣的錢幣。' },
  soc_civic_duty: { name: '公民義務', desc: '分配你的第一點城鎮發展點數。' },
  exp_long_road_north: { name: '北上長路', desc: '造訪全部三座主城：東溪、芬橋與高望。' },
  exp_vale_wayfarer: { name: '溪谷遠行者', desc: '造訪東溪谷全部十一處具名地點。' },
  exp_marsh_wayfarer: { name: '濕地遠行者', desc: '造訪泥沼濕地全部八處具名地點。' },
  exp_peaks_wayfarer: { name: '高地遠行者', desc: '造訪荊峰高地全部十處具名地點。' },
  exp_world_traveler: { name: '行遍天下', desc: '贏得全部三個區域的遠行者功績。', title: '遠行者' },
  exp_something_shiny: { name: '閃亮的小東西', desc: '從地上撿起一件閃閃發亮的物品。' },
  prog_guildsworn: {
    name: '工藝誓者',
    desc: '調諧至一對命途，並在其兩門行業中正式踏上匠途。',
    title: '工藝誓者',
  },
  exp_first_ore: {
    name: '一鎬見石',
    desc: '採集你的第一處礦石採集點。',
  },
  exp_first_timber: { name: '樹倒啦！', desc: '採集你的第一處木材採集點。' },
  exp_first_herb: { name: '綠手指', desc: '採集你的第一處草藥採集點。' },
  feat_era_cap: { name: '第一紀元之子', desc: '於第一紀元尚為當世紀元時達到 20 級。' },
  feat_book_complete: { name: '全書在握', desc: '贏得功績之書中的每一項功績。' },
  feat_brightwood_relic: {
    name: '猶記明木',
    desc: '保有一件昔日明木林地的遺物：棘皮皮衣或君主之冠。',
  },
  hid_saul_footnote: {
    name: '歷史的註腳',
    desc: '不停歇地糾纏了編年史者紹爾九次。',
    title: '註腳',
  },
  hid_gilded_tour: { name: '鍍金巡禮', desc: '與鍍金保險箱的全部三家分號都做過生意。' },
  hid_fall_death: { name: '重力不敗', desc: '死於與地面的一番長談。' },
  hid_keepers_toll_twice: { name: '守護者二度收帳', desc: '在「守護者的代價」仍纏身時死去。' },
  hid_roll_hundred: { name: '天賜滿百', desc: '在一次普通的 /roll 中擲出完美的 100。' },
  hid_yumi_cheer: { name: '由美的頭號粉絲', desc: '在比賽進行中，於由美聽得見你的地方為她歡呼。' },
  hid_bountiful_coffer: { name: '紫色寶匣', desc: '在豐饒寶匣卡死之前將它撬開。' },
  hid_companion_save: { name: '有她看著呢', desc: '你的秘探同伴把一名倒下的隊友重新拉了起來。' },
  hid_codfather: { name: '入了家族', desc: '把鱈魚教父從深沼淺灘中拖上岸。' },
  prog_crown_below: {
    name: '地底之冠',
    desc: '追隨王冠的蹤跡，從不寧的骸骨之地直至尼思拉克西斯王的陵墓，將「災禍之終」進行到底。',
  },
  prog_mere_at_rest: {
    name: '安息之湖',
    desc: '陪伴守潮者翁德瑞爾·韋恩守望到最後：唱詩班已被噤聲，蒼盤者已被斬殺，溺月終獲安息。',
  },
  prog_callused_hands: {
    name: '雙手成繭',
    desc: '完成「人人有手藝」，在東溪的百工行當中磨出你的第一個厚繭。',
  },
  prog_tools_of_the_trade: {
    name: '吃飯的傢伙',
    desc: '在製作站完成一次製作。',
  },
  dgn_nythraxis_crypt: {
    name: '墓穴深藏之物',
    desc: '勇闖廢棄墓穴，從其守衛手中奪回墓穴鑰石的上下兩半與古老日記。',
  },
  chr_marsh_first_cast: { name: '蘆葦間有鰻', desc: '在泥沼濕地的水域釣起一條魚。' },
  prog_masterwright: {
    name: '傑作匠師',
    desc: '完成你的第一件傑作，一件精絕到令整個區域都傳為美談的作品。',
    title: '傑作匠師',
  },
  prog_fishing_100: {
    name: '老釣手',
    desc: '釣魚熟練度達到100。',
  },
  prog_master_angler: {
    name: '釣藝宗師',
    desc: '釣魚熟練度達到200，垂釣技藝的巔峰。',
    title: '釣藝宗師',
  },
  prog_engineering_50: {
    name: '齒輪與棘輪',
    desc: '工程學技能達到50。',
  },
  prog_alchemy_50: {
    name: '奇異煉藥',
    desc: '鍊金術技能達到50。',
  },
  prog_cooking_50: {
    name: '老道廚手',
    desc: '烹飪技能達到50。',
  },
  prog_leatherworking_50: {
    name: '鞣皮手藝',
    desc: '製皮技能達到50。',
  },
  prog_tailoring_50: {
    name: '一針見縫',
    desc: '裁縫技能達到50。',
  },
  prog_enchanting_50: {
    name: '秘法微光',
    desc: '附魔技能達到50。',
  },
  prog_weaponcrafting_50: {
    name: '鋒刃與淬火',
    desc: '武器鍛造技能達到50。',
  },
  prog_armorcrafting_50: {
    name: '鐵鎚與鋼板',
    desc: '護甲鍛造技能達到50。',
  },
  prog_grandmaster_engineering: {
    name: '工程學大宗師',
    desc: '工程學技能達到125，此技藝的頂點。',
    title: '工程學大宗師',
  },
  prog_grandmaster_alchemy: {
    name: '鍊金術大宗師',
    desc: '鍊金術技能達到125，此技藝的頂點。',
    title: '鍊金術大宗師',
  },
  prog_grandmaster_cooking: {
    name: '烹飪大宗師',
    desc: '烹飪技能達到125，此技藝的頂點。',
    title: '烹飪大宗師',
  },
  prog_grandmaster_leatherworking: {
    name: '製皮大宗師',
    desc: '製皮技能達到125，此技藝的頂點。',
    title: '製皮大宗師',
  },
  prog_grandmaster_tailoring: {
    name: '裁縫大宗師',
    desc: '裁縫技能達到125，此技藝的頂點。',
    title: '裁縫大宗師',
  },
  prog_grandmaster_enchanting: {
    name: '附魔大宗師',
    desc: '附魔技能達到125，此技藝的頂點。',
    title: '附魔大宗師',
  },
  prog_grandmaster_weaponcrafting: {
    name: '武器鍛造大宗師',
    desc: '武器鍛造技能達到125，此技藝的頂點。',
    title: '武器鍛造大宗師',
  },
  prog_grandmaster_armorcrafting: {
    name: '護甲鍛造大宗師',
    desc: '護甲鍛造技能達到125，此技藝的頂點。',
    title: '護甲鍛造大宗師',
  },
  col_pristine_vein: {
    name: '純淨礦脈',
    desc: '鑿開一條純淨礦脈，讓整個區域都聽聞此事。',
  },
  col_ancient_heartwood: {
    name: '遠古心木',
    desc: '從一棵伐倒的大樹中取出一段遠古心木。',
  },
  col_moonlit_bloom: {
    name: '月光之花',
    desc: '在月光之花恰好綻放之際將其採下。',
  },
  col_perfect_specimen: {
    name: '完美標本',
    desc: '從獵獲的野獸身上取下一件完美標本，毫無割痕或瑕疵。',
  },
  soc_first_salvage: {
    name: '物盡其用',
    desc: '將一件裝備拆解還原為製作原料。',
  },
  soc_salvage_50: {
    name: '廢料場行家',
    desc: '將50件裝備拆解還原為製作原料。',
  },
  dgn_wildheart_basin: { name: '盆地反擊', desc: '在荒野之心盆地擊敗盆地之聲祖爾加。' },
  dgn_wildheart_basin_heroic: {
    name: '英雄：荒野之心盆地',
    desc: '以英雄難度在荒野之心盆地擊敗盆地之聲祖爾加。',
  },
  chr_peaks_gatherer: {
    name: '高地的收成',
    desc: '在荊峰高地採集一處礦脈、一處林木與一叢草藥。',
  },
  chr_marsh_rares_ii: {
    name: '暴食者，終得清算',
    desc: '斬殺暴食者蛆顎，泥沼濕地第四個有名有姓的惡煞，首次清算時被漏記在冊。',
  },
  chr_peaks_rares_ii: {
    name: '峭壁上新刻的名字',
    desc: '斬殺老岩顎與碎片領主卡茲克斯，荊峰高地又兩個有名有姓的惡煞，首次清算時被漏記在冊。',
  },
  chr_gleamstag: {
    name: '從不先出手的傳說',
    desc: '斬殺微光雄鹿，一頭稀有而避世的精英，只有被逼入絕境才會出手。',
  },
  chr_hollow_rares: {
    name: '鹿群不忘',
    desc: '斬殺老髓殼與鹿群之首金輝角，帷幕幽谷的兩個遊蕩稀有首領。',
  },
  chr_willowfen_gatherer: {
    name: '沼地的餽贈',
    desc: '在柳澤沼地採集一處礦脈、一處林木與一叢草藥。',
  },
  chr_willowfen_first_cast: {
    name: '睡蓮澤的漣漪',
    desc: '在柳澤沼地的水域釣起一條魚。',
  },
  chr_galecrest_gatherer: {
    name: '海岬上的收穫',
    desc: '在疾風崖採集一處礦脈、一處林木與一叢草藥。',
  },
  chr_galecrest_first_cast: {
    name: '鏡湖垂綸',
    desc: '在疾風崖的水域釣起一條魚。',
  },
  chr_farshore_gatherer: {
    name: '島上的補給',
    desc: '在遠岸採集一處礦脈、一處林木與一叢草藥。',
  },
  chr_farshore_first_cast: {
    name: '鷗鳥所知',
    desc: '在遠岸的水域釣起一條魚。',
  },
  prog_engineering_rare: {
    name: '精密工程',
    desc: '在工程學中製作你的第一件稀有品質物品。',
  },
  prog_alchemy_rare: {
    name: '稀世佳釀',
    desc: '在鍊金術中製作你的第一件稀有品質物品。',
  },
  prog_cooking_rare: {
    name: '令人難忘的佳餚',
    desc: '在烹飪中製作你的第一件稀有品質物品。',
  },
  prog_leatherworking_rare: {
    name: '精細鞣製',
    desc: '在製皮中製作你的第一件稀有品質物品。',
  },
  prog_tailoring_rare: {
    name: '大師的針腳',
    desc: '在裁縫中製作你的第一件稀有品質物品。',
  },
  prog_weaponcrafting_rare: {
    name: '淬鍊至光亮',
    desc: '在武器鍛造中製作你的第一件稀有品質物品。',
  },
  prog_armorcrafting_rare: {
    name: '鍛造至完美',
    desc: '在護甲鍛造中製作你的第一件稀有品質物品。',
  },
  prog_jewelcrafting_rare: {
    name: '打磨至璀璨',
    desc: '在珠寶設計中製作你的第一件稀有品質物品。',
  },
  prog_jewelcrafting_50: {
    name: '琢面與花絲',
    desc: '珠寶設計技能達到50。',
  },
  prog_grandmaster_jewelcrafting: {
    name: '珠寶設計大宗師',
    desc: '珠寶設計技能達到125，此技藝的頂點。',
    title: '珠寶設計大宗師',
  },
  prog_inscription_rare: {
    name: '以佳墨寫就',
    desc: '在銘文學中製作你的第一件稀有品質物品。',
  },
  prog_inscription_50: {
    name: '羽筆與顏料',
    desc: '銘文學技能達到50。',
  },
  prog_grandmaster_inscription: {
    name: '銘文學大宗師',
    desc: '銘文學技能達到125，此技藝的頂點。',
    title: '銘文學大宗師',
  },
  prog_ready_for_an_adventure: {
    name: '整裝待發',
    desc: '從試煉之濱畢業：完成島上的每一堂課，然後敲響渡船鈴回到東溪鎮。',
  },
  soc_strongbox_outfitter: {
    name: '保險箱裝備師',
    desc: '解鎖你的第一個銀行背包欄位。',
  },
  soc_four_bags_deep: {
    name: '四袋俱全',
    desc: '解鎖銀行的全部四個背包欄位。',
  },
  dgn_ignivar: {
    name: '使者殞落',
    desc: '在最後泉源熔爐擊敗「伊格尼瓦，末焰使者」。',
  },
  dgn_ignivar_heroic: {
    name: '英雄：使者殞落',
    desc: '以英雄難度擊敗「伊格尼瓦，末焰使者」。',
  },
  dgn_varkhul: {
    name: '熔爐漸冷',
    desc: '在內環熔爐擊敗「末焰鍛父瓦爾庫爾」。',
  },
  dgn_varkhul_heroic: {
    name: '英雄：熔爐漸冷',
    desc: '以英雄難度擊敗「末焰鍛父瓦爾庫爾」。',
  },
  dgn_varkhul_flawless: {
    name: '餘燼不滅',
    desc: '以英雄難度擊敗「末焰鍛父瓦爾庫爾」，且沒有任何團隊成員死亡。',
    title: '未焚者',
  },
  hid_forgebreaker: {
    name: '解放之泉',
    desc: '親手鍛造碎爐者，攜帶完成的戰鎚回到梅琳身邊。',
  },
  col_set_bramblehide: {
    name: '魯茨的荊棘皮甲',
    desc: '發現魯茨的荊棘皮甲的每一個部件。',
  },
  col_deepest_cast: {
    desc: '取得Clockreel魚竿，這是唯一能釣到最深處魚獲的魚竿。',
    name: '最深一擲',
  },
  prog_first_planting: { desc: '在一塊田畦裡種下你的第一株作物。', name: '播種伊始' },
  chr_vale_first_harvest: {
    desc: '在東溪谷的一塊田畦裡採收你的第一株茁壯作物。',
    name: '谷地初果',
  },
  chr_marsh_first_harvest: {
    desc: '在泥沼濕地的一塊田畦裡採收你的第一株茁壯作物。',
    name: '泥炭新芽',
  },
  chr_peaks_first_harvest: {
    desc: '在荊峰高地的一塊田畦裡採收你的第一株茁壯作物。',
    name: '峭壁間的收成',
  },
  chr_evergarden_first_harvest: {
    desc: '在Evergarden的一塊田畦裡採收你的第一株茁壯作物。',
    name: '樂土方寸田',
  },
  col_golden_harvest: { desc: '收穫一次黃金豐收，讓整個區域都聽見這場消息。', name: '金色豐收' },
  prog_farming_100: { desc: '耕作熟練度達到100。', name: '豐收大師', title: '豐收大師' },
  col_farm_roster: { desc: '採收四座花園所種出的每一種作物。', name: '田壟無遺' },
  prog_field_to_feast: {
    desc: '烹調一桌頂級盛宴，讓整個團隊都能在桌前用餐。',
    name: '從田間到盛宴',
  },
  prog_legendmaker: {
    desc: '用造物契據將一件臻至完美的作品提升為傳說，並為它取一個獨一無二的名字。',

    name: '傳奇締造者',
  },
  exp_harbor_to_harbor: {
    name: '港口到港口',
    desc: '搭乘兩條渡船各往返一次：東溪至月棲鎮，燭港至望龍哨。',
  },
  exp_forge_helper: {
    name: '助鎚之手',
    desc: '在望龍哨幫助鐵匠瑪拉完成一面盾牌。',
  },
  exp_last_barricade: {
    name: '最後的路障',
    desc: '守住森林隘口的路障，擋下不死敵群。',
  },
  exp_borrowed_face: {
    name: '借來的臉',
    desc: '找出並擊敗混入芬橋守備隊中的借臉者。',
  },
  exp_windrider_slalom: {
    name: '御風者迴旋賽',
    desc: '在疾風崖峽谷完成機械滑翔翼滑降。',
  },
  exp_duskweave_dispatches: {
    name: '暮織急件',
    desc: '穿上薇拉莉的暮織斗篷，奪回強盜的急件。',
  },
  exp_wisp_maze: {
    name: '迷宮之光',
    desc: '尋回被偷走的錢袋，逃出常青園的迷宮。',
  },
  prog_rift_watch_trusted: {
    name: '裂隙守望的信任',
    desc: '在裂隙守望陣營中達到信任聲望。',
  },
  prog_church_order_trusted: {
    name: '教會修會的信任',
    desc: '在教會修會陣營中達到信任聲望。',
  },
  prog_automatons_trusted: {
    name: '機械造物的信任',
    desc: '在機械造物陣營中達到信任聲望。',
  },
  prog_rift_watch_champion: {
    name: '裂隙守望的冠軍',
    desc: '在裂隙守望陣營中達到冠軍聲望。',
    title: '裂隙守衛',
  },
  prog_church_order_champion: {
    name: '教會修會的冠軍',
    desc: '在教會修會陣營中達到冠軍聲望。',
    title: '晨曦守護者',
  },
  prog_automatons_champion: {
    name: '機械造物的冠軍',
    desc: '在機械造物陣營中達到冠軍聲望。',
    title: '鍛造大師',
  },
  prog_faction_champion_all: {
    name: '眾旗冠軍',
    desc: '在裂隙守望、教會修會與機械造物三大陣營中都達到冠軍聲望。',
  },
  exp_clue_first_casket: {
    name: '尋得寶藏',
    desc: '打開一次線索卷軸尋寶挖出的寶藏匣。',
  },
  exp_clue_ten_caskets: {
    name: '尋寶獵人',
    desc: '打開10個線索卷軸尋寶挖出的寶藏匣。',
    title: '尋寶獵人',
  },
  cmb_coinsack_caught: {
    name: '人贓俱獲',
    desc: '在埋藏的寶藏中擊殺錢袋竄賊，在牠帶著金幣逃脫前。',
  },
  exp_wisp_maze_hard: {
    name: '比暗影更明亮',
    desc: '在困難難度下尋回被偷走的錢袋，逃出常青園的迷宮。',
  },
  prog_titan: { name: '泰坦', desc: '累計獲得10,000,000點終身經驗。', title: '泰坦' },
  pvp_flag_1h: {
    name: '勇毅者',
    desc: '在存活且位於開放世界或PvP比賽時，保持世界PvP開啟，累計遊玩1小時。庇護所、PvE副本、死亡和下線都會暫停進度；關閉世界PvP會重設進度。獲得的頭銜永久保留。',
    title: '勇毅者',
  },
  pvp_flag_3h: {
    name: '抗爭者',
    desc: '在存活且位於開放世界或PvP比賽時，保持世界PvP開啟，累計遊玩3小時。庇護所、PvE副本、死亡和下線都會暫停進度；關閉世界PvP會重設進度。獲得的頭銜永久保留。',
    title: '抗爭者',
  },
  pvp_flag_6h: {
    name: '無畏者',
    desc: '在存活且位於開放世界或PvP比賽時，保持世界PvP開啟，累計遊玩6小時。庇護所、PvE副本、死亡和下線都會暫停進度；關閉世界PvP會重設進度。獲得的頭銜永久保留。',
    title: '無畏者',
  },
  pvp_flag_24h: {
    name: '不屈者',
    desc: '在存活且位於開放世界或PvP比賽時，保持世界PvP開啟，累計遊玩24小時。庇護所、PvE副本、死亡和下線都會暫停進度；關閉世界PvP會重設進度。獲得的頭銜永久保留。',
    title: '不屈者',
  },
  pvp_flag_168h: {
    name: '不敗者',
    desc: '在存活且位於開放世界或PvP比賽時，保持世界PvP開啟，累計遊玩7天。庇護所、PvE副本、死亡和下線都會暫停進度；關閉世界PvP會重設進度。獲得的頭銜永久保留。',
    title: '不敗者',
  },
  dgn_guild_first_contract: {
    name: '契約已簽',
    desc: '完成一份燈火大廳的每週地下城契約。',
  },
  dgn_guild_ten_contracts: {
    name: '告示板常客',
    desc: '完成10份燈火大廳的每週地下城契約。',
  },
  dgn_guild_fifty_contracts: {
    name: '契約老手',
    desc: '完成50份燈火大廳的每週地下城契約。',
  },
  feat_guild_writ_runner: {
    name: '令狀信使',
    desc: '以6枚燈火印章從燈火大廳軍需官加里克·霍爾特處購得。',
    title: '令狀信使',
  },
  feat_guild_hallsworn: {
    name: '大廳誓約者',
    desc: '以14枚燈火印章從燈火大廳軍需官加里克·霍爾特處購得。',
    title: '大廳誓約者',
  },
  feat_guild_of_lantern_hall: {
    name: '燈火大廳之人',
    desc: '以24枚燈火印章從燈火大廳軍需官加里克·霍爾特處購得。',
    title: '燈火大廳之人',
  },
  feat_gourdlight_doorsteps: {
    name: '家家門前',
    desc: '在南瓜燈之夜期間，向三座城鎮中每一位會應門的居民說「不給糖就搗蛋」。',
  },
  feat_gourdlight_errands: {
    name: '赫絲特的跑腿',
    desc: '赫絲特·葫蘆芯每日輪換的南瓜燈之夜差事，每一項至少完成一次。',
  },
  feat_gourdlight_frights: {
    name: '三鎮驚魂',
    desc: '在赫絲特的「哇！」差事中，分別嚇唬三座城鎮裡的一位居民。',
  },
  feat_gourdlight_eve_complete: {
    name: '南瓜燈之夜，從頭到尾',
    desc: '完整經歷南瓜燈之夜：擊敗老稻草獰笑，找到所有鬧鬼南瓜，完成赫絲特的每一項差事，敲遍每一扇門，並在三座城鎮各嚇唬一位居民。',
    title: '南瓜誓約者',
  },
  feat_gourdlight_guise: {
    name: '南瓜燈偽裝',
    desc: '在南瓜燈之夜期間，從野豬草地外田地裡的老稻草獰笑身上取得並擁有一頂雕刻南瓜頭。',
  },
  feat_old_thatchgrin: {
    name: '殘茬與灰燼',
    desc: '在南瓜燈之夜期間，協助擊敗野豬草地外南瓜田裡的老稻草獰笑。',
  },
  feat_title_gourdlit: {
    name: '南瓜燈輝者',
    desc: '在南瓜燈之夜期間，用南瓜燈糖向赫絲特·葫蘆芯換取南瓜燈輝令狀並閱讀。',
    title: '南瓜燈輝者',
  },
  feat_title_trickster: {
    name: '搗蛋鬼',
    desc: '在南瓜燈之夜期間，用南瓜燈糖向赫絲特·葫蘆芯換取搗蛋鬼令狀並閱讀。',
    title: '搗蛋鬼',
  },
  feat_title_hollow_grinned: {
    name: '空洞笑臉者',
    desc: '在南瓜燈之夜期間，用南瓜燈糖向赫絲特·葫蘆芯換取空洞笑臉令狀並閱讀。',
    title: '空洞笑臉者',
  },
  feat_pumpkin_hunter: {
    name: '南瓜獵人',
    desc: '在南瓜燈之夜期間，找到藏在世界各處的所有鬧鬼南瓜。',
    title: '空心者',
  },
};
