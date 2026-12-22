// Deed name / desc / title locale table for ja_JP (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  exp_arcane_calligraphy: {
    name: '揺るがぬ筆運び',
    desc: 'イーストブルック渓谷で秘術の書道を完了する。',
  },
  exp_arcane_calligraphy_gold: {
    name: '星明かりに記されて',
    desc: 'イーストブルック渓谷の秘術の書道でゴールド評価を獲得する。',
    title: 'ルーンを呼ぶ者',
  },
  exp_dawnhold_castle: {
    name: '庭園に開かれた扉',
    desc: 'ドーンホールド城を訪ね、日差しあふれる庭園の広間を巡ろう。',
  },
  exp_the_last_keep: {
    name: '静寂の広間',
    desc: '最後の砦の扉をくぐり、静まり返った広間を歩こう。',
  },
  pvp_bg_first_capture: {
    name: '手中の軍旗',
    desc: 'ソーンホロウ平原で旗を奪う。',
  },
  pvp_bg_first_win: {
    name: 'ソーンホロウ初陣を飾る',
    desc: 'ソーンホロウ平原で勝利する。',
  },
  pvp_bg_wins_25: {
    name: 'ソーンホロウの番人',
    desc: 'ソーンホロウ平原で25回勝利する。',
    title: '旗手',
  },
  pvp_bg_captures_100: {
    name: '百の軍旗',
    desc: 'ソーンホロウ平原で通算100枚の旗を奪う。',
  },
  dgn_rift: {
    name: 'リフト踏破者',
    desc: 'フロアボスを倒してリフトを攻略する。',
  },
  dgn_rift_s_rank: {
    name: 'リフトの君主',
    desc: 'Sランクのリフトを攻略する。リフトポータルが出現させうる最高難度の階級だ。',
  },
  dgn_helper_helper: {
    name: '助っ人',
    desc: 'その攻略の戦利品ロックがかかった状態で、レイドまたは英雄難易度のダンジョンの最終ボスを倒すグループを10回手伝う。',
    title: '助っ人',
  },
  dgn_helper_assistant: {
    name: '補佐役',
    desc: 'その攻略の戦利品ロックがかかった状態で、レイドまたは英雄難易度のダンジョンの最終ボスを倒すグループを25回手伝う。',
    title: '補佐役',
  },
  dgn_helper_oathkeeper: {
    name: '誓いの守り手',
    desc: 'その攻略の戦利品ロックがかかった状態で、レイドまたは英雄難易度のダンジョンの最終ボスを倒すグループを50回手伝う。',
    title: '誓いの守り手',
  },
  dgn_helper_lightbearer: {
    name: '光を掲げる者',
    desc: 'その攻略の戦利品ロックがかかった状態で、レイドまたは英雄難易度のダンジョンの最終ボスを倒すグループを100回手伝う。',
    title: '光を掲げる者',
  },
  dgn_helper_selfless: {
    name: '無私なる者',
    desc: 'その攻略の戦利品ロックがかかった状態で、レイドまたは英雄難易度のダンジョンの最終ボスを倒すグループを250回手伝う。',
    title: '無私なる者',
  },
  dgn_riftforged: {
    name: 'リフト鍛造',
    desc: '初めてのリフト鍛造の指輪を鍛え上げる。',
  },
  dgn_bound_to_the_beyond: {
    name: '彼方との絆',
    desc: 'リフト鍛造の指輪を伝説の超越の指輪へと強化する。',
  },
  dgn_flawless_resonance: {
    name: '完璧なる共鳴',
    desc: '超越の指輪の4つのソケットすべてに、ランクSS以上の宝石をはめ込む。',
  },
  dgn_transcendence: {
    name: '超越',
    desc: '超越の指輪の4つのソケットすべてに、ランクSSSの宝石をはめ込む。',
  },
  dgn_master_of_the_rift: {
    name: 'リフトの覇者',
    desc: '「リフト鍛造」「彼方との絆」「完璧なる共鳴」「超越」をすべて達成する。',
    title: 'リフトの覇者',
  },
  col_reliquary_rank_2: {
    name: '戦利品の守り手',
    desc: '聖遺物庫でキュレーターランク2に到達する（固有の聖遺物10種を収蔵）。',
    title: '戦利品の守り手',
  },
  col_reliquary_rank_3: {
    name: '目録編纂者',
    desc: '聖遺物庫でキュレーターランク3に到達する（固有の聖遺物25種を収蔵）。',
    title: '目録編纂者',
  },
  col_reliquary_rank_4: {
    name: '首席キュレーター',
    desc: '聖遺物庫でキュレーターランク4に到達する（固有の聖遺物50種を収蔵）。',
    title: '首席キュレーター',
  },
  col_reliquary_rank_5: {
    name: '永遠の戦利品',
    desc: '聖遺物庫でキュレーターランク5に到達する（固有の聖遺物100種を収蔵）。',
  },
  pvp_honor_sergeant: {
    name: '陣砕き',
    desc: '生涯名誉10,000を獲得する。使っても階級を失うことはない。',
    title: '陣砕き',
  },
  pvp_honor_knight_lieutenant: {
    name: '野荒らし',
    desc: '生涯名誉40,000を獲得する。本物の戦を一シーズン戦い抜いてきた証だ。',
    title: '野荒らし',
  },
  pvp_honor_field_marshal: {
    name: '戦の冠',
    desc: '生涯名誉150,000を獲得する。どのレルムでも希少であり、それでいい。',
    title: '戦の冠',
  },
  col_reliquary_complete: {
    name: '大いなる聖遺物庫',
    desc: 'キャラクターが所蔵できる聖遺物庫のすべての聖遺物を収蔵する。のちに目録が増えても、この記録が取り消されることはない。',
    title: '宝物庫のキュレーター',
  },
  col_reliquary_conquerors: {
    name: '征服者の棚',
    desc: '聖遺物庫の征服者の棚にあるすべての聖遺物を収蔵する。のちに目録が増えても、この記録が取り消されることはない。',
    title: '宝物庫破り',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'ナイスラクシスの照耀',
    desc: '聖遺物庫の「英雄: ナイスラクシスのレイド」のページを照耀する。',
    title: 'ナイスラクシスの光',
  },
  col_reliquary_illum_thunzharr: {
    name: 'サンザールの照耀',
    desc: '聖遺物庫の「サンザール、目覚めし峰」のページを照耀する。',
    title: 'サンザールの光',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: '聖所の照耀',
    desc: '聖遺物庫の「英雄: 墓ワームの聖所」のページを照耀する。',
    title: '聖所の光',
  },
  chr_drakemaw_broodlord: {
    name: '卵砕き',
    desc: '咆哮と薙ぎ払い、そして業火をくぐり抜け、卵に囲まれた火口の巣主を討ち取れ。',
  },
  chr_maw_matriarch: {
    name: '空の静寂',
    desc: 'ドレイクモウを見下ろす火口のねぐらで、シンドラレス、火口の母竜を討ち取れ。',
  },
  chr_frostveil_gatherer: {
    name: '段丘の収穫',
    desc: 'Frostveilで鉱脈、木立、薬草畑を収穫する。',
  },
  chr_frostveil_first_cast: {
    name: '湖沼の初氷',
    desc: 'Frostveilの水辺で魚を釣る。',
  },
  chr_amberfall_gatherer: {
    name: 'Amberfallの収穫',
    desc: 'Amberfallで鉱脈、木立、薬草畑を収穫する。',
  },
  chr_amberfall_first_cast: {
    name: '大湿原の一匹',
    desc: 'Amberfallの水辺で魚を釣る。',
  },
  chr_nightbloom_gatherer: {
    name: '夢見る収穫',
    desc: 'Nightbloomで鉱脈、木立、薬草畑を収穫する。',
  },
  chr_nightbloom_first_cast: {
    name: '月の泉の波紋',
    desc: 'Nightbloomの水辺で魚を釣る。',
  },
  chr_wraithwood_gatherer: {
    name: '樹冠の下の収穫',
    desc: 'Wraithwoodで鉱脈、木立、薬草畑を収穫する。',
  },
  chr_wraithwood_first_cast: {
    name: '鏡の入り江への一投',
    desc: 'Wraithwoodの水辺で魚を釣る。',
  },
  chr_palmreach_gatherer: {
    name: '椰子浜の収穫',
    desc: 'Palmreachで鉱脈、木立、薬草畑を収穫する。',
  },
  chr_palmreach_first_cast: {
    name: 'サファイア潟への一投',
    desc: 'Palmreachの水辺で魚を釣る。',
  },
  chr_evergarden_gatherer: {
    name: '花壇の恵み',
    desc: 'Evergardenで鉱脈、木立、薬草畑を収穫する。',
  },
  chr_evergarden_first_cast: {
    name: '花びら池への一投',
    desc: 'Evergardenの水辺で魚を釣る。',
  },
  pvp_card_duel_first_win: {
    name: '我が流儀',
    desc: 'カードマスターのもとでカードデュエルに勝利する。',
  },
  prog_first_steps: {
    name: 'はじめの一歩',
    desc: 'レベル2に到達し、長い旅路の最初の一歩を踏み出す。',
  },
  prog_finding_your_feet: {
    name: '足慣らし',
    desc: 'レベル5に到達する。荒野は早くも、少しだけ小さく見える。',
  },
  prog_double_digits: { name: '二桁の大台', desc: 'レベル10に到達し、タレントを解放する。' },
  prog_the_long_middle: { name: '長い道の半ば', desc: 'レベル15に到達する。' },
  prog_level_cap: { name: '頂の眺め', desc: 'レベル上限であるレベル20に到達する。' },
  prog_well_rested: {
    name: '英気を養う',
    desc: '休息経験値を得るまで、宿屋に腰を落ち着けてくつろぐ。',
  },
  prog_talented: { name: '価値ある1ポイント', desc: '最初のタレントポイントを振る。' },
  prog_specialized: { name: '所信表明', desc: '特化を選び、その象徴となるアビリティを習得する。' },
  prog_deep_roots: { name: '深き根', desc: '最終段のタレントにポイントを振る。' },
  prog_full_build: {
    name: '六段の極み',
    desc: '1つのビルドで全6段のタレントから1つずつ選択する。',
  },
  prog_veteran: { name: '古参', desc: '生涯経験値250,000を獲得する。', title: '古参' },
  prog_champion: { name: '勇者', desc: '生涯経験値500,000を獲得する。', title: '勇者' },
  prog_paragon: { name: '範士', desc: '生涯経験値1,000,000を獲得する。', title: '範士' },
  prog_mythic: { name: '神話', desc: '生涯経験値2,500,000を獲得する。', title: '神話' },
  prog_eternal: { name: '永遠', desc: '生涯経験値5,000,000を獲得する。', title: '永遠' },
  prog_prestige: {
    name: 'もう一度はじめから',
    desc: 'レベル上限に達したのち、もう一度バーを満たしてプレステージランク1を手にする。',
  },
  prog_prestige_5: { name: '三つ子の魂', desc: 'プレステージランク5に到達する。' },
  prog_prestige_10: { name: '永久機関', desc: 'プレステージランク10に到達する。' },
  prog_first_harvest: { name: '野の実り', desc: '初めて採集ポイントを収穫する。' },
  prog_mining_100: { name: '血は鉱脈より濃し', desc: '採掘の熟練度100に到達する。' },
  prog_logging_100: { name: '心材断ち', desc: '伐採の熟練度100に到達する。' },
  prog_herbalism_100: { name: '野辺の名人', desc: '薬草学の熟練度100に到達する。' },
  prog_master_gatherer: {
    name: '採集の達人',
    desc: 'いずれか3つの採集職で熟練度100に到達する。',
  },
  prog_first_craft: { name: '手仕事の味', desc: '初めての製作を成功させる。' },
  prog_craft_specialist: {
    name: '秘伝の技',
    desc: 'いずれかひとつの製作スキルで75に到達し、その特化の恩恵を解放する。',
  },
  prog_around_the_ring: { name: '環をひと巡り', desc: '5種類の異なる製作スキルで25に到達する。' },
  cmb_first_blood: { name: '初陣の血', desc: '初めての敵を打ち倒す。' },
  cmb_slayer: { name: '討伐者', desc: '敵を1,000体倒す。' },
  cmb_legion_of_one: { name: '一騎当千', desc: '敵を10,000体倒す。' },
  cmb_heavy_hitter: { name: '剛打の使い手', desc: '合計500,000のダメージを与える。' },
  cmb_critical_eye: { name: '会心の眼', desc: 'クリティカルヒットを500回命中させる。' },
  cmb_giantslayer: { name: '巨人殺し', desc: '自分より5レベル以上高い敵にとどめの一撃を放つ。' },
  cmb_first_fall: { name: '埃を払って立て', desc: '初めて死ぬ。誰にでもあることだ。' },
  dgn_hollow_crypt: { name: '墓所破り', desc: '虚ろの墓所で墓呼びのモーセンを倒す。' },
  dgn_sunken_bastion: {
    name: '解けた霧の縛め',
    desc: '沈んだ砦でフォグバインダーのヴァエルを倒す。',
  },
  dgn_drowned_temple: { name: '月を沈める', desc: '溺れし神殿で「イソレイ、溺月の化身」を倒す。' },
  dgn_gravewyrm_sanctum: {
    name: '地の底のワーム',
    desc: '墓ワームの聖所で墓ワームのコルズルを倒す。',
  },
  dgn_hollow_crypt_heroic: {
    name: '英雄: 虚ろの墓所',
    desc: '英雄難易度の虚ろの墓所で墓呼びのモーセンを倒す。',
  },
  dgn_sunken_bastion_heroic: {
    name: '英雄: 沈んだ砦',
    desc: '英雄難易度の沈んだ砦でフォグバインダーのヴァエルを倒す。',
  },
  dgn_drowned_temple_heroic: {
    name: '英雄: 溺れし神殿',
    desc: '英雄難易度の溺れし神殿で「イソレイ、溺月の化身」を倒す。',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: '英雄: 墓ワームの聖所',
    desc: '英雄難易度の墓ワームの聖所で墓ワームのコルズルを倒す。',
  },
  dgn_nythraxis: {
    name: '災厄、ここに果てる',
    desc: '封印された王家の扉の先で「ナイスラクシス、ソーンピークの災厄」を倒す。',
  },
  dgn_nythraxis_heroic: {
    name: '英雄: 災厄、ここに果てる',
    desc: '英雄難易度で「ナイスラクシス、ソーンピークの災厄」を倒す。',
  },
  dgn_thornpeak_rounds: {
    name: '巡り巡って',
    desc: '虚ろの墓所、沈んだ砦、溺れし神殿、墓ワームの聖所を攻略する。',
  },
  dgn_deepward: {
    name: '深淵の護り手',
    desc: 'すべてのダンジョンとレイド、そして両方のデルヴを英雄難易度で制覇する。',
  },
  dgn_mark_circuit: {
    name: '完全周回',
    desc: '1日のうちに、4つの英雄ダンジョンすべてで英雄の証を手に入れる。',
  },
  dgn_boss_clears_50: { name: '五十の扉の先', desc: 'ダンジョン最奥のボスを50体倒す。' },
  dgn_morthen_flawless: {
    name: '骨折り知らず',
    desc: 'パーティメンバーを1人も死なせずに、英雄難易度で墓呼びのモーセンを倒す。',
  },
  dgn_morthen_trio: { name: '墓に挑む三人', desc: '3人以下のプレイヤーで墓呼びのモーセンを倒す。' },
  dgn_olen_arc: {
    name: '死神かわし',
    desc: '刈り取りの弧を現在の標的以外の誰にも当てさせずに、騎士司令官オレンを倒す。',
  },
  dgn_vael_thralls: {
    name: '下僕はお断り',
    desc: '呼び出される溺れた下僕をすべて倒しきった上で、フォグバインダーのヴァエルを倒す。',
  },
  dgn_ysolei_moonspawn: {
    name: '月の落とし子、残らず',
    desc: '呼び出される月の落とし子をすべて倒しきった上で、イソレイを倒す。',
  },
  dgn_ysolei_flawless: {
    name: '乾いた瞳',
    desc: 'パーティメンバーを1人も死なせずに、英雄難易度で「イソレイ、溺月の化身」を倒す。',
  },
  dgn_velkhar_bonewalkers: {
    name: '墓に還れ',
    desc: '甦った骨歩きをすべて破壊してから、大死霊術師ヴェルカーを倒す。',
  },
  dgn_korzul_flawless: {
    name: 'ワーム討ち',
    desc: 'パーティメンバーを1人も死なせずに、英雄難易度で墓ワームのコルズルを倒す。',
    title: 'ワーム討ち',
  },
  dgn_sanctum_speed: {
    name: '聖所駆け',
    desc: 'パーティが墓ワームの聖所を確保してから15分以内に、墓ワームのコルズルを倒す。',
  },
  dgn_nythraxis_gravebreaker: {
    name: '王に跪かず',
    desc: '墓砕きを現在の標的以外の誰にも当てさせずに、ナイスラクシスを倒す。',
  },
  dgn_nythraxis_wardens: {
    name: '護り石の番人',
    desc: 'すべての不死の憤怒を着弾前に打ち破った上で、ナイスラクシスを倒す。',
  },
  dgn_nythraxis_deathless: {
    name: '不死身の中の不死身',
    desc: 'レイドの誰ひとり死なせずに、英雄難易度で「ナイスラクシス、ソーンピークの災厄」を倒す。',
    title: '不死身',
  },
  cmb_thunzharr: {
    name: 'かくして山は倒れた',
    desc: 'ストームクラッグで「サンザール、目覚めし峰」を打ち倒す。',
  },
  cmb_thunzharr_unbroken: {
    name: '峰砕き',
    desc: '最初の一撃から最後の吐息まで一度も死なずに、「サンザール、目覚めし峰」を打ち倒す。',
    title: '峰砕き',
  },
  cmb_thunzharr_ten: { name: '山崩しの常連', desc: '「サンザール、目覚めし峰」を10回打ち倒す。' },
  dlv_reliquary: { name: '聖遺物庫の走り手', desc: '崩れた聖遺物庫を攻略する。' },
  dlv_reliquary_heroic: {
    name: '英雄：崩れた聖遺物庫',
    desc: '崩れた聖遺物庫を英雄ティアで攻略する。',
  },
  dlv_litany: { name: '連祷を鎮めよ', desc: '溺れし連祷を攻略する。' },
  dlv_litany_heroic: { name: '英雄：溺れし連祷', desc: '溺れし連祷を英雄ティアで攻略する。' },
  dlv_lore_journal: { name: '欄外の書き込み', desc: 'デルヴ日誌の項目5つをすべて解放する。' },
  dlv_companion_max: { name: '深みの友', desc: 'デルヴの相棒を最高位まで育て上げる。' },
  dlv_companions_both: {
    name: '灯る二つのランタン',
    desc: '侍祭テッサとエッダ・リードハンド、二人のデルヴの相棒をどちらも最高位まで育て上げる。',
  },
  dlv_clears_50: { name: '五十尋の深み', desc: 'デルヴの探索を50回完遂する。' },
  dlv_solo_heroic: {
    name: 'ふたりで満員',
    desc: '他のプレイヤーを連れず、自分と相棒だけで英雄ティアのデルヴを攻略する。',
  },
  dlv_tumbler_premium: {
    name: '錠前師の道、その極み',
    desc: '護りの掛かった聖遺物庫の宝箱に最高の賭け金で挑み、ただ一度きりの機会で、しくじりなく開け切る。',
  },
  dlv_rite_flawless: {
    name: '一言一句、違わず',
    desc: '溺れし聖遺物庫の儀式を一度も間違えずに完遂する。',
  },
  dlv_varric_ringers: {
    name: '鳴りやむ鐘',
    desc: '彼が甦らせる葬儀の鐘鳴らしをすべて先に仕留めてから、助祭ヴァンドリックを倒す。',
  },
  dlv_nhalia_bells: {
    name: '鐘鎮め',
    desc: 'パーティの誰ひとり鳴り響く鐘に打たれることなく、修道女ナリア、溺れし聖歌を打ち倒す。',
    title: '鐘鎮め',
  },
  chr_vale_chapter_i: {
    name: '渓谷年代記 第一章',
    desc: 'ソールの年代記の第一章を仕上げる：イーストブルックでの手始めの使い走り、渓谷の地勢、そして生業の最初の味見。',
  },
  chr_vale_chapter_ii: {
    name: '渓谷年代記 第二章',
    desc: '山賊、マーロック、鉱山の害獣を討ち、聖遺物庫に挑んで、ソールの年代記の第2章を完了する。',
  },
  chr_vale_chapter_iii: {
    name: '渓谷の年代記',
    desc: '渓谷の物語を最後まで見届ける：グレイブコーラーの正体を暴き、虚ろの墓所を浄め、渓谷に名だたる恐怖をことごとく討ち倒す。',
    title: '渓谷の語り部',
  },
  chr_vale_gatherer: {
    name: '地の恵みに生きる',
    desc: 'イーストブルック渓谷で鉱脈、木立、薬草の茂みをそれぞれ採取する。',
  },
  chr_vale_first_cast: {
    name: '鏡の湖に潜むもの',
    desc: 'イーストブルック渓谷の水辺で魚を釣り上げる。',
  },
  chr_vale_packbreaker: { name: '群れ崩し', desc: '10秒以内に森の狼を3体倒す。' },
  chr_vale_cup_debut: {
    desc: 'ソウフィールドで行われるヴェイルカップの試合に出場し、ボールに触れる。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: '銅の手桶の挑戦者',
  },
  chr_vale_rares: {
    name: '渓谷の恐怖',
    desc: 'イーストブルック渓谷に名だたる5体の恐怖、老グレイジョー、モガー、トンネルキングのグリックス、ヴァーラン隊長、魂縛りマルドレクを討ち倒す。',
  },
  chr_marsh_chapter_i: {
    name: '湿地年代記 第一章',
    desc: 'オズリック・フェンの年代記の第一章を仕上げる：フェンブリッジの召集に応じ、土手道を確保し、沼沢の姿かたちを知る。',
  },
  chr_marsh_chapter_ii: {
    name: '湿地年代記 第二章',
    desc: 'オズリック・フェンの年代記の第二章を仕上げる：ウィドウどもを焼き払い、溺れ死者を眠りにつかせ、タラのゴッドファーザーを釣り上げ、連祷へ挑む。',
  },
  chr_marsh_chapter_iii: {
    name: 'マイアフェンの年代記',
    desc: '沼沢の物語を最後まで見届ける：教団の野営地を打ち砕き、沈んだ砦でフォグバインダーを黙らせ、霧に名だたる恐怖をことごとく討ち倒す。',
    title: 'マイアフェンの語り部',
  },
  chr_marsh_gatherer: {
    name: 'フェンブリッジの採集行',
    desc: 'マイアフェン湿地で鉱脈、木立、薬草の茂みをそれぞれ採取する。',
  },
  chr_marsh_unburst: {
    name: '胞子の上に立つな',
    desc: '腐食胞子の破裂に巻き込まれることなく、沼の膨れ者を8体倒す。',
  },
  chr_marsh_hush_the_mending: {
    name: '手当てを封じよ',
    desc: 'グレイブコーラーの野営地で、グレイブコーラーの癒し手を、その世話を受ける信徒の誰よりも先に仕留める。',
  },
  chr_marsh_rares: {
    name: '霧に名だたる者',
    desc: 'マイアフェン湿地に名だたる3体の恐怖、貪るマイアジョー、溺れし者スルームトゥース、シスター・ナリアを討ち倒す。',
  },
  chr_peaks_chapter_i: {
    name: '高地年代記 第一章',
    desc: 'ゼンジーの年代記の第一章を仕上げる：尾根の道を掃討し、巣穴を空にし、ハイウォッチが守るすべての道を知る。',
  },
  chr_peaks_chapter_ii: {
    name: '高地年代記 第二章',
    desc: 'ゼンジーの年代記の第二章を仕上げる：ドログマーの戦営を打ち破り、目覚めゆく嵐を読み解き、グリマーミアが輝くその畔に立つ。',
  },
  chr_peaks_chapter_iii: {
    name: 'ソーンピークの年代記',
    desc: '山の物語を最後まで見届ける：竜誓団を壊滅させ、聖所を鎮め、目覚めし峰を打ち倒し、岩山に名だたる恐怖をことごとく討ち倒す。',
    title: 'ソーンピークの語り部',
  },
  chr_peaks_sparring: {
    name: '城壁の型稽古',
    desc: '訓練用ダミーに合計1,000のダメージを与える。',
  },
  chr_peaks_glimmer_cast: {
    name: '冷たい水、さらに冷たい光',
    desc: 'グリマーミアで魚を釣り上げる。',
  },
  chr_peaks_moongate: {
    name: '冷たき門をくぐって',
    desc: 'グリマーミアの岸辺にある月の門をくぐり抜ける。',
  },
  chr_peaks_waking_witness: {
    name: '歩く山',
    desc: 'サンザール、目覚めし峰が山を練り歩くその姿をこの目で見る。',
  },
  chr_peaks_rares: {
    name: '岩山に刻まれし名',
    desc: 'ソーンピーク高地に名だたる4体の恐怖、鉄脈の現場監督、頭蓋砕きブルトーク、燃え翼のヴォスカル、髄王ヴァーカスを討ち倒す。',
  },
  col_discovery_25: {
    name: 'ためこみ屋',
    desc: '25種類のアイテムを発見する（アイテムは初めて所持品に入った時点で数えられる）。',
  },
  col_discovery_75: { name: '光り物好きのカササギ', desc: '75種類のアイテムを発見する。' },
  col_discovery_150: {
    name: '驚異の陳列棚',
    desc: '150種類のアイテムを発見する。',
    title: '蒐集家',
  },
  col_discovery_250: { name: '大いなる目録', desc: '250種類のアイテムを発見する。' },
  col_first_rare: { name: 'サムシング・ブルー', desc: '初めてレア品質のアイテムを手に入れる。' },
  col_first_epic: { name: '高貴なる紫', desc: '初めてエピック品質のアイテムを手に入れる。' },
  col_first_legendary: {
    name: '果報は橙色',
    desc: '初めてレジェンダリー品質のアイテムを手に入れる。',
  },
  col_set_vale_arcanist: {
    name: '渓谷の秘術師の礼装',
    desc: '渓谷の秘術師の礼装の全部位を発見する。',
  },
  col_set_boundstone_vanguard: { name: '束縛石の先鋒', desc: '束縛石の先鋒の全部位を発見する。' },
  col_set_greyjaw_stalker: {
    name: 'グレイジョー追跡者の装具',
    desc: 'グレイジョー追跡者の装具の全部位を発見する。',
  },
  col_set_deathlord: {
    name: 'バロウロードの戦装備',
    desc: 'バロウロードの戦装備の全部位を発見する。',
  },
  col_set_wyrmshadow: {
    name: 'ナイトファングの装束',
    desc: 'ナイトファングの装束の全部位を発見する。',
  },
  col_set_necromancers: {
    name: 'モーンウィーヴの衣',
    desc: 'モーンウィーヴの衣の全部位を発見する。',
  },
  col_set_crownforged: {
    name: 'ボーンロートの礼装',
    desc: 'ボーンロートの礼装の全部位を発見する。',
  },
  col_set_nighttalon: {
    name: 'ダイアファングの毛皮',
    desc: 'ダイアファングの毛皮の全部位を発見する。',
  },
  col_set_soulflame: {
    name: 'レイスファイアの礼装',
    desc: 'レイスファイアの礼装の全部位を発見する。',
  },
  col_set_stormcallers: {
    name: 'ゲイルコールの装束',
    desc: 'ゲイルコールの装束の全部位を発見する。',
  },
  col_seven_regalia: {
    name: '七揃いの衣装箪笥',
    desc: 'エピック防具全7系統、その全部位を発見する。',
    title: '絢爛',
  },
  col_true_colors: { name: '本当の色', desc: 'クラス既定以外の見た目を身にまとって戦場に出る。' },
  col_all_slots: {
    name: '十一分の隙もなし',
    desc: '11か所の装備枠すべてに同時にアイテムを装備する。',
  },
  col_quartermaster_buyout: {
    name: 'お得意様',
    desc: '補給係ヴェックスの装備品全10点を発見する。',
  },
  col_glimmerfin: {
    name: '希望のきらめき',
    desc: '日映えの錦鯉を釣り上げる。',
  },
  col_full_creel: {
    name: '満杯の魚籠',
    desc: '渓谷、湿地、高地の水辺で釣れるコモンの獲物6種をすべて発見する。',
  },
  col_junk_drawer: { name: 'がらくたの引き出し', desc: 'プア品質のアイテムを10種類発見する。' },
  pvp_arena_first_match: {
    name: '砂の洗礼',
    desc: '灰燼のコロシアムで、どちらかの部門のランク戦を戦う。',
  },
  pvp_arena_first_win: {
    name: '沸き立つ観衆',
    desc: 'どちらかの部門でアリーナのランク戦に勝利する。',
  },
  pvp_arena_1v1_1600: {
    name: 'コロシアムの挑戦者',
    desc: 'アリーナの1v1部門でレート1600に到達する。',
  },
  pvp_arena_1v1_1750: {
    name: 'コロシアムの好敵手',
    desc: 'アリーナの1v1部門でレート1750に到達する。',
  },
  pvp_arena_1v1_1900: {
    name: 'グラディエーター',
    desc: 'アリーナの1v1部門でレート1900に到達する。',
    title: 'グラディエーター',
  },
  pvp_arena_2v2_1600: { name: '二人三脚', desc: 'アリーナの2v2部門でレート1600に到達する。' },
  pvp_arena_2v2_1750: { name: '戦慄の二人組', desc: 'アリーナの2v2部門でレート1750に到達する。' },
  pvp_arena_2v2_1900: { name: '完璧なる連携', desc: 'アリーナの2v2部門でレート1900に到達する。' },
  pvp_duel_first_win: { name: '表へ出ろ', desc: '決闘に勝利する。' },
  pvp_duel_grace: { name: '謙虚さの心得', desc: '威厳をおおむね保ったまま、決闘に敗れる。' },
  pvp_vcup_first_match: {
    desc: 'ソウフィールドでヴェイルカップの試合を、勝敗にかかわらず最後まで戦い抜く。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: 'ピッチに立つ',
  },
  pvp_vcup_first_win: {
    name: '初めての銀杯',
    desc: 'レート制ヴェイルカップの試合に勝利する。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
  },
  pvp_vcup_wins_10: {
    name: '熟練ボアボーラー',
    desc: 'レート制ヴェイルカップの試合で10勝する。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
  },
  pvp_vcup_wins_25: {
    desc: 'レート制ヴェイルカップの試合で25勝する。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: 'ボアボールの伝説',
    title: 'ボアボールの伝説',
  },
  pvp_vcup_first_goal: {
    name: 'まずは一点',
    desc: 'レート制ヴェイルカップの試合でゴールを決める。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
  },
  pvp_vcup_hat_trick: {
    desc: '3対3以上のレート制ヴェイルカップの試合で、1試合に3ゴールを決める。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: 'ハットトリックの英雄',
  },
  pvp_vcup_golden_goal: {
    desc: 'レート制ヴェイルカップの試合を決めるゴールデンゴールを決める。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: '黄金の瞬間',
  },
  pvp_vcup_first_save: {
    desc: '3対3以上のレート制ヴェイルカップの試合で、キーパーとしてセーブする。手の感触を試すほど速いシュートだけが対象で、やさしいキャッチは対象外。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: '鉄壁の両手',
  },
  pvp_vcup_clean_sheet: {
    desc: '3対3以上のレート制ヴェイルカップの試合で、キーパーとして無失点で勝利する。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: '何ひとつ通さない',
  },
  pvp_vcup_guild_win: {
    desc: '自分のギルドの旗を掲げて参加したレート制ヴェイルカップの試合に勝利する。ヴェイルカップの試合はもうプレイできないため、新たに獲得することはできない。',
    name: '旗の名にかけて',
  },
  pvp_fiesta_first_bout: {
    desc: '勝敗にかかわらず、Fiestaの2対2の試合を最後まで戦い抜く。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
    name: '宴への乱入者',
  },
  pvp_fiesta_first_win: {
    name: '宴の主役',
    desc: 'Fiestaの2対2の試合に勝利する。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
  },
  pvp_fiesta_double: {
    name: '二丁上がり',
    desc: 'Fiestaで4秒以内に2回テイクダウンする。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
  },
  pvp_fiesta_shutdown: {
    desc: '3連勝以上のFiestaの敵をテイクダウンする。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
    name: '祭りに水を差す者',
  },
  pvp_fiesta_full_build: {
    desc: '3ウェーブすべてで強化を1つ固定した状態で、Fiestaの試合に勝利する。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
    name: '宴の正装',
  },
  pvp_fiesta_powerups: {
    desc: 'リングの4種のパワーアップ、スピードデーモン、コロッサス、ムーンブーツ、バーサーカーを、それぞれ少なくとも1回取得する。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
    name: '全部ひとつずつ',
  },
  pvp_fiesta_five_kills: {
    name: '宴を背負う者',
    desc: '1回のFiestaの試合で5回テイクダウンする。Fiestaの試合はアリーナのキューからなくなったため、新たに獲得することはできない。',
  },
  soc_first_party: { name: '持つべきものは仲間', desc: '他のプレイヤーとパーティを組む。' },
  soc_full_house: { name: 'フルハウス', desc: '5人満員のパーティでダンジョンを攻略する。' },
  soc_guild_joined: { name: '同じ旗の下に', desc: 'ギルドの一員になる。' },
  soc_guild_founded: { name: '創設者の羽ペン', desc: '自分のギルドを設立する。' },
  soc_first_trade: { name: '公正な取引', desc: '他のプレイヤーとの取引を成立させる。' },
  soc_first_sale: { name: '本日開店', desc: '世界市場での初めての売上金を受け取る。' },
  soc_steady_custom: {
    name: '堅実な商い',
    desc: '世界市場の売上から生涯累計10ゴールドを受け取る。',
  },
  soc_market_magnate: {
    name: '市場の豪商',
    desc: '世界市場の売上から生涯累計100ゴールドを受け取る。',
    title: '豪商',
  },
  soc_by_ravens_wing: {
    name: '鴉の翼に乗せて',
    desc: '硬貨か小包を託したレイヴンポストの手紙を送る。',
  },
  soc_room_for_more: { name: 'まだまだ入る', desc: '銀行の拡張を初めて購入する。' },
  soc_gilded_strongbox: {
    name: '金張りの金庫',
    desc: '出納官が売ってくれる銀行の拡張をすべて購入する。',
  },
  soc_meet_bursar: {
    name: '我らフェルナンドを信ず',
    desc: 'イーストブルックで金張りの金庫を預かる出納官フェルナンドのもとを訪れ、敬意を表する。',
  },
  soc_pocket_money: { name: '小遣い銭', desc: '硬貨を生涯累計で1ゴールド拾い集める。' },
  soc_heavy_purse: { name: 'ずっしり重い財布', desc: '硬貨を生涯累計で10ゴールド拾い集める。' },
  soc_wyrms_hoard: { name: 'ワームの財宝', desc: '硬貨を生涯累計で100ゴールド拾い集める。' },
  soc_civic_duty: { name: '市民の務め', desc: '町の重点ポイントを初めて割り振る。' },
  exp_long_road_north: {
    name: '北への長い道',
    desc: '3つの拠点集落、イーストブルック、フェンブリッジ、ハイウォッチをすべて訪れる。',
  },
  exp_vale_wayfarer: {
    name: '渓谷の旅人',
    desc: 'イーストブルック渓谷の名のある場所11か所をすべて訪れる。',
  },
  exp_marsh_wayfarer: {
    name: '湿地の旅人',
    desc: 'マイアフェン湿地の名のある場所8か所をすべて訪れる。',
  },
  exp_peaks_wayfarer: {
    name: '高地の旅人',
    desc: 'ソーンピーク高地の名のある場所10か所をすべて訪れる。',
  },
  exp_world_traveler: {
    name: '世界を巡る者',
    desc: '3つの地方すべてで「旅人」の功績を獲得する。',
    title: '旅人',
  },
  exp_something_shiny: { name: 'きらりと光るもの', desc: '地面できらめく物を拾い上げる。' },
  prog_guildsworn: {
    name: '技巧に誓いし者',
    desc: 'アーキタイプの組み合わせに調律し、その製作技を本格的に磨き始める。',
    title: '技巧に誓いし者',
  },
  exp_first_ore: {
    name: 'つるはし、石を打つ',
    desc: '初めての鉱脈から鉱石を採掘する。',
  },
  exp_first_timber: { name: '倒れるぞーっ！', desc: '初めての立ち木を伐採する。' },
  exp_first_herb: { name: '緑の指', desc: '初めての薬草を摘み取る。' },
  feat_era_cap: { name: '第一の時代の申し子', desc: '第一の時代のさなかにレベル20へ到達した。' },
  feat_book_complete: { name: '書のすべて', desc: '功績の書に載るすべての功績を獲得する。' },
  feat_brightwood_relic: {
    name: 'ブライトウッドの追憶',
    desc: '旧きブライトウッドの遺品、茨革のジャーキンまたは君主の王冠を持ち続ける。',
  },
  hid_saul_footnote: {
    name: '歴史の脚注',
    desc: '年代記官ソールに休む間もなく9回つきまとった。',
    title: '脚注',
  },
  hid_gilded_tour: { name: '金張り巡りの旅', desc: '金張りの金庫の3つの支店すべてで取引をした。' },
  hid_fall_death: { name: '重力は常に勝つ', desc: '地面との長い対話の末に死んだ。' },
  hid_keepers_toll_twice: {
    name: '番人は二度取り立てる',
    desc: '「番人の通行料」がまだ重くのしかかっているうちに死んだ。',
  },
  hid_roll_hundred: { name: 'ナチュラル100', desc: '素の/rollで100ぴったりを出した。' },
  hid_yumi_cheer: {
    name: 'ユミの一番のファン',
    desc: '試合の最中、ユミの耳に届くところで声援を送った。',
  },
  hid_bountiful_coffer: { name: '紫の宝匣', desc: '錠が噛んでしまう前に豊穣の宝匣をこじ開けた。' },
  hid_companion_save: {
    name: '彼女の目の黒いうちは',
    desc: 'デルヴの相棒が、倒れた仲間を引きずり起こして立たせた。',
  },
  hid_codfather: {
    name: 'ファミリーの一員に',
    desc: 'ディープフェンの浅瀬からタラのゴッドファーザーを引きずり上げた。',
  },
  prog_crown_below: {
    name: '地の底の王冠',
    desc: '安らがぬ骨の野から王ナイスラクシスの墓所まで王冠の行方を辿り、「災厄の終わり」を成し遂げる。',
  },
  prog_mere_at_rest: {
    name: '湖水は眠りにつく',
    desc: '聖歌隊を沈黙させ、蒼渦を討ち、溺月を安らかな眠りにつかせて、オンドレル・ヴェインの見張りを最後まで見届ける。',
  },
  prog_callused_hands: {
    name: '手のマメも勲章',
    desc: '「どの手にも生業を」を完了し、イーストブルックの生業で最初のマメをこしらえる。',
  },
  prog_tools_of_the_trade: {
    name: '商売道具',
    desc: '製作拠点で製作を1回完了する。',
  },
  dgn_nythraxis_crypt: {
    name: '墓所が守りしもの',
    desc: '放棄された地下墓所へ足を踏み入れ、その守護者たちから要石の両片と古い日誌を回収する。',
  },
  chr_marsh_first_cast: { name: '葦間のウナギ', desc: 'マイアフェン湿地の水辺で魚を釣り上げる。' },
  prog_masterwright: {
    name: '名工',
    desc: '初めての傑作を打ち上げる。あまりの出来栄えに、ゾーン全体にその名が轟く。',
    title: '名工',
  },
  prog_fishing_100: {
    name: '塩の古株',
    desc: '釣りの熟練度100に到達する。',
  },
  prog_master_angler: {
    name: '釣りの達人',
    desc: '釣りの熟練度200に到達し、釣り師の技の頂点に立つ。',
    title: '釣りの達人',
  },
  prog_engineering_50: {
    name: '歯車と弾薬',
    desc: '工作のスキルで50に到達する。',
  },
  prog_alchemy_50: {
    name: '奇妙な調合',
    desc: '錬金術のスキルで50に到達する。',
  },
  prog_cooking_50: {
    name: '百戦錬磨の料理人',
    desc: '料理のスキルで50に到達する。',
  },
  prog_leatherworking_50: {
    name: 'なめし師の生業',
    desc: '皮革加工のスキルで50に到達する。',
  },
  prog_tailoring_50: {
    name: '細やかな縫い目',
    desc: '裁縫のスキルで50に到達する。',
  },
  prog_enchanting_50: {
    name: '秘術のきらめき',
    desc: 'エンチャントのスキルで50に到達する。',
  },
  prog_weaponcrafting_50: {
    name: '刃と焼き入れ',
    desc: '武器鍛冶のスキルで50に到達する。',
  },
  prog_armorcrafting_50: {
    name: '鎚と板金',
    desc: '防具鍛冶のスキルで50に到達する。',
  },
  prog_grandmaster_engineering: {
    name: '工作の大師',
    desc: '工作のスキルで125に到達し、その道の極みに立つ。',
    title: '工作の大師',
  },
  prog_grandmaster_alchemy: {
    name: '錬金術の大師',
    desc: '錬金術のスキルで125に到達し、その道の極みに立つ。',
    title: '錬金術の大師',
  },
  prog_grandmaster_cooking: {
    name: '料理の大師',
    desc: '料理のスキルで125に到達し、その道の極みに立つ。',
    title: '料理の大師',
  },
  prog_grandmaster_leatherworking: {
    name: '皮革加工の大師',
    desc: '皮革加工のスキルで125に到達し、その道の極みに立つ。',
    title: '皮革加工の大師',
  },
  prog_grandmaster_tailoring: {
    name: '裁縫の大師',
    desc: '裁縫のスキルで125に到達し、その道の極みに立つ。',
    title: '裁縫の大師',
  },
  prog_grandmaster_enchanting: {
    name: 'エンチャントの大師',
    desc: 'エンチャントのスキルで125に到達し、その道の極みに立つ。',
    title: 'エンチャントの大師',
  },
  prog_grandmaster_weaponcrafting: {
    name: '武器鍛冶の大師',
    desc: '武器鍛冶のスキルで125に到達し、その道の極みに立つ。',
    title: '武器鍛冶の大師',
  },
  prog_grandmaster_armorcrafting: {
    name: '防具鍛冶の大師',
    desc: '防具鍛冶のスキルで125に到達し、その道の極みに立つ。',
    title: '防具鍛冶の大師',
  },
  col_pristine_vein: {
    name: '純粋な鉱脈',
    desc: '純粋な鉱脈を掘り当て、その報せをゾーン全体に轟かせる。',
  },
  col_ancient_heartwood: {
    name: '太古の心木',
    desc: '倒れた大木から太古の心木の一節を切り出す。',
  },
  col_moonlit_bloom: {
    name: '月光の花',
    desc: '月光の花が咲き開くまさにその瞬間に摘み取る。',
  },
  col_perfect_specimen: {
    name: '申し分なき標本',
    desc: '解体した獣から、傷ひとつ汚れひとつない完璧な標本を取り出す。',
  },
  soc_first_salvage: {
    name: '無駄にするな',
    desc: '装備品を解体して素材に戻す。',
  },
  soc_salvage_50: {
    name: '解体師の庭',
    desc: '装備品を50点解体して素材に戻す。',
  },
  dgn_wildheart_basin: {
    name: '盆地の逆襲',
    desc: 'ワイルドハート盆地で盆地の声ズルガーを倒す。',
  },
  dgn_wildheart_basin_heroic: {
    name: '英雄: ワイルドハート盆地',
    desc: '英雄難易度のワイルドハート盆地で盆地の声ズルガーを倒す。',
  },
  chr_peaks_gatherer: {
    name: '高嶺の実り',
    desc: 'ソーンピーク高地で鉱脈、木立、薬草の茂みをそれぞれ採取する。',
  },
  chr_marsh_rares_ii: {
    name: '大食らい、勘定に載る',
    desc: '最初の勘定から漏れていたマイアフェン湿地の4体目の恐怖、大食らいのグラブジョーを討ち倒す。',
  },
  chr_peaks_rares_ii: {
    name: '岩山にさらに刻まれし名',
    desc: '最初の勘定から漏れていたソーンピーク高地のさらなる2体の恐怖、老いたるクラグモーと砕片王カジックスを討ち倒す。',
  },
  chr_gleamstag: {
    name: '先に手を出さぬ伝説',
    desc: '追い詰められない限り襲ってこない、稀少で人目を避けるエリート、グリームスタッグを討ち倒す。',
  },
  chr_hollow_rares: {
    name: '群れは忘れない',
    desc: 'ヴェールの幽谷を彷徨う2体の稀少ボス、老いたるマロウシェルと群れの長アウレルホーンを討ち倒す。',
  },
  chr_willowfen_gatherer: {
    name: 'フェンの恵み',
    desc: 'ウィローフェンで鉱脈、木立、薬草の茂みをそれぞれ採取する。',
  },
  chr_willowfen_first_cast: {
    name: 'リリームーアの波紋',
    desc: 'ウィローフェンの水辺で魚を釣り上げる。',
  },
  chr_galecrest_gatherer: {
    name: '岬の収穫',
    desc: 'ゲイルクレストで鉱脈、木立、薬草の茂みをそれぞれ採取する。',
  },
  chr_galecrest_first_cast: {
    name: 'ミラーターンに糸を垂れて',
    desc: 'ゲイルクレストの水辺で魚を釣り上げる。',
  },
  chr_farshore_gatherer: {
    name: '島の糧',
    desc: '遠つ岸で鉱脈、木立、薬草の茂みをそれぞれ採取する。',
  },
  chr_farshore_first_cast: {
    name: 'カモメは知っている',
    desc: '遠つ岸の水辺で魚を釣り上げる。',
  },
  prog_engineering_rare: {
    name: '精密工作',
    desc: '工作で初めてのレア級アイテムを作る。',
  },
  prog_alchemy_rare: {
    name: '稀少な逸品',
    desc: '錬金術で初めてのレア級アイテムを作る。',
  },
  prog_cooking_rare: {
    name: '忘れられぬ一皿',
    desc: '料理で初めてのレア級アイテムを作る。',
  },
  prog_leatherworking_rare: {
    name: '上質ななめし',
    desc: '皮革加工で初めてのレア級アイテムを作る。',
  },
  prog_tailoring_rare: {
    name: '名匠の一針',
    desc: '裁縫で初めてのレア級アイテムを作る。',
  },
  prog_weaponcrafting_rare: {
    name: '磨き上げた輝き',
    desc: '武器鍛冶で初めてのレア級アイテムを作る。',
  },
  prog_armorcrafting_rare: {
    name: '完璧な装甲',
    desc: '防具鍛冶で初めてのレア級アイテムを作る。',
  },
  prog_jewelcrafting_rare: {
    name: '磨かれた輝き',
    desc: '宝石細工で初めてのレア級アイテムを作る。',
  },
  prog_jewelcrafting_50: {
    name: '刻面と透かし細工',
    desc: '宝石細工のスキルで50に到達する。',
  },
  prog_grandmaster_jewelcrafting: {
    name: '宝石細工の大師',
    desc: '宝石細工のスキルで125に到達し、その道の極みに立つ。',
    title: '宝石細工の大師',
  },
  prog_inscription_rare: {
    name: '見事な墨書',
    desc: '銘文で初めてのレア級アイテムを作る。',
  },
  prog_inscription_50: {
    name: '羽根ペンと顔料',
    desc: '銘文のスキルで50に到達する。',
  },
  prog_grandmaster_inscription: {
    name: '銘文の大師',
    desc: '銘文のスキルで125に到達し、その道の極みに立つ。',
    title: '銘文の大師',
  },
  prog_ready_for_an_adventure: {
    name: '冒険の準備は万端',
    desc: '修練の浜を卒業する。島でのすべての課題を終え、渡しの鐘を鳴らしてイーストブルックへ帰る。',
  },
  soc_strongbox_outfitter: {
    name: '最初のスロット',
    desc: '初めて銀行バッグスロットを解放する。',
  },
  soc_four_bags_deep: {
    name: '四つのスロット',
    desc: '銀行バッグスロットを4つすべて解放する。',
  },
  dgn_ignivar: {
    name: '先触れ、ここに墜つ',
    desc: '最後の泉のるつぼで「イグニヴァル、最後の炎の先触れ」を倒す。',
  },
  dgn_ignivar_heroic: {
    name: '英雄: 先触れ、ここに墜つ',
    desc: '英雄難易度で「イグニヴァル、最後の炎の先触れ」を倒す。',
  },
  dgn_varkhul: {
    name: '鍛冶場、冷え果てる',
    desc: '内部るつぼで「最後の炎の鍛造父、ヴァルクル」を倒す。',
  },
  dgn_varkhul_heroic: {
    name: '英雄: 鍛冶場、冷え果てる',
    desc: '英雄難易度で「最後の炎の鍛造父、ヴァルクル」を倒す。',
  },
  dgn_varkhul_flawless: {
    name: '消えぬ熾火',
    desc: 'レイドの誰ひとり死なせずに、英雄難易度で「最後の炎の鍛造父、ヴァルクル」を倒す。',
    title: '無傷',
  },
  hid_forgebreaker: {
    name: '解き放たれた泉',
    desc: 'フォージブレイカーを自ら鍛え、完成した槌を携えてメイリンのもとへ戻る。',
  },
  col_set_bramblehide: {
    name: 'ルーツのブランブルハイド',
    desc: 'ルーツのブランブルハイドの全部位を発見する。',
  },
  col_deepest_cast: {
    desc: 'Clockreelの釣り竿を手に入れる。最深部の獲物に届く唯一の竿だ。',
    name: '最深の一投',
  },
  prog_first_planting: { desc: '畑に初めて作物を植える。', name: '種まきの始まり' },
  chr_vale_first_harvest: {
    desc: 'イーストブルック渓谷の畑で、初めて元気に育った作物を収穫する。',

    name: '谷の初穂',
  },
  chr_marsh_first_harvest: {
    desc: 'マイアフェン湿地の畑で、初めて元気に育った作物を収穫する。',
    name: '泥炭に芽吹く',
  },
  chr_peaks_first_harvest: {
    desc: 'ソーンピーク高地の畑で、初めて元気に育った作物を収穫する。',
    name: '岩峰の実り',
  },
  chr_evergarden_first_harvest: {
    desc: 'Evergardenの畑で、初めて元気に育った作物を収穫する。',
    name: '楽園の畑',
  },
  col_golden_harvest: {
    desc: '黄金の収穫を得て、その知らせをゾーン全体に届ける。',
    name: '黄金の収穫',
  },
  prog_farming_100: {
    desc: '農耕の熟練度100に到達する。',
    name: '収穫の達人',
    title: '収穫の達人',
  },
  col_farm_roster: { desc: '4つの畑で育つすべての作物を収穫する。', name: 'すべての畝に実りを' },
  prog_field_to_feast: {
    desc: '最上級の宴を料理し、レイド全体が囲める食卓を作る。',
    name: '畑から祝宴へ',
  },
  prog_legendmaker: {
    desc: '創造の証書で完全化された作品を伝説に引き上げ、自分だけの名前を与える。',

    name: '伝説を生む者',
  },
  exp_harbor_to_harbor: {
    name: '港から港へ',
    desc: 'イーストブルックとムーンレスト、ウィックハーバーとワームウォッチ、二つの渡し船でそれぞれ往復する。',
  },
  exp_forge_helper: {
    name: '手を貸す鎚',
    desc: 'ワームウォッチで鍛冶師マーラの盾作りを手伝う。',
  },
  exp_last_barricade: {
    name: '最後の防柵',
    desc: 'アンデッドの大軍から森の峠を守り抜く。',
  },
  exp_borrowed_face: {
    name: '借り物の顔',
    desc: 'フェンブリッジの衛兵に紛れ込んだ潜入者の正体を暴いて倒す。',
  },
  exp_windrider_slalom: {
    name: 'ウィンドライダー・スラローム',
    desc: 'ゲイルクレストの峡谷を抜ける機械仕掛けのグライダー滑空を完了する。',
  },
  exp_duskweave_dispatches: {
    name: '宵織りの命令書',
    desc: 'ヴァレリーの宵織りのマントをまとって、盗賊の命令書を取り戻す。',
  },
  exp_wisp_maze: {
    name: '迷宮の灯り',
    desc: '盗まれた財布をすべて取り戻し、エバーガーデンの迷宮から脱出する。',
  },
  prog_rift_watch_trusted: {
    name: 'リフトの見張りの信頼',
    desc: 'リフトの見張りで信頼に達する。',
  },
  prog_church_order_trusted: {
    name: '教会修道会の信頼',
    desc: '教会修道会で信頼に達する。',
  },
  prog_automatons_trusted: {
    name: 'オートマトンの信頼',
    desc: 'オートマトンで信頼に達する。',
  },
  prog_rift_watch_champion: {
    name: 'リフトの見張りのチャンピオン',
    desc: 'リフトの見張りでチャンピオンに達する。',
    title: 'リフト守護者',
  },
  prog_church_order_champion: {
    name: '教会修道会のチャンピオン',
    desc: '教会修道会でチャンピオンに達する。',
    title: '暁の番人',
  },
  prog_automatons_champion: {
    name: 'オートマトンのチャンピオン',
    desc: 'オートマトンでチャンピオンに達する。',
    title: '鍛冶大匠',
  },
  prog_faction_champion_all: {
    name: '全勢力のチャンピオン',
    desc: 'リフトの見張り、教会修道会、オートマトンのすべてでチャンピオンに達する。',
  },
  exp_clue_first_casket: {
    name: '宝箱発見',
    desc: '手がかりの巻物の宝探しの最後に掘り出した宝箱を開ける。',
  },
  exp_clue_ten_caskets: {
    name: '宝探しの名手',
    desc: '手がかりの巻物の宝探しの最後に掘り出した宝箱を10個開ける。',
    title: '宝探しの名手',
  },
  cmb_coinsack_caught: {
    name: '現行犯',
    desc: '埋もれた財宝の中で、小銭袋のすばしっこが金を持って逃げる前に倒す。',
  },
  exp_wisp_maze_hard: {
    name: '影よりも明るく',
    desc: 'ハードで盗まれた財布をすべて取り戻し、エバーガーデンの迷宮から脱出する。',
  },
  prog_titan: { name: '巨神', desc: '生涯経験値を合計10,000,000獲得する。', title: '巨神' },
  pvp_flag_1h: {
    name: '勇敢なる者',
    desc: 'オープンワールドまたはPvP戦で生存中、ワールドPvPを有効にして合計1時間プレイする。聖域、PvEインスタンス、死亡、ログアウト中は進行が止まり、無効にするとリセットされる。獲得した称号は永久に残る。',
    title: '勇敢なる者',
  },
  pvp_flag_3h: {
    name: '反骨の者',
    desc: 'オープンワールドまたはPvP戦で生存中、ワールドPvPを有効にして合計3時間プレイする。聖域、PvEインスタンス、死亡、ログアウト中は進行が止まり、無効にするとリセットされる。獲得した称号は永久に残る。',
    title: '反骨の者',
  },
  pvp_flag_6h: {
    name: '恐れ知らず',
    desc: 'オープンワールドまたはPvP戦で生存中、ワールドPvPを有効にして合計6時間プレイする。聖域、PvEインスタンス、死亡、ログアウト中は進行が止まり、無効にするとリセットされる。獲得した称号は永久に残る。',
    title: '恐れ知らず',
  },
  pvp_flag_24h: {
    name: '不屈の者',
    desc: 'オープンワールドまたはPvP戦で生存中、ワールドPvPを有効にして合計24時間プレイする。聖域、PvEインスタンス、死亡、ログアウト中は進行が止まり、無効にするとリセットされる。獲得した称号は永久に残る。',
    title: '不屈の者',
  },
  pvp_flag_168h: {
    name: '不撓の者',
    desc: 'オープンワールドまたはPvP戦で生存中、ワールドPvPを有効にして合計7日プレイする。聖域、PvEインスタンス、死亡、ログアウト中は進行が止まり、無効にするとリセットされる。獲得した称号は永久に残る。',
    title: '不撓の者',
  },
  dgn_guild_first_contract: {
    name: '契約成立',
    desc: '燈火の館の週替わりダンジョン契約を1件達成する。',
  },
  dgn_guild_ten_contracts: {
    name: '掲示板の常連',
    desc: '燈火の館の週替わりダンジョン契約を10件達成する。',
  },
  dgn_guild_fifty_contracts: {
    name: '契約の古強者',
    desc: '燈火の館の週替わりダンジョン契約を50件達成する。',
  },
  feat_guild_writ_runner: {
    name: '令状運び',
    desc: '燈火の館の補給係ギャリック・ホルトから燈火の印章6個で購入した。',
    title: '令状運び',
  },
  feat_guild_hallsworn: {
    name: '館の誓約者',
    desc: '燈火の館の補給係ギャリック・ホルトから燈火の印章14個で購入した。',
    title: '館の誓約者',
  },
  feat_guild_of_lantern_hall: {
    name: '燈火の館の者',
    desc: '燈火の館の補給係ギャリック・ホルトから燈火の印章24個で購入した。',
    title: '燈火の館の者',
  },
  cmb_balgath: {
    name: '監督者の終焉',
    desc: '埋もれた監督者を墳墓へ送り返す。',
  },
  cmb_balgath_ten: {
    name: '墳丘は何も留めぬ',
    desc: '埋もれた監督者を10回倒す。',
  },
  cmb_point_taken: {
    name: '突きの心得',
    desc: '集結所の訓練場で藁の監督者の灯火を消し、その板に本来の一撃を叩き込む。',
  },
  dgn_olen_buttress: {
    name: '城壁を守れ',
    desc: '跳ね返る防壁を2人目のプレイヤーに一度も当てずに、騎士司令官オレンを倒す。',
  },
  dgn_ossick_moored: {
    name: '安息の港',
    desc: '誰も溺死の穴へ引きずり込まれずに、牢番オシックを倒す。',
  },
  dgn_vael_beacon: {
    name: '灯台の光を頼りに',
    desc: '霧の影を1体も破裂させずに、フォグバインダーのヴァエルを倒す。',
  },
  dgn_turretback: {
    name: '立ち退き通知',
    desc: '誰も霊体の舷側砲撃に当たらずに、難破船の船長を倒す。',
  },
  dgn_selthe_pitch: {
    name: 'すべての声が調和する',
    desc: 'すべての合唱を2人以上で分担し、独唱を他の誰にも当てずに、聖歌母セルセを倒す。',
  },
  dgn_colossus_mirror: {
    name: '硝子を砕け',
    desc: 'すべての鏡像を出現から15秒以内に破壊し、潮硝子の巨像を倒す。',
  },
  dgn_ysolei_high_and_dry: {
    name: '濡れずに生還',
    desc: '誰も潮の激突に当たらずに、溺月の化身イソレイを倒す。',
  },
  dgn_mere_hydra: {
    name: 'すべての首を落とせ',
    desc: '湖のヒュドラの3本の首を、互いに10秒以内の間隔で倒す。',
  },
  dgn_crypt_knellwyrm: {
    name: '髪の毛一本焦がさずに',
    desc: '誰も焼き払い飛行の炎を受けずに、弔鐘竜を倒す。',
  },
  dgn_turnkey_cage: {
    name: '我らを縛る檻はない',
    desc: '誰も鉄の檻で押し潰されずに、牢の鍵番を倒す。',
  },
  dgn_beastmaster_apart: {
    name: '寄せつけぬ狩り',
    desc: '群れの絆の有効時間を合計10秒未満に抑え、牙王の獣使いと大ジャガーを倒す。',
  },
  dgn_gorgebloom_clean: {
    name: '雑草駆除',
    desc: '茨の芽を1本も育てさせずに、ゴージブルームを倒す。',
  },
  dgn_zulgar_uncaught: {
    name: '捕らわれぬ者',
    desc: '誰も引き裂かれずに、盆地の声ズルガーを倒す。',
  },
  dgn_great_saurian: {
    name: '倒れた巨獣',
    desc: 'グレート・サウリアンと鞍楼の呪詛使いを、互いに20秒以内の間隔で倒す。',
  },
  dgn_korgath_all_chains: {
    name: '慈悲ある結末',
    desc: '4本の鎖をすべて破壊してから、縛られしコルガスを倒す。',
  },
  dgn_korgath_still_bound: {
    name: '錠は保たれる',
    desc: '少なくとも2本の鎖を最後まで破壊せずに、ヒロイック難易度で縛られしコルガスを倒す。',
  },
  dgn_velkhar_cold: {
    name: '冷たい慰め',
    desc: '蘇ったボーンウォーカーを1体も二度目に蘇らせずに、大死霊術師ヴェルカーを倒す。',
  },
  dgn_korzul_thin_ice: {
    name: '薄氷',
    desc: '湖の19枚の氷板のうち、少なくとも12枚を壊さずに、墓ワームのコルズルを倒す。',
  },
  dgn_sledge_tusker: {
    name: '冷たい積荷',
    desc: '誰も踏みつけに当たらずに、そり引きの巨牙獣を倒す。',
  },
  dgn_drowned_temple_cantor: {
    name: '最後の一節',
    desc: '蒼白の聖歌隊の最後の聖歌隊長を傍らに連れ、溺月の化身イソレイを倒す。',
    title: '聖歌隊の証人',
  },
  dgn_marrow_tidy: {
    name: '整った教会墓地',
    desc: 'すべての開いた墓穴を鐘の中庭の端に配置して、墓守マロウを倒す。',
  },
  dgn_lady_nobody_hanging: {
    name: '誰も宙吊りにしない',
    desc: '凍てつく抱擁から誰も落とさせずに、骨冷えの貴婦人を倒す。',
  },
  dgn_ilvane_hush: {
    name: 'さあ、お静かに',
    desc: '虚ろの葬送歌を誰にも当てずに、聖歌隊長イルヴェインを倒す。',
  },
  dgn_morthen_candlelight: {
    name: 'すべての蝋燭に火を',
    desc: '鎮まらぬ結界が現れてから20秒以内に4本すべての追悼の蝋燭を灯し直し、墓呼びのモーセンを倒す。',
  },
  feat_gourdlight_doorsteps: {
    name: 'すべての戸口で',
    desc: 'ゴードライトの宵の間に、三つの町でノックに応じる町人全員にトリック・オア・トリートをする。',
  },
  feat_gourdlight_errands: {
    name: 'ヘスターの使い走り',
    desc: 'ヘスター・ゴードウィックの日替わりのゴードライトの宵のお使いを、それぞれ一度は終わらせる。',
  },
  feat_gourdlight_frights: {
    name: '三つの町を驚かせて',
    desc: 'ヘスターの「わっ！」のお使いで、三つの町それぞれで町人を一人驚かせる。',
  },
  feat_gourdlight_eve_complete: {
    name: 'ゴードライト、始めから終わりまで',
    desc: 'ゴードライトの宵をすべてやり遂げる：オールド・サッチグリンを倒し、幽霊カボチャをすべて見つけ、ヘスターのお使いをすべて終わらせ、すべての戸口をノックし、三つの町それぞれで町人を驚かせる。',
    title: 'ゴードの誓い人',
  },
  feat_gourdlight_guise: {
    name: 'ゴードライトの仮装',
    desc: 'ゴードライトの宵の間に、猪の草地の先の畑にいるオールド・サッチグリンから彫りカボチャの頭を手に入れ、所持する。',
  },
  feat_old_thatchgrin: {
    name: '刈り株と灰',
    desc: 'ゴードライトの宵の間に、猪の草地の先のカボチャ畑でオールド・サッチグリンの討伐に加わる。',
  },
  feat_title_gourdlit: {
    name: 'ゴードリット',
    desc: 'ゴードライトの宵の間に、ヘスター・ゴードウィックからゴードライトの菓子と交換したゴードリットの証書を読む。',
    title: 'ゴードリット',
  },
  feat_title_trickster: {
    name: 'トリックスター',
    desc: 'ゴードライトの宵の間に、ヘスター・ゴードウィックからゴードライトの菓子と交換したトリックスターの証書を読む。',
    title: 'トリックスター',
  },
  feat_title_hollow_grinned: {
    name: 'うつろに笑う者',
    desc: 'ゴードライトの宵の間に、ヘスター・ゴードウィックからゴードライトの菓子と交換したうつろな笑みの証書を読む。',
    title: 'うつろに笑う者',
  },
  feat_pumpkin_hunter: {
    name: 'カボチャハンター',
    desc: 'ゴードライトの宵の間に、世界各地に隠された幽霊カボチャをすべて見つける。',
    title: 'うつろなる者',
  },
};
