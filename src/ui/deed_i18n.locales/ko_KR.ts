// Deed name / desc / title locale table for ko_KR (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  exp_arcane_calligraphy: {
    name: '흔들림 없는 손길',
    desc: '이스트브룩 골짜기에서 비전 서예를 완료하세요.',
  },
  exp_arcane_calligraphy_gold: {
    name: '별빛에 쓰인 글',
    desc: '이스트브룩 계곡의 비전 서예에서 골드 등급을 획득하세요.',
    title: '룬소환사',
  },
  exp_dawnhold_castle: {
    name: '정원의 열린 문',
    desc: '던홀드 성을 찾아 햇살 가득한 정원 회랑을 거닐어 보세요.',
  },
  exp_the_last_keep: {
    name: '고요한 회랑',
    desc: '마지막 요새의 문을 지나 고요한 회랑을 걸어 보세요.',
  },
  pvp_bg_first_capture: {
    name: '손에 쥔 깃발',
    desc: '쏜할로우 평원에서 깃발을 탈취하십시오.',
  },
  pvp_bg_first_win: {
    name: '쏜할로우 사수',
    desc: '쏜할로우 평원 전장에서 승리하십시오.',
  },
  pvp_bg_wins_25: {
    name: '쏜할로우의 수호자',
    desc: '쏜할로우 평원 전장에서 25회 승리하십시오.',
    title: '기수',
  },
  pvp_bg_captures_100: {
    name: '백 개의 깃발',
    desc: '쏜할로우 평원에서 평생 깃발 100개를 탈취하십시오.',
  },
  dgn_rift: {
    name: '균열 방랑자',
    desc: '층 우두머리를 처치해 균열을 정복하십시오.',
  },
  dgn_rift_s_rank: {
    name: '균열 군주',
    desc: '균열이 생성될 수 있는 가장 어려운 등급인 S등급 균열을 정복하십시오.',
  },
  dgn_helper_helper: {
    name: '조력자',
    desc: '해당 공략의 전리품 귀속이 이미 적용된 상태에서 파티가 공격대나 영웅 던전의 마지막 우두머리를 처치하도록 10번 도우십시오.',
    title: '조력자',
  },
  dgn_helper_assistant: {
    name: '보좌관',
    desc: '해당 공략의 전리품 귀속이 이미 적용된 상태에서 파티가 공격대나 영웅 던전의 마지막 우두머리를 처치하도록 25번 도우십시오.',
    title: '보좌관',
  },
  dgn_helper_oathkeeper: {
    name: '맹세의 수호자',
    desc: '해당 공략의 전리품 귀속이 이미 적용된 상태에서 파티가 공격대나 영웅 던전의 마지막 우두머리를 처치하도록 50번 도우십시오.',
    title: '맹세의 수호자',
  },
  dgn_helper_lightbearer: {
    name: '빛의 인도자',
    desc: '해당 공략의 전리품 귀속이 이미 적용된 상태에서 파티가 공격대나 영웅 던전의 마지막 우두머리를 처치하도록 100번 도우십시오.',
    title: '빛의 인도자',
  },
  dgn_helper_selfless: {
    name: '헌신자',
    desc: '해당 공략의 전리품 귀속이 이미 적용된 상태에서 파티가 공격대나 영웅 던전의 마지막 우두머리를 처치하도록 250번 도우십시오.',
    title: '헌신자',
  },
  dgn_riftforged: {
    name: '균열 단조',
    desc: '처음으로 균열 단조 반지를 제작하십시오.',
  },
  dgn_bound_to_the_beyond: {
    name: '저 너머와의 결속',
    desc: '균열 단조 반지를 전설 등급인 초월의 반지로 강화하십시오.',
  },
  dgn_flawless_resonance: {
    name: '완벽한 공명',
    desc: '초월의 반지의 소켓 4개를 모두 SS등급 이상의 보석으로 채우십시오.',
  },
  dgn_transcendence: {
    name: '초월',
    desc: '초월의 반지의 소켓 4개를 모두 SSS등급 보석으로 채우십시오.',
  },
  dgn_master_of_the_rift: {
    name: '균열의 지배자',
    desc: '균열 단조, 저 너머와의 결속, 완벽한 공명, 초월 업적을 모두 달성하십시오.',
    title: '균열의 지배자',
  },
  col_reliquary_rank_2: {
    name: '전리품 수호자',
    desc: '성물고에서 큐레이터 등급 2를 달성하십시오 (고유 성물 10종 수록).',
    title: '전리품 수호자',
  },
  col_reliquary_rank_3: {
    name: '목록 편찬가',
    desc: '성물고에서 큐레이터 등급 3을 달성하십시오 (고유 성물 25종 수록).',
    title: '목록 편찬가',
  },
  col_reliquary_rank_4: {
    name: '수석 큐레이터',
    desc: '성물고에서 큐레이터 등급 4를 달성하십시오 (고유 성물 50종 수록).',
    title: '수석 큐레이터',
  },
  col_reliquary_rank_5: {
    name: '영원한 전리품',
    desc: '성물고에서 큐레이터 등급 5를 달성하십시오 (고유 성물 100종 수록).',
  },
  pvp_honor_sergeant: {
    name: '전열파쇄자',
    desc: '평생 명예 10,000을 획득하십시오. 명예를 소비해도 계급은 사라지지 않습니다.',
    title: '전열파쇄자',
  },
  pvp_honor_knight_lieutenant: {
    name: '전장약탈자',
    desc: '평생 명예 40,000을 획득하십시오. 진짜 전쟁을 한 계절 치른 셈입니다.',
    title: '전장약탈자',
  },
  pvp_honor_field_marshal: {
    name: '전쟁왕관',
    desc: '평생 명예 150,000을 획득하십시오. 어느 서버에서든 드물며, 마땅히 그래야 합니다.',
    title: '전쟁왕관',
  },
  col_reliquary_complete: {
    name: '위대한 성물고',
    desc: '캐릭터가 간직할 수 있는 성물고의 모든 성물을 수록하십시오. 이후 목록이 늘어나도 이 기록은 사라지지 않습니다.',
    title: '보물고의 큐레이터',
  },
  col_reliquary_conquerors: {
    name: '정복자의 서가',
    desc: '성물고의 정복자 서가에 있는 모든 성물을 수록하십시오. 이후 목록이 늘어나도 이 기록은 사라지지 않습니다.',
    title: '보물고를 부순 자',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: '조명된 니트락시스',
    desc: '영웅: 니트락시스 공격대 페이지를 성물고에서 조명하십시오.',
    title: '니트락시스의 빛',
  },
  col_reliquary_illum_thunzharr: {
    name: '조명된 천자르',
    desc: '천자르, 깨어나는 봉우리 페이지를 성물고에서 조명하십시오.',
    title: '천자르의 빛',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: '조명된 성소',
    desc: '영웅: 무덤고룡 성소 페이지를 성물고에서 조명하십시오.',
    title: '성소의 빛',
  },
  chr_drakemaw_broodlord: {
    name: '둥지 파괴자',
    desc: '화산구의 둥지군주를 알 무더기 한복판에서, 포효와 가르기와 불길을 뚫고 처치하십시오.',
  },
  chr_maw_matriarch: {
    name: '하늘의 침묵',
    desc: '화산구의 어미 신드랄레스를 드레이크모 위 분화구 둥지에서 처치하십시오.',
  },
  chr_frostveil_gatherer: {
    name: '계단식 수확',
    desc: 'Frostveil에서 광맥, 나무 군락, 약초밭을 수확합니다.',
  },
  chr_frostveil_first_cast: {
    name: '산중 호수의 첫 얼음',
    desc: 'Frostveil의 물가에서 물고기를 낚습니다.',
  },
  chr_amberfall_gatherer: {
    name: 'Amberfall의 수확',
    desc: 'Amberfall에서 광맥, 나무 군락, 약초밭을 수확합니다.',
  },
  chr_amberfall_first_cast: {
    name: '큰 늪의 한 마리',
    desc: 'Amberfall의 물가에서 물고기를 낚습니다.',
  },
  chr_nightbloom_gatherer: {
    name: '꿈꾸는 수확',
    desc: 'Nightbloom에서 광맥, 나무 군락, 약초밭을 수확합니다.',
  },
  chr_nightbloom_first_cast: {
    name: '달샘의 잔물결',
    desc: 'Nightbloom의 물가에서 물고기를 낚습니다.',
  },
  chr_wraithwood_gatherer: {
    name: '나무 지붕 아래 수확',
    desc: 'Wraithwood에서 광맥, 나무 군락, 약초밭을 수확합니다.',
  },
  chr_wraithwood_first_cast: {
    name: '거울 만의 한 투척',
    desc: 'Wraithwood의 물가에서 물고기를 낚습니다.',
  },
  chr_palmreach_gatherer: {
    name: '야자 해변의 수확',
    desc: 'Palmreach에서 광맥, 나무 군락, 약초밭을 수확합니다.',
  },
  chr_palmreach_first_cast: {
    name: '사파이어 석호에 던진 낚싯줄',
    desc: 'Palmreach의 물가에서 물고기를 낚습니다.',
  },
  chr_evergarden_gatherer: {
    name: '정원의 화단이 준 선물',
    desc: 'Evergarden에서 광맥, 나무 군락, 약초밭을 수확합니다.',
  },
  chr_evergarden_first_cast: {
    name: '꽃잎 연못의 한 투척',
    desc: 'Evergarden의 물가에서 물고기를 낚습니다.',
  },
  pvp_card_duel_first_win: {
    name: '패를 보여줘',
    desc: '카드 마스터에게서 카드 대결에 승리하십시오.',
  },
  prog_first_steps: {
    name: '첫걸음',
    desc: '레벨 2를 달성하고 머나먼 여정의 첫걸음을 내디디십시오.',
  },
  prog_finding_your_feet: {
    name: '걸음마 떼기',
    desc: '레벨 5를 달성하십시오. 야생이 벌써 조금은 만만해 보입니다.',
  },
  prog_double_digits: { name: '두 자릿수', desc: '레벨 10을 달성하고 특성을 해금하십시오.' },
  prog_the_long_middle: { name: '길고 긴 중반', desc: '레벨 15를 달성하십시오.' },
  prog_level_cap: { name: '정상에서 보는 풍경', desc: '최고 레벨인 레벨 20을 달성하십시오.' },
  prog_well_rested: { name: '충분한 휴식', desc: '휴식 경험치가 쌓일 때까지 여관에 머무르십시오.' },
  prog_talented: { name: '값진 한 점', desc: '첫 특성 점수를 사용하십시오.' },
  prog_specialized: { name: '출사표', desc: '전문화를 선택하고 그 대표 기술을 배우십시오.' },
  prog_deep_roots: { name: '깊이 내린 뿌리', desc: '마지막 단의 특성에 특성 점수를 사용하십시오.' },
  prog_full_build: {
    name: '온전한 여섯',
    desc: '하나의 조합에서 특성 6개 줄마다 하나씩 선택하십시오.',
  },
  prog_veteran: { name: '베테랑', desc: '누적 경험치 250,000을 획득하십시오.', title: '베테랑' },
  prog_champion: { name: '용사', desc: '누적 경험치 500,000을 획득하십시오.', title: '용사' },
  prog_paragon: { name: '귀감', desc: '누적 경험치 1,000,000을 획득하십시오.', title: '귀감' },
  prog_mythic: { name: '신화', desc: '누적 경험치 2,500,000을 획득하십시오.', title: '신화' },
  prog_eternal: { name: '영원', desc: '누적 경험치 5,000,000을 획득하십시오.', title: '영원' },
  prog_prestige: {
    name: '다시, 처음부터',
    desc: '최고 레벨에 도달한 뒤 경험치 막대를 한 번 더 채워 프레스티지 1등급을 획득하십시오.',
  },
  prog_prestige_5: { name: '몸에 밴 습관', desc: '프레스티지 5등급을 달성하십시오.' },
  prog_prestige_10: { name: '영구 기관', desc: '프레스티지 10등급을 달성하십시오.' },
  prog_first_harvest: { name: '들녘의 결실', desc: '첫 채집 지점을 수확하십시오.' },
  prog_mining_100: { name: '핏줄에 흐르는 광석', desc: '채광 숙련도 100을 달성하십시오.' },
  prog_logging_100: { name: '심재를 베는 자', desc: '벌목 숙련도 100을 달성하십시오.' },
  prog_herbalism_100: { name: '초원의 달인', desc: '약초 채집 숙련도 100을 달성하십시오.' },
  prog_master_gatherer: {
    name: '채집의 대가',
    desc: '채집 직업 세 가지의 숙련도를 100까지 올리십시오.',
  },
  prog_first_craft: { name: '손수 만든 물건', desc: '첫 제작을 성공적으로 완료하십시오.' },
  prog_craft_specialist: {
    name: '장인의 비법',
    desc: '한 가지 제작 기술을 75까지 올려 전문화 특전을 해금하십시오.',
  },
  prog_around_the_ring: {
    name: '공방 한 바퀴',
    desc: '서로 다른 다섯 가지 제작 기술을 25까지 올리십시오.',
  },
  cmb_first_blood: { name: '첫 피', desc: '첫 적을 처치하십시오.' },
  cmb_slayer: { name: '학살자', desc: '적 1,000명을 처치하십시오.' },
  cmb_legion_of_one: { name: '1인 군단', desc: '적 10,000명을 처치하십시오.' },
  cmb_heavy_hitter: { name: '강타자', desc: '총 500,000의 피해를 입히십시오.' },
  cmb_critical_eye: { name: '치명적인 눈', desc: '치명타를 500회 적중시키십시오.' },
  cmb_giantslayer: {
    name: '거인 사냥꾼',
    desc: '자신보다 레벨이 5 이상 높은 적에게 결정타를 날리십시오.',
  },
  cmb_first_fall: {
    name: '툭툭 털고 일어나기',
    desc: '처음으로 죽음을 맞이하십시오. 누구에게나 있는 일입니다.',
  },
  dgn_hollow_crypt: {
    name: '묘실을 깨뜨린 자',
    desc: '텅 빈 묘실에서 무덤부름 모르덴을 처치하십시오.',
  },
  dgn_sunken_bastion: {
    name: '안개의 매듭을 풀다',
    desc: '가라앉은 요새에서 안개엮는자 바엘을 처치하십시오.',
  },
  dgn_drowned_temple: {
    name: '달을 가라앉히다',
    desc: '익사한 신전에서 이솔레이, 익사한 달의 화신을 처치하십시오.',
  },
  dgn_gravewyrm_sanctum: {
    name: '지하의 고룡',
    desc: '무덤고룡 성소에서 무덤고룡 코르줄을 처치하십시오.',
  },
  dgn_hollow_crypt_heroic: {
    name: '영웅: 텅 빈 묘실',
    desc: '영웅 난이도의 텅 빈 묘실에서 무덤부름 모르덴을 처치하십시오.',
  },
  dgn_sunken_bastion_heroic: {
    name: '영웅: 가라앉은 요새',
    desc: '영웅 난이도의 가라앉은 요새에서 안개엮는자 바엘을 처치하십시오.',
  },
  dgn_drowned_temple_heroic: {
    name: '영웅: 익사한 신전',
    desc: '영웅 난이도의 익사한 신전에서 이솔레이, 익사한 달의 화신을 처치하십시오.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: '영웅: 무덤고룡 성소',
    desc: '영웅 난이도의 무덤고룡 성소에서 무덤고룡 코르줄을 처치하십시오.',
  },
  dgn_nythraxis: {
    name: '재앙의 끝',
    desc: '봉인된 왕실 문 너머에서 나이트락시스, 손피크의 재앙을 처치하십시오.',
  },
  dgn_nythraxis_heroic: {
    name: '영웅: 재앙의 끝',
    desc: '영웅 난이도에서 나이트락시스, 손피크의 재앙을 처치하십시오.',
  },
  dgn_thornpeak_rounds: {
    name: '던전 순례',
    desc: '텅 빈 묘실, 가라앉은 요새, 익사한 신전, 무덤고룡 성소를 모두 공략하십시오.',
  },
  dgn_deepward: {
    name: '심연 파수꾼',
    desc: '모든 던전과 공격대, 두 탐굴을 영웅 난이도로 정복하십시오.',
  },
  dgn_mark_circuit: {
    name: '완주',
    desc: '하루 안에 네 곳의 영웅 던전 모두에서 영웅의 징표를 획득하십시오.',
  },
  dgn_boss_clears_50: { name: '쉰 번째 문 너머', desc: '던전 최종 우두머리를 50번 처치하십시오.' },
  dgn_morthen_flawless: {
    name: '뼈도 못 추리게',
    desc: '파티원이 한 명도 죽지 않고 영웅 난이도에서 무덤부름 모르덴을 처치하십시오.',
  },
  dgn_morthen_trio: {
    name: '무덤에 맞선 셋',
    desc: '3명 이하의 플레이어로 무덤부름 모르덴을 처치하십시오.',
  },
  dgn_olen_arc: {
    name: '사신을 비껴가다',
    desc: '기사대장 올렌을 처치하되, 그의 수확의 호가 현재 대상 외에는 누구도 맞히지 않게 하십시오.',
  },
  dgn_vael_thralls: {
    name: '노예는 없다',
    desc: '안개엮는자 바엘이 불러내는 익사한 노예를 모두 처치한 상태에서 그를 쓰러뜨리십시오.',
  },
  dgn_ysolei_moonspawn: {
    name: '달의 부산물까지 남김없이',
    desc: '이솔레이가 불러내는 달의 부산물을 모두 처치한 상태에서 그녀를 쓰러뜨리십시오.',
  },
  dgn_ysolei_flawless: {
    name: '젖지 않은 눈',
    desc: '파티원이 한 명도 죽지 않고 영웅 난이도에서 이솔레이, 익사한 달의 화신을 처치하십시오.',
  },
  dgn_velkhar_bonewalkers: {
    name: '무덤에 도로 잠들라',
    desc: '대강령술사 벨카르가 쓰러지기 전에 되살아난 뼈걸음꾼을 모두 파괴하고 그를 처치하십시오.',
  },
  dgn_korzul_flawless: {
    name: '고룡을 쓰러뜨린 자',
    desc: '파티원이 한 명도 죽지 않고 영웅 난이도에서 무덤고룡 코르줄을 처치하십시오.',
    title: '고룡을 쓰러뜨린 자',
  },
  dgn_sanctum_speed: {
    name: '성소 경주',
    desc: '파티가 무덤고룡 성소를 차지한 뒤 15분 안에 무덤고룡 코르줄을 처치하십시오.',
  },
  dgn_nythraxis_gravebreaker: {
    name: '왕 앞에 무릎 꿇지 않으리',
    desc: '나이트락시스를 처치하되, 무덤파쇄가 현재 대상 외에는 누구도 맞히지 않게 하십시오.',
  },
  dgn_nythraxis_wardens: {
    name: '수호석의 파수꾼',
    desc: '모든 불사의 격노를 발동하기 전에 끊어 내고 나이트락시스를 처치하십시오.',
  },
  dgn_nythraxis_deathless: {
    name: '진정한 불사',
    desc: '공격대원이 단 한 명도 죽지 않고 영웅 난이도에서 나이트락시스, 손피크의 재앙을 처치하십시오.',
    title: '불사신',
  },
  cmb_thunzharr: {
    name: '산이 무너지다',
    desc: '스톰크래그에서 천자르, 깨어나는 봉우리를 쓰러뜨리십시오.',
  },
  cmb_thunzharr_unbroken: {
    name: '봉우리를 부순 자',
    desc: '첫 일격부터 마지막 숨이 끊어질 때까지 한 번도 죽지 않고 천자르, 깨어나는 봉우리를 쓰러뜨리십시오.',
    title: '봉우리를 부순 자',
  },
  cmb_thunzharr_ten: {
    name: '산 사냥이 몸에 배다',
    desc: '천자르, 깨어나는 봉우리를 10번 쓰러뜨리십시오.',
  },
  dlv_reliquary: { name: '성물실 질주', desc: '무너진 성물실을 돌파하십시오.' },
  dlv_reliquary_heroic: {
    name: '영웅: 무너진 성물실',
    desc: '영웅 단계에서 무너진 성물실을 돌파하십시오.',
  },
  dlv_litany: { name: '잠잠해진 연도', desc: '익사한 연도를 돌파하십시오.' },
  dlv_litany_heroic: {
    name: '영웅: 익사한 연도',
    desc: '영웅 단계에서 익사한 연도를 돌파하십시오.',
  },
  dlv_lore_journal: { name: '여백의 기록', desc: '탐굴 일지의 다섯 항목을 모두 해금하십시오.' },
  dlv_companion_max: {
    name: '깊은 곳의 벗',
    desc: '탐굴 동료 하나를 최고 등급까지 성장시키십시오.',
  },
  dlv_companions_both: {
    name: '두 등불을 밝히다',
    desc: '두 탐굴 동료, 수련사제 테사와 에다 리드핸드를 모두 최고 등급까지 성장시키십시오.',
  },
  dlv_clears_50: { name: '쉰 길 깊이', desc: '탐굴을 50회 완료하십시오.' },
  dlv_solo_heroic: {
    name: '둘이면 만원',
    desc: '다른 플레이어 없이 당신과 동료 단둘이서 영웅 단계 탐굴을 돌파하십시오.',
  },
  dlv_tumbler_premium: {
    name: '자물쇠의 길, 통달',
    desc: '가장 높은 판돈을 걸고 단 한 번뿐인 시도를 실수 없이 성공하여, 결계 걸린 성물실 상자를 여십시오.',
  },
  dlv_rite_flawless: {
    name: '한 글자도 틀림없이',
    desc: '익사한 성물실 의식을 단 하나의 실수도 없이 완수하십시오.',
  },
  dlv_varric_ringers: {
    name: '종은 침묵한다',
    desc: '부제 반드릭이 일으킨 장례 종지기를 모두 처치한 상태로 그를 물리치십시오.',
  },
  dlv_nhalia_bells: {
    name: '종을 재우는 자',
    desc: '파티원 누구도 울리는 종에 맞지 않은 채 나할리아 수녀, 익사한 성가를 물리치십시오.',
    title: '종을 재우는 자',
  },
  chr_vale_chapter_i: {
    name: '골짜기 연대기, 제1장',
    desc: '사울의 연대기 제1장을 끝마치십시오: 이스트브룩의 첫 심부름을 마치고, 골짜기의 지리를 익히고, 그 땅의 생업을 처음 맛보십시오.',
  },
  chr_vale_chapter_ii: {
    name: '골짜기 연대기, 제2장',
    desc: '산적과 멀록, 광산의 해충을 처치하고 성물고에 도전하여 사울의 연대기 두 번째 장을 완료하세요.',
  },
  chr_vale_chapter_iii: {
    name: '골짜기의 연대기',
    desc: '골짜기의 이야기를 끝까지 지켜보십시오: 무덤부름의 정체를 밝히고, 텅 빈 묘실을 정화하고, 골짜기의 이름난 공포를 모두 쓰러뜨리십시오.',
    title: '골짜기의 증인',
  },
  chr_vale_gatherer: {
    name: '땅이 먹여 살린다',
    desc: '이스트브룩 골짜기에서 광맥, 나무 군락, 약초밭을 하나씩 채집하십시오.',
  },
  chr_vale_first_cast: {
    name: '거울호수의 무언가',
    desc: '이스트브룩 골짜기의 물에서 물고기 한 마리를 낚으십시오.',
  },
  chr_vale_packbreaker: { name: '무리를 흩는 자', desc: '10초 안에 숲늑대 3마리를 처치하십시오.' },
  chr_vale_cup_debut: {
    desc: '소필드에서 열리는 베일 컵 경기에 출전해 공을 터치하십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '구리 양동이 도전자',
  },
  chr_vale_rares: {
    name: '골짜기의 공포',
    desc: '이스트브룩 골짜기의 이름난 공포 다섯을 처치하십시오: 늙은 그레이죠, 모거, 땅굴왕 그릭스, 베를란 대장, 영혼결속자 말드렉.',
  },
  chr_marsh_chapter_i: {
    name: '습지 연대기, 제1장',
    desc: '오스릭 펜의 연대기 제1장을 끝마치십시오: 펜브리지의 소집에 응하고, 둑길을 지켜 내고, 늪의 생김새를 익히십시오.',
  },
  chr_marsh_chapter_ii: {
    name: '습지 연대기, 제2장',
    desc: '오스릭 펜의 연대기 제2장을 끝마치십시오: 과부거미를 불태워 몰아내고, 익사한 망자를 영면에 들게 하고, 대구 대부를 낚아 올리고, 연도에 도전하십시오.',
  },
  chr_marsh_chapter_iii: {
    name: '마이어펜의 연대기',
    desc: '늪의 이야기를 끝까지 지켜보십시오: 교단의 야영지를 무너뜨리고, 가라앉은 요새에서 안개엮는자를 침묵시키고, 안개의 이름난 공포를 모두 쓰러뜨리십시오.',
    title: '마이어펜의 증인',
  },
  chr_marsh_gatherer: {
    name: '펜브리지 채집꾼',
    desc: '마이어펜 습지에서 광맥, 나무 군락, 약초밭을 하나씩 채집하십시오.',
  },
  chr_marsh_unburst: {
    name: '포자를 밟지 마시오',
    desc: '부식성 포자 폭발에 휘말리지 않고 늪 부푼괴물 8마리를 처치하십시오.',
  },
  chr_marsh_hush_the_mending: {
    name: '치유부터 끊어라',
    desc: '무덤부름 야영지에서, 무덤부름 치유사가 돌보는 교단원들보다 먼저 치유사를 처치하십시오.',
  },
  chr_marsh_rares: {
    name: '안개 속의 이름들',
    desc: '마이어펜 습지의 이름난 공포 셋을 처치하십시오: 굶주린 마이어죠, 익사한 슬룸투스, 자매 날리아.',
  },
  chr_peaks_chapter_i: {
    name: '고지 연대기, 제1장',
    desc: '젠지의 연대기 제1장을 끝마치십시오: 산등성이 길을 소탕하고, 굴을 비우고, 하이워치가 지키는 모든 길을 익히십시오.',
  },
  chr_peaks_chapter_ii: {
    name: '고지 연대기, 제2장',
    desc: '젠지의 연대기 제2장을 끝마치십시오: 드로그마르의 전쟁 야영지를 부수고, 깨어나는 폭풍을 읽어 내고, 글리머미어가 빛나는 곳에 서십시오.',
  },
  chr_peaks_chapter_iii: {
    name: '쏜피크의 연대기',
    desc: '산의 이야기를 끝까지 지켜보십시오: 용서약단을 무너뜨리고, 성소를 침묵시키고, 깨어나는 봉우리를 쓰러뜨리고, 바위산의 이름난 공포를 모두 처치하십시오.',
    title: '쏜피크의 증인',
  },
  chr_peaks_sparring: {
    name: '성벽 훈련',
    desc: '훈련용 허수아비에게 총 1,000의 피해를 입히십시오.',
  },
  chr_peaks_glimmer_cast: {
    name: '찬 물, 더 찬 빛',
    desc: '글리머미어에서 물고기 한 마리를 낚으십시오.',
  },
  chr_peaks_moongate: {
    name: '차가운 관문을 지나',
    desc: '글리머미어 호숫가의 달의 관문을 통과하십시오.',
  },
  chr_peaks_waking_witness: {
    name: '걸어 다니는 산',
    desc: '산을 성큼성큼 누비는 천자르, 깨어나는 봉우리를 직접 목격하십시오.',
  },
  chr_peaks_rares: {
    name: '바위에 새겨진 이름들',
    desc: '쏜피크 고지의 이름난 공포 넷을 처치하십시오: 철맥 감독관, 해골분쇄자 브루톡, 잿불날개 보스카르, 골수군주 바르카스.',
  },
  col_discovery_25: {
    name: '못 버리는 성미',
    desc: '서로 다른 아이템 25종을 발견하십시오 (아이템은 처음으로 당신의 소유가 된 순간 집계됩니다).',
  },
  col_discovery_75: { name: '까치의 눈', desc: '서로 다른 아이템 75종을 발견하십시오.' },
  col_discovery_150: {
    name: '호기심의 방',
    desc: '서로 다른 아이템 150종을 발견하십시오.',
    title: '학예사',
  },
  col_discovery_250: { name: '대도감', desc: '서로 다른 아이템 250종을 발견하십시오.' },
  col_first_rare: {
    name: '파랗게 빛나는 것',
    desc: '희귀 등급 아이템을 처음으로 손에 넣으십시오.',
  },
  col_first_epic: { name: '자줏빛 태생', desc: '영웅 등급 아이템을 처음으로 손에 넣으십시오.' },
  col_first_legendary: {
    name: '행운의 주황빛',
    desc: '전설 등급 아이템을 처음으로 손에 넣으십시오.',
  },
  col_set_vale_arcanist: {
    name: '골짜기 비전술사 예복',
    desc: '골짜기 비전술사 예복의 모든 부위를 발견하십시오.',
  },
  col_set_boundstone_vanguard: {
    name: '속박석 선봉대',
    desc: '속박석 선봉대의 모든 부위를 발견하십시오.',
  },
  col_set_greyjaw_stalker: {
    name: '그레이죠 추적자 장비',
    desc: '그레이죠 추적자 장비의 모든 부위를 발견하십시오.',
  },
  col_set_deathlord: {
    name: '고분군주 전투장비',
    desc: '고분군주 전투장비의 모든 부위를 발견하십시오.',
  },
  col_set_wyrmshadow: { name: '밤송곳니 의복', desc: '밤송곳니 의복의 모든 부위를 발견하십시오.' },
  col_set_necromancers: {
    name: '비탄직물 의복',
    desc: '비탄직물 의복의 모든 부위를 발견하십시오.',
  },
  col_set_crownforged: { name: '뼈벼림 예복', desc: '뼈벼림 예복의 모든 부위를 발견하십시오.' },
  col_set_nighttalon: {
    name: '흉포송곳니 가죽',
    desc: '흉포송곳니 가죽의 모든 부위를 발견하십시오.',
  },
  col_set_soulflame: { name: '망령불꽃 예복', desc: '망령불꽃 예복의 모든 부위를 발견하십시오.' },
  col_set_stormcallers: {
    name: '강풍부름 의복',
    desc: '강풍부름 의복의 모든 부위를 발견하십시오.',
  },
  col_seven_regalia: {
    name: '일곱 겹 옷장',
    desc: '일곱 가지 영웅 방어구 세트의 모든 부위를 발견하십시오.',
    title: '찬란한 자',
  },
  col_true_colors: {
    name: '본색을 드러내다',
    desc: '직업 기본 외형이 아닌 다른 외형을 걸치고 전장에 나서십시오.',
  },
  col_all_slots: {
    name: '열한 곳 빈틈없이',
    desc: '열한 개의 장비 칸 전부에 아이템을 동시에 장착하십시오.',
  },
  col_quartermaster_buyout: {
    name: '단골 손님',
    desc: '병참장교 벡스의 취급 장비 열 가지를 모두 발견하십시오.',
  },
  col_glimmerfin: {
    name: '희망의 반짝임',
    desc: '윤슬 코이를 낚으십시오.',
  },
  col_full_creel: {
    name: '가득 찬 어망',
    desc: '골짜기, 습지, 고지의 물에서 나는 여섯 가지 흔한 어획물을 모두 발견하십시오.',
  },
  col_junk_drawer: {
    name: '잡동사니 서랍',
    desc: '서로 다른 하급 등급 아이템 10종을 발견하십시오.',
  },
  pvp_arena_first_match: {
    name: '신발 속 모래',
    desc: '잿빛 투기장에서 어느 부문이든 등급전 한 경기를 치르십시오.',
  },
  pvp_arena_first_win: {
    name: '관중의 함성',
    desc: '어느 부문이든 등급전 투기장 경기에서 승리하십시오.',
  },
  pvp_arena_1v1_1600: {
    name: '투기장의 도전자',
    desc: '1대1 투기장 부문에서 평점 1600을 달성하십시오.',
  },
  pvp_arena_1v1_1750: {
    name: '투기장의 호적수',
    desc: '1대1 투기장 부문에서 평점 1750을 달성하십시오.',
  },
  pvp_arena_1v1_1900: {
    name: '검투사',
    desc: '1대1 투기장 부문에서 평점 1900을 달성하십시오.',
    title: '검투사',
  },
  pvp_arena_2v2_1600: {
    name: '둘이면 충분하다',
    desc: '2대2 투기장 부문에서 평점 1600을 달성하십시오.',
  },
  pvp_arena_2v2_1750: {
    name: '무시무시한 2인조',
    desc: '2대2 투기장 부문에서 평점 1750을 달성하십시오.',
  },
  pvp_arena_2v2_1900: {
    name: '완벽한 공조',
    desc: '2대2 투기장 부문에서 평점 1900을 달성하십시오.',
  },
  pvp_duel_first_win: { name: '결판은 밖에서', desc: '결투에서 승리하십시오.' },
  pvp_duel_grace: { name: '겸손의 가르침', desc: '결투에서 지되, 체면은 그럭저럭 지켜 내십시오.' },
  pvp_vcup_first_match: {
    desc: '소필드에서 베일 컵 경기를 승패와 관계없이 끝까지 마치십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '그라운드에 선 첫발',
  },
  pvp_vcup_first_win: {
    name: '첫 우승컵',
    desc: '평점제 베일 컵 경기에서 승리하십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
  },
  pvp_vcup_wins_10: {
    desc: '평점제 베일 컵 경기에서 10회 승리하십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '노련한 멧돼지공 선수',
  },
  pvp_vcup_wins_25: {
    desc: '평점제 베일 컵 경기에서 25회 승리하십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '멧돼지공의 전설',
    title: '멧돼지공의 전설',
  },
  pvp_vcup_first_goal: {
    name: '마수걸이 골',
    desc: '평점제 베일 컵 경기에서 골을 넣으십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
  },
  pvp_vcup_hat_trick: {
    desc: '3대3 이상 부문의 평점제 베일 컵 경기에서 한 경기 세 골을 넣으십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '해트트릭의 주인공',
  },
  pvp_vcup_golden_goal: {
    desc: '평점제 베일 컵 경기의 승패를 가르는 골든 골을 넣으십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '황금의 순간',
  },
  pvp_vcup_first_save: {
    desc: '3대3 이상 부문의 평점제 베일 컵 경기에서 골키퍼로 선방하십시오. 손아귀를 시험할 만큼 빠른 슛만 인정되며, 살짝 잡은 공은 인정되지 않습니다. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '든든한 두 손',
  },
  pvp_vcup_clean_sheet: {
    desc: '3대3 이상 부문의 평점제 베일 컵 경기에서 골키퍼로 무실점 승리하십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '철벽 수문장',
  },
  pvp_vcup_guild_win: {
    desc: '길드의 깃발을 걸고 참가한 평점제 베일 컵 경기에서 승리하십시오. 베일 컵 경기는 더 이상 플레이할 수 없으므로 새로 획득할 수 없습니다.',
    name: '깃발을 위하여',
  },
  pvp_fiesta_first_bout: {
    desc: '승패와 관계없이 Fiesta 2대2 경기를 끝까지 치르십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
    name: '잔치의 불청객',
  },
  pvp_fiesta_first_win: {
    desc: 'Fiesta 2대2 경기에서 승리하십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
    name: '피에스타의 주인공',
  },
  pvp_fiesta_double: {
    name: '연달아 둘',
    desc: '4초 안에 Fiesta 적을 두 번 쓰러뜨리십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
  },
  pvp_fiesta_shutdown: {
    desc: '3연승 이상의 기록을 가진 Fiesta 적을 쓰러뜨리십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
    name: '흥을 깨는 자',
  },
  pvp_fiesta_full_build: {
    desc: '세 웨이브 모두에서 강화 하나를 고정한 채 Fiesta 경기에서 승리하십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
    name: '완벽한 채비',
  },
  pvp_fiesta_powerups: {
    desc: '네 가지 링 강화, 속도의 악마, 거상, 달빛 장화, 광전사를 각각 한 번 이상 획득하십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
    name: '하나씩 전부',
  },
  pvp_fiesta_five_kills: {
    desc: '한 번의 Fiesta 경기에서 적을 다섯 번 쓰러뜨리십시오. Fiesta 경기는 더 이상 투기장 대기열에 나오지 않으므로 새로 획득할 수 없습니다.',
    name: '잔치를 짊어지다',
  },
  soc_first_party: { name: '함께라면 더 멀리', desc: '다른 플레이어와 함께 파티에 들어가십시오.' },
  soc_full_house: { name: '풀 하우스', desc: '다섯 명이 꽉 찬 파티로 던전을 끝까지 공략하십시오.' },
  soc_guild_joined: { name: '하나의 깃발 아래', desc: '길드의 일원이 되십시오.' },
  soc_guild_founded: { name: '창립자의 깃펜', desc: '자신만의 길드를 창설하십시오.' },
  soc_first_trade: { name: '공정한 거래', desc: '다른 플레이어와 거래를 완료하십시오.' },
  soc_first_sale: { name: '개업 첫날', desc: '세계 시장에서 첫 판매 대금을 수령하십시오.' },
  soc_steady_custom: { name: '단골 장사', desc: '세계 시장 판매로 통산 10골드를 수령하십시오.' },
  soc_market_magnate: {
    name: '시장의 거물',
    desc: '세계 시장 판매로 통산 100골드를 수령하십시오.',
    title: '거물',
  },
  soc_by_ravens_wing: {
    name: '까마귀 날개에 실어',
    desc: '돈이나 소포를 담은 까마귀 우편 편지를 보내십시오.',
  },
  soc_room_for_more: { name: '더 넣을 자리', desc: '첫 은행 확장을 구매하십시오.' },
  soc_gilded_strongbox: {
    name: '도금 금고',
    desc: '출납관이 팔아 주는 모든 은행 확장을 구매하십시오.',
  },
  soc_meet_bursar: {
    name: '페르난도를 믿을지어다',
    desc: '이스트브룩의 도금 금고를 지키는 출납관 페르난도에게 경의를 표하십시오.',
  },
  soc_pocket_money: { name: '쌈짓돈', desc: '통산 1골드의 돈을 전리품으로 획득하십시오.' },
  soc_heavy_purse: { name: '묵직한 돈주머니', desc: '통산 10골드의 돈을 전리품으로 획득하십시오.' },
  soc_wyrms_hoard: {
    name: '고룡의 보물더미',
    desc: '통산 100골드의 돈을 전리품으로 획득하십시오.',
  },
  soc_civic_duty: { name: '시민의 의무', desc: '첫 마을 중점 포인트를 배분하십시오.' },
  exp_long_road_north: {
    name: '북으로 가는 먼 길',
    desc: '세 거점 정착지를 모두 방문하십시오: 이스트브룩, 펜브리지, 하이워치.',
  },
  exp_vale_wayfarer: {
    name: '골짜기의 길손',
    desc: '이스트브룩 골짜기의 이름난 장소 11곳을 모두 방문하십시오.',
  },
  exp_marsh_wayfarer: {
    name: '습지의 길손',
    desc: '마이어펜 습지의 이름난 장소 8곳을 모두 방문하십시오.',
  },
  exp_peaks_wayfarer: {
    name: '고지의 길손',
    desc: '쏜피크 고지의 이름난 장소 10곳을 모두 방문하십시오.',
  },
  exp_world_traveler: {
    name: '세계 여행가',
    desc: '세 지역의 길손 업적을 모두 획득하십시오.',
    title: '길손',
  },
  exp_something_shiny: { name: '반짝이는 무언가', desc: '땅에 떨어진 반짝이는 물건을 주우십시오.' },
  prog_guildsworn: {
    name: '기예에 맹세한 자',
    desc: '원형 쌍에 조율하고 그 두 직업에 본격적으로 발을 들이십시오.',
    title: '기예에 맹세한 자',
  },
  exp_first_ore: {
    name: '곡괭이가 돌을 만나다',
    desc: '처음으로 광맥을 캐내십시오.',
  },
  exp_first_timber: { name: '나무 넘어간다!', desc: '처음으로 나무를 베어 목재를 거두십시오.' },
  exp_first_herb: { name: '약초 캐는 손', desc: '처음으로 약초를 캐십시오.' },
  feat_era_cap: { name: '제1시대의 아이', desc: '제1시대가 이어지는 동안 레벨 20을 달성했습니다.' },
  feat_book_complete: {
    name: '책 한 권을 통째로',
    desc: '업적의 서에 실린 모든 업적을 획득하십시오.',
  },
  feat_brightwood_relic: {
    name: '브라이트우드를 기억하며',
    desc: '옛 브라이트우드의 유물을 간직하십시오: 가시가죽 저킨 또는 군주의 왕관.',
  },
  hid_saul_footnote: {
    name: '역사의 각주',
    desc: '연대기 기록관 사울을 쉴 틈 없이 아홉 번이나 졸라 댔습니다.',
    title: '각주',
  },
  hid_gilded_tour: { name: '도금빛 유람', desc: '도금 금고의 세 지점 모두와 거래를 했습니다.' },
  hid_fall_death: { name: '중력은 언제나 이긴다', desc: '땅바닥과 긴 대화를 나누다 죽었습니다.' },
  hid_keepers_toll_twice: {
    name: '지킴이는 두 번 거둔다',
    desc: '지킴이의 대가를 아직 짊어진 채 죽었습니다.',
  },
  hid_roll_hundred: { name: '내추럴 100', desc: '평범한 /roll에서 완벽한 100을 굴렸습니다.' },
  hid_yumi_cheer: {
    name: '유미의 열혈 팬',
    desc: '한창 경기 중에, 유미가 들을 수 있는 곳에서 응원을 보냈습니다.',
  },
  hid_bountiful_coffer: {
    name: '보랏빛 궤짝',
    desc: '자물쇠가 엉키기 전에 풍요의 궤짝을 따냈습니다.',
  },
  hid_companion_save: {
    name: '그녀가 지켜보는 한',
    desc: '탐굴 동료가 쓰러진 파티원을 부축해 다시 일으켜 세웠습니다.',
  },
  hid_codfather: { name: '패밀리 입단', desc: '딥펜 얕은 물에서 대구 대부를 끌어냈습니다.' },
  prog_crown_below: {
    name: '지하의 왕관',
    desc: "잠들지 못한 뼈밭에서 나이트락시스 왕의 무덤까지 왕관의 자취를 좇아 '재앙의 종말'을 끝까지 완수하십시오.",
  },
  prog_mere_at_rest: {
    name: '고요를 되찾은 호수',
    desc: '온드렐 베인의 불침번을 끝까지 함께하십시오: 성가대를 침묵시키고, 페일코일을 처치하고, 익사한 달을 잠재우십시오.',
  },
  prog_callused_hands: {
    name: '굳은살 박인 손',
    desc: "'모든 손을 위한 기술'을 완료하고 이스트브룩의 생업에서 첫 굳은살을 얻으십시오.",
  },
  prog_tools_of_the_trade: {
    name: '장인의 연장',
    desc: '제작 거점에서 제작을 한 번 완료하십시오.',
  },
  dgn_nythraxis_crypt: {
    name: '납골당이 지켜 온 것',
    desc: '버려진 납골당에 뛰어들어 그 수호자들에게서 열쇠돌 두 조각과 오래된 일지를 되찾으십시오.',
  },
  chr_marsh_first_cast: {
    name: '갈대밭의 뱀장어',
    desc: '마이어펜 습지의 물에서 물고기 한 마리를 낚으십시오.',
  },
  prog_masterwright: {
    name: '걸작 장인',
    desc: '첫 걸작을 제작하십시오. 온 구역이 그 소문을 듣게 될 만큼 훌륭한 작품입니다.',
    title: '걸작 장인',
  },
  prog_fishing_100: {
    name: '바다의 노인',
    desc: '낚시 숙련도 100을 달성하십시오.',
  },
  prog_master_angler: {
    name: '낚시의 달인',
    desc: '낚시 숙련도 200을 달성하여 낚시꾼 기예의 정점에 오르십시오.',
    title: '낚시의 달인',
  },
  prog_engineering_50: {
    name: '톱니와 태엽',
    desc: '기계공학 기술 50을 달성하십시오.',
  },
  prog_alchemy_50: {
    name: '수상한 혼합물',
    desc: '연금술 기술 50을 달성하십시오.',
  },
  prog_cooking_50: {
    name: '손맛 든 요리사',
    desc: '요리 기술 50을 달성하십시오.',
  },
  prog_leatherworking_50: {
    name: '무두장이의 생업',
    desc: '가죽세공 기술 50을 달성하십시오.',
  },
  prog_tailoring_50: {
    name: '반듯한 솔기',
    desc: '재봉 기술 50을 달성하십시오.',
  },
  prog_enchanting_50: {
    name: '비전의 첫 빛',
    desc: '마법부여 기술 50을 달성하십시오.',
  },
  prog_weaponcrafting_50: {
    name: '날과 담금질',
    desc: '무기 제작 기술 50을 달성하십시오.',
  },
  prog_armorcrafting_50: {
    name: '망치와 철판',
    desc: '방어구 제작 기술 50을 달성하십시오.',
  },
  prog_grandmaster_engineering: {
    name: '기계공학 대가',
    desc: '기계공학 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '기계공학 대가',
  },
  prog_grandmaster_alchemy: {
    name: '연금술 대가',
    desc: '연금술 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '연금술 대가',
  },
  prog_grandmaster_cooking: {
    name: '요리 대가',
    desc: '요리 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '요리 대가',
  },
  prog_grandmaster_leatherworking: {
    name: '가죽세공 대가',
    desc: '가죽세공 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '가죽세공 대가',
  },
  prog_grandmaster_tailoring: {
    name: '재봉 대가',
    desc: '재봉 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '재봉 대가',
  },
  prog_grandmaster_enchanting: {
    name: '마법부여 대가',
    desc: '마법부여 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '마법부여 대가',
  },
  prog_grandmaster_weaponcrafting: {
    name: '무기 제작 대가',
    desc: '무기 제작 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '무기 제작 대가',
  },
  prog_grandmaster_armorcrafting: {
    name: '방어구 제작 대가',
    desc: '방어구 제작 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '방어구 제작 대가',
  },
  col_pristine_vein: {
    name: '순수한 광맥',
    desc: '순수한 광맥을 깨뜨려 그 소식이 온 구역에 울려 퍼지게 하십시오.',
  },
  col_ancient_heartwood: {
    name: '고대 심목',
    desc: '쓰러진 나무 군락에서 고대 심목 한 조각을 끌어내십시오.',
  },
  col_moonlit_bloom: {
    name: '달빛 꽃',
    desc: '달빛 꽃이 막 피어나는 그 순간에 채집하십시오.',
  },
  col_perfect_specimen: {
    name: '완벽한 표본',
    desc: '수확한 짐승에게서 흠집 하나 없는 완벽한 표본을 취하십시오.',
  },
  soc_first_salvage: {
    name: '버릴 것이 없다',
    desc: '장비 한 점을 분해하여 원재료로 되돌리십시오.',
  },
  soc_salvage_50: {
    name: '해체의 마당',
    desc: '장비 50점을 분해하여 원재료로 되돌리십시오.',
  },
  dgn_wildheart_basin: {
    name: '분지의 반격',
    desc: '야생심장 분지에서 분지의 목소리 줄가르를 처치하십시오.',
  },
  dgn_wildheart_basin_heroic: {
    name: '영웅: 야생심장 분지',
    desc: '영웅 난이도의 야생심장 분지에서 분지의 목소리 줄가르를 처치하십시오.',
  },
  chr_peaks_gatherer: {
    name: '고지의 수확',
    desc: '쏜피크 고지에서 광맥, 나무 군락, 약초밭을 하나씩 채집하십시오.',
  },
  chr_marsh_rares_ii: {
    name: '폭식가, 셈에 오르다',
    desc: '첫 셈에서 빠졌던 마이어펜 습지의 네 번째 이름난 공포, 폭식가 그럽조를 처치하십시오.',
  },
  chr_peaks_rares_ii: {
    name: '바위에 새로 새겨진 이름들',
    desc: '첫 셈에서 빠졌던 쏜피크 고지의 이름난 공포 둘, 늙은 크래그모와 파편군주 카직스를 처치하십시오.',
  },
  chr_gleamstag: {
    name: '먼저 치지 않는 전설',
    desc: '궁지에 몰리지 않는 한 공격하지 않는 희귀하고 은둔하는 정예, 빛나는 수사슴을 처치하십시오.',
  },
  chr_hollow_rares: {
    name: '무리는 기억한다',
    desc: '장막의 골짜기를 떠도는 희귀 우두머리 둘, 늙은 매로우셸과 무리의 첫째 아우렐혼을 처치하십시오.',
  },
  chr_willowfen_gatherer: {
    name: '버들늪의 결실',
    desc: '버들늪에서 광맥, 나무 군락, 약초밭을 하나씩 채집하십시오.',
  },
  chr_willowfen_first_cast: {
    name: '수련 습지에 이는 물결',
    desc: '버들늪의 물에서 물고기 한 마리를 낚으십시오.',
  },
  chr_galecrest_gatherer: {
    name: '곶에서 거둔 것',
    desc: '게일크레스트에서 광맥, 나무 군락, 약초밭을 하나씩 채집하십시오.',
  },
  chr_galecrest_first_cast: {
    name: '거울 호수에 드리운 낚싯줄',
    desc: '게일크레스트의 물에서 물고기 한 마리를 낚으십시오.',
  },
  chr_farshore_gatherer: {
    name: '섬살이 채비',
    desc: '먼바다 해안에서 광맥, 나무 군락, 약초밭을 하나씩 채집하십시오.',
  },
  chr_farshore_first_cast: {
    name: '갈매기는 알고 있다',
    desc: '먼바다 해안의 물에서 물고기 한 마리를 낚으십시오.',
  },
  prog_engineering_rare: {
    name: '정밀 기계공학',
    desc: '기계공학에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_alchemy_rare: {
    name: '희귀한 빈티지',
    desc: '연금술에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_cooking_rare: {
    name: '잊지 못할 요리',
    desc: '요리에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_leatherworking_rare: {
    name: '정교한 무두질',
    desc: '가죽세공에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_tailoring_rare: {
    name: '명장의 바느질',
    desc: '재봉에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_weaponcrafting_rare: {
    name: '광택이 날 때까지 담금질',
    desc: '무기 제작에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_armorcrafting_rare: {
    name: '완벽을 향한 판금',
    desc: '방어구 제작에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_jewelcrafting_rare: {
    name: '광채를 향한 연마',
    desc: '보석세공에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_jewelcrafting_50: {
    name: '깎은 면과 세공',
    desc: '보석세공 기술 50을 달성하십시오.',
  },
  prog_grandmaster_jewelcrafting: {
    name: '보석세공 대가',
    desc: '보석세공 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '보석세공 대가',
  },
  prog_inscription_rare: {
    name: '고운 먹으로 쓰다',
    desc: '각인에서 처음으로 희귀 등급 아이템을 제작하십시오.',
  },
  prog_inscription_50: {
    name: '깃펜과 안료',
    desc: '각인 기술 50을 달성하십시오.',
  },
  prog_grandmaster_inscription: {
    name: '각인 대가',
    desc: '각인 기술 125를 달성하여 그 기예의 정점에 오르십시오.',
    title: '각인 대가',
  },
  prog_ready_for_an_adventure: {
    name: '모험을 떠날 준비',
    desc: '수련의 해안을 졸업하십시오. 섬의 모든 수업을 마친 뒤, 나룻배 종을 울려 이스트브룩으로 돌아가십시오.',
  },
  soc_strongbox_outfitter: {
    name: '첫 번째 칸',
    desc: '첫 은행 가방 칸을 해금하십시오.',
  },
  soc_four_bags_deep: {
    name: '네 개의 칸',
    desc: '네 개의 은행 가방 칸을 모두 해금하십시오.',
  },
  dgn_ignivar: {
    name: '전령의 추락',
    desc: '마지막 샘의 도가니에서 이그니바르, 마지막 불꽃의 전령을 처치하십시오.',
  },
  dgn_ignivar_heroic: {
    name: '영웅: 전령의 추락',
    desc: '영웅 난이도에서 이그니바르, 마지막 불꽃의 전령을 처치하십시오.',
  },
  dgn_varkhul: {
    name: '대장간이 식다',
    desc: '내부 용광로에서 마지막 불꽃의 대장장이 발쿨을 처치하십시오.',
  },
  dgn_varkhul_heroic: {
    name: '영웅: 대장간이 식다',
    desc: '영웅 난이도에서 마지막 불꽃의 대장장이 발쿨을 처치하십시오.',
  },
  dgn_varkhul_flawless: {
    name: '꺼지지 않은 불씨',
    desc: '공격대원이 단 한 명도 죽지 않고 영웅 난이도에서 마지막 불꽃의 대장장이 발쿨을 처치하십시오.',
    title: '그을리지 않은 자',
  },
  hid_forgebreaker: {
    name: '풀려난 샘',
    desc: '화로파괴자를 직접 벼리고 완성된 망치를 가지고 메일린에게 돌아가세요.',
  },
  col_set_bramblehide: {
    name: '루츠의 가시덤불가죽',
    desc: '루츠의 가시덤불가죽의 모든 부위를 발견하십시오.',
  },
  col_deepest_cast: {
    desc: 'Clockreel 낚싯대를 획득하십시오. 가장 깊은 어획물까지 닿는 유일한 낚싯대입니다.',

    name: '가장 깊은 투척',
  },
  prog_first_planting: { desc: '텃밭에 첫 작물을 심으십시오.', name: '씨앗으로 시작하다' },
  chr_vale_first_harvest: {
    desc: '이스트브룩 골짜기의 밭에서 처음으로 잘 자란 작물을 수확하십시오.',

    name: '골짜기의 첫 열매',
  },
  chr_marsh_first_harvest: {
    desc: '마이어펜 습지의 밭에서 처음으로 잘 자란 작물을 수확하십시오.',
    name: '이탄 속 새싹',
  },
  chr_peaks_first_harvest: {
    desc: '쏜피크 고지의 밭에서 처음으로 잘 자란 작물을 수확하십시오.',
    name: '바위산의 수확',
  },
  chr_evergarden_first_harvest: {
    desc: 'Evergarden의 밭에서 처음으로 잘 자란 작물을 수확하십시오.',

    name: '낙원의 텃밭',
  },
  col_golden_harvest: {
    desc: '황금 수확을 거두고 그 소식이 온 구역에 퍼지게 하십시오.',
    name: '황금빛 수확',
  },
  prog_farming_100: {
    desc: '농사 숙련도 100을 달성하십시오.',
    name: '수확의 달인',
    title: '수확의 달인',
  },
  col_farm_roster: {
    desc: '네 정원에서 자라는 모든 작물을 수확하십시오.',
    name: '모든 고랑을 채우다',
  },
  prog_field_to_feast: {
    desc: '정점의 잔치를 요리하여 공격대 전체가 함께 먹을 수 있는 상을 차리십시오.',

    name: '밭에서 잔치까지',
  },
  prog_legendmaker: {
    desc: '창조의 증서로 완전해진 작품을 전설로 승격시키고, 그 작품만의 이름을 지어 주십시오.',

    name: '전설을 빚는 자',
  },
  exp_harbor_to_harbor: {
    name: '항구에서 항구로',
    desc: '이스트브룩과 문레스트, 윅하버와 와이름 감시탑을 잇는 두 여객선을 각각 왕복하십시오.',
  },
  exp_forge_helper: {
    name: '도움의 망치',
    desc: '웜워치에서 대장장이 마라가 방패를 완성하도록 도우십시오.',
  },
  exp_last_barricade: {
    name: '최후의 방벽',
    desc: '언데드 무리에 맞서 숲길목을 지키십시오.',
  },
  exp_borrowed_face: {
    name: '빌린 얼굴',
    desc: '펜브리지 경비대에 숨은 침입자의 정체를 밝히고 처치하십시오.',
  },
  exp_windrider_slalom: {
    name: '바람기수 슬라럼',
    desc: '게일크레스트 협곡을 가로지르는 기계 활공기 활강을 완료하십시오.',
  },
  exp_duskweave_dispatches: {
    name: '황혼결 명령서',
    desc: '발레리의 마법 망토를 걸친 채 도적의 명령서를 되찾으십시오.',
  },
  exp_wisp_maze: {
    name: '미로 속의 빛',
    desc: '훔쳐 간 동전 주머니를 되찾고 상록 정원의 미로를 탈출하십시오.',
  },
  prog_rift_watch_trusted: {
    name: '균열 감시단의 신뢰',
    desc: '균열 감시단과 신뢰 단계에 도달하십시오.',
  },
  prog_church_order_trusted: {
    name: '교단의 신뢰',
    desc: '교단과 신뢰 단계에 도달하십시오.',
  },
  prog_automatons_trusted: {
    name: '오토마톤의 신뢰',
    desc: '오토마톤과 신뢰 단계에 도달하십시오.',
  },
  prog_rift_watch_champion: {
    name: '균열 감시단의 챔피언',
    desc: '균열 감시단과 챔피언 단계에 도달하십시오.',
    title: '균열 파수꾼',
  },
  prog_church_order_champion: {
    name: '교단의 챔피언',
    desc: '교단과 챔피언 단계에 도달하십시오.',
    title: '여명지기',
  },
  prog_automatons_champion: {
    name: '오토마톤의 챔피언',
    desc: '오토마톤과 챔피언 단계에 도달하십시오.',
    title: '대장 명인',
  },
  prog_faction_champion_all: {
    name: '모든 깃발의 챔피언',
    desc: '균열 감시단, 교단, 오토마톤 모두와 챔피언 단계에 도달하십시오.',
  },
  exp_clue_first_casket: {
    name: '보물 발견',
    desc: '단서 두루마리 보물찾기 끝에서 파낸 보물 상자를 여십시오.',
  },
  exp_clue_ten_caskets: {
    name: '보물 사냥꾼',
    desc: '단서 두루마리 보물찾기 끝에서 파낸 보물 상자 10개를 여십시오.',
    title: '보물 사냥꾼',
  },
  cmb_coinsack_caught: {
    name: '현행범',
    desc: '묻힌 보물에서 동전자루 좀도둑이 금화를 들고 도망치기 전에 처치하세요.',
  },
  exp_wisp_maze_hard: {
    name: '그림자보다 밝게',
    desc: '어려움 난이도에서 훔쳐 간 동전 주머니를 되찾고 상록 정원의 미로를 탈출하십시오.',
  },
  prog_titan: { name: '거인', desc: '평생 경험치를 총 10,000,000 획득하세요.', title: '거인' },
  pvp_flag_1h: {
    name: '대담한 자',
    desc: '열린 세계나 PvP 경기에서 살아 있는 동안 세계 PvP를 켠 채 총 1시간 플레이하세요. 성역, PvE 인스턴스, 사망, 로그아웃은 진행을 일시 정지하며, PvP를 끄면 초기화됩니다. 획득한 칭호는 영구적으로 유지됩니다.',
    title: '대담한 자',
  },
  pvp_flag_3h: {
    name: '저항하는 자',
    desc: '열린 세계나 PvP 경기에서 살아 있는 동안 세계 PvP를 켠 채 총 3시간 플레이하세요. 성역, PvE 인스턴스, 사망, 로그아웃은 진행을 일시 정지하며, PvP를 끄면 초기화됩니다. 획득한 칭호는 영구적으로 유지됩니다.',
    title: '저항하는 자',
  },
  pvp_flag_6h: {
    name: '겁 없는 자',
    desc: '열린 세계나 PvP 경기에서 살아 있는 동안 세계 PvP를 켠 채 총 6시간 플레이하세요. 성역, PvE 인스턴스, 사망, 로그아웃은 진행을 일시 정지하며, PvP를 끄면 초기화됩니다. 획득한 칭호는 영구적으로 유지됩니다.',
    title: '겁 없는 자',
  },
  pvp_flag_24h: {
    name: '불굴의 자',
    desc: '열린 세계나 PvP 경기에서 살아 있는 동안 세계 PvP를 켠 채 총 24시간 플레이하세요. 성역, PvE 인스턴스, 사망, 로그아웃은 진행을 일시 정지하며, PvP를 끄면 초기화됩니다. 획득한 칭호는 영구적으로 유지됩니다.',
    title: '불굴의 자',
  },
  pvp_flag_168h: {
    name: '불패의 자',
    desc: '열린 세계나 PvP 경기에서 살아 있는 동안 세계 PvP를 켠 채 총 7일 플레이하세요. 성역, PvE 인스턴스, 사망, 로그아웃은 진행을 일시 정지하며, PvP를 끄면 초기화됩니다. 획득한 칭호는 영구적으로 유지됩니다.',
    title: '불패의 자',
  },
  dgn_guild_first_contract: {
    name: '계약 체결',
    desc: '등불 회관의 주간 던전 계약을 하나 완수합니다.',
  },
  dgn_guild_ten_contracts: {
    name: '게시판 단골',
    desc: '등불 회관의 주간 던전 계약을 10개 완수합니다.',
  },
  dgn_guild_fifty_contracts: {
    name: '계약 베테랑',
    desc: '등불 회관의 주간 던전 계약을 50개 완수합니다.',
  },
  feat_guild_writ_runner: {
    name: '영장 전령',
    desc: '등불 회관의 병참관 개릭 홀트에게서 등불 인장 6개로 구입했습니다.',
    title: '영장 전령',
  },
  feat_guild_hallsworn: {
    name: '회관의 맹세자',
    desc: '등불 회관의 병참관 개릭 홀트에게서 등불 인장 14개로 구입했습니다.',
    title: '회관의 맹세자',
  },
  feat_guild_of_lantern_hall: {
    name: '등불 회관의 일원',
    desc: '등불 회관의 병참관 개릭 홀트에게서 등불 인장 24개로 구입했습니다.',
    title: '등불 회관의 일원',
  },
  cmb_balgath: {
    name: '감독관의 종말',
    desc: '묻힌 감독관을 고분으로 돌려보내세요.',
  },
  cmb_balgath_ten: {
    name: '봉분은 아무것도 지키지 못한다',
    desc: '묻힌 감독관을 10번 처치하세요.',
  },
  cmb_point_taken: {
    name: '알아들은 창끝',
    desc: '집결지 훈련장에서 짚 감독관의 등불을 끄고 판자에 온전한 타격을 가하세요.',
  },
  dgn_olen_buttress: {
    name: '성벽을 지켜라',
    desc: '튕겨 나오는 방벽이 두 번째 플레이어를 한 번도 맞히지 않게 하면서 기사대장 올렌을 처치하세요.',
  },
  dgn_ossick_moored: {
    name: '안전한 항구',
    desc: '아무도 익사의 구덩이로 끌려가지 않게 하면서 간수 오시크를 처치하세요.',
  },
  dgn_vael_beacon: {
    name: '봉화의 빛으로',
    desc: '안개 그림자를 하나도 터뜨리지 않고 안개엮는자 바엘을 처치하세요.',
  },
  dgn_turretback: {
    name: '퇴거 통지',
    desc: '아무도 유령의 측면 포격에 맞지 않게 하면서 난파선 선장을 처치하세요.',
  },
  dgn_selthe_pitch: {
    name: '모든 목소리가 조화롭게',
    desc: '모든 합창을 2명 이상이 나눠 맞고 독창이 다른 누구에게도 닿지 않게 하면서 성가대모 셀세를 처치하세요.',
  },
  dgn_colossus_mirror: {
    name: '유리를 깨라',
    desc: '모든 반영을 나타난 후 15초 안에 파괴하고 조수유리 거상을 처치하세요.',
  },
  dgn_ysolei_high_and_dry: {
    name: '물 한 방울 없이',
    desc: '아무도 조수 충돌에 맞지 않게 하면서 익사한 달의 화신 이솔레이를 처치하세요.',
  },
  dgn_mere_hydra: {
    name: '모든 머리를 쓰러뜨려라',
    desc: '호수 히드라의 머리 셋을 서로 10초 이내의 간격으로 처치하세요.',
  },
  dgn_crypt_knellwyrm: {
    name: '머리카락 하나 그슬리지 않고',
    desc: '아무도 장작더미 화염 비행에 타지 않게 하면서 조종룡을 처치하세요.',
  },
  dgn_turnkey_cage: {
    name: '어떤 우리도 우릴 가두지 못한다',
    desc: '아무도 철창에 짓눌리지 않게 하면서 감옥 열쇠지기를 처치하세요.',
  },
  dgn_beastmaster_apart: {
    name: '접근 금지',
    desc: '무리의 유대가 활성화된 시간을 합계 10초 미만으로 유지하며 송곳니 군주 야수조련사와 그의 거대 재규어를 처치하세요.',
  },
  dgn_gorgebloom_clean: {
    name: '잡초 제거',
    desc: '가시 싹이 하나도 자라지 않게 하면서 탐식화를 처치하세요.',
  },
  dgn_zulgar_uncaught: {
    name: '한 번도 잡히지 않고',
    desc: '아무도 짓이겨지지 않게 하면서 분지의 목소리 줄가르를 처치하세요.',
  },
  dgn_great_saurian: {
    name: '쓰러진 거수',
    desc: '거대 용각수와 가마 주술사를 서로 20초 이내의 간격으로 처치하세요.',
  },
  dgn_korgath_all_chains: {
    name: '더 자비로운 최후',
    desc: '사슬 넷을 모두 끊은 상태로 속박된 코르가스를 처치하세요.',
  },
  dgn_korgath_still_bound: {
    name: '자물쇠는 버틴다',
    desc: '사슬을 최소 2개 이상 한 번도 끊지 않고 영웅 난이도에서 속박된 코르가스를 처치하세요.',
  },
  dgn_velkhar_cold: {
    name: '차가운 위안',
    desc: '되살아난 뼈보행자가 하나도 두 번째로 일어나지 않게 하면서 대강령술사 벨카르를 처치하세요.',
  },
  dgn_korzul_thin_ice: {
    name: '얇은 얼음',
    desc: '호수의 얼음판 19개 중 최소 12개를 부수지 않고 무덤고룡 코르줄을 처치하세요.',
  },
  dgn_sledge_tusker: {
    name: '차가운 화물',
    desc: '아무도 짓밟기에 맞지 않게 하면서 썰매 끄는 거대엄니를 처치하세요.',
  },
  dgn_drowned_temple_cantor: {
    name: '마지막 구절',
    desc: '창백한 성가대의 마지막 성가대장과 함께 익사한 달의 화신 이솔레이를 처치하세요.',
    title: '성가대의 증인',
  },
  dgn_marrow_tidy: {
    name: '단정한 교회 묘지',
    desc: '모든 열린 무덤을 종 마당 가장자리에 배치한 상태로 성구지기 매로우를 처치하세요.',
  },
  dgn_lady_nobody_hanging: {
    name: '아무도 매달린 채 남지 않게',
    desc: '얼어붙은 포옹에서 아무도 떨어뜨리지 않게 하면서 뼈서리의 귀부인을 처치하세요.',
  },
  dgn_ilvane_hush: {
    name: '이제 조용히',
    desc: '공허의 진혼곡이 아무도 맞히지 않게 하면서 성가대장 일베인을 처치하세요.',
  },
  dgn_morthen_candlelight: {
    name: '모든 촛불에 불을',
    desc: '잠들지 못한 결계가 나타난 후 20초 안에 추모의 초 넷을 모두 다시 밝힌 뒤 무덤부름 모르덴을 처치하세요.',
  },
  feat_gourdlight_doorsteps: {
    name: '모든 문간',
    desc: '고드라이트 축제의 밤 동안 세 마을에서 노크에 응답하는 모든 주민에게 사탕 안 주면 장난칠 거야를 외친다.',
  },
  feat_gourdlight_errands: {
    name: '헤스터의 심부름꾼',
    desc: '헤스터 고드윅이 매일 바꿔 주는 고드라이트 축제의 밤 심부름을 각각 한 번 이상 끝낸다.',
  },
  feat_gourdlight_frights: {
    name: '세 마을을 놀래키다',
    desc: '헤스터의 워! 심부름에서 세 마을 각각의 주민 한 명을 놀래킨다.',
  },
  feat_gourdlight_eve_complete: {
    name: '고드라이트, 처음부터 끝까지',
    desc: '고드라이트 축제의 밤을 모두 해낸다: 올드 대치그린을 쓰러뜨리고, 유령 호박을 모두 찾고, 헤스터의 심부름을 모두 끝내고, 모든 문을 두드리고, 세 마을 각각에서 주민을 놀래킨다.',
    title: '호박에 맹세한 자',
  },
  feat_gourdlight_guise: {
    name: '고드라이트 변장',
    desc: '고드라이트 축제의 밤 동안 멧돼지 초원 너머 밭에 있는 올드 대치그린에게서 조각한 호박 머리를 얻어 소유하세요.',
  },
  feat_old_thatchgrin: {
    name: '그루터기와 재',
    desc: '고드라이트 축제의 밤 동안 멧돼지 초원 너머 호박밭에서 올드 대치그린을 쓰러뜨리는 데 기여하세요.',
  },
  feat_title_gourdlit: {
    name: '고드릿',
    desc: '고드라이트 축제의 밤 동안 헤스터 고드윅에게 고드라이트 사탕으로 교환한 고드릿의 증서를 읽으세요.',
    title: '고드릿',
  },
  feat_title_trickster: {
    name: '장난꾼',
    desc: '고드라이트 축제의 밤 동안 헤스터 고드윅에게 고드라이트 사탕으로 교환한 장난꾼의 증서를 읽으세요.',
    title: '장난꾼',
  },
  feat_title_hollow_grinned: {
    name: '텅 빈 미소를 지닌 자',
    desc: '고드라이트 축제의 밤 동안 헤스터 고드윅에게 고드라이트 사탕으로 교환한 텅 빈 미소의 증서를 읽으세요.',
    title: '텅 빈 미소를 지닌 자',
  },
  feat_pumpkin_hunter: {
    name: '호박 사냥꾼',
    desc: '고드라이트 축제의 밤 동안 세계 곳곳에 숨겨진 유령 호박을 모두 찾으세요.',
    title: '공허한 자',
  },
};
