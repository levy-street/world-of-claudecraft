// Deed name / desc / title locale table for vi_VN (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Sẵn Sàng Phiêu Lưu',
    desc: 'Tốt nghiệp Bờ Biển Thử Thách: hoàn thành mọi bài học trên đảo, rồi rung chuông phà để trở về Đông Khê.',
  },
  exp_dawnhold_castle: {
    name: 'Cánh Cửa Mở Trong Vườn',
    desc: 'Ghé thăm Lâu Đài Dawnhold và dạo quanh những sảnh vườn ngập nắng.',
  },
  exp_the_last_keep: {
    name: 'Những Sảnh Đường Tĩnh Lặng',
    desc: 'Bước qua cánh cửa Pháo Đài Cuối Cùng và dạo bước qua những sảnh đường tĩnh lặng.',
  },
  pvp_bg_first_capture: {
    name: 'Cờ Trong Tay',
    desc: 'Chiếm một lá cờ tại Cánh Đồng Trũng Gai.',
  },
  pvp_bg_first_win: {
    name: 'Trũng Gai Vững Bền',
    desc: 'Thắng một trận Cánh Đồng Trũng Gai.',
  },
  pvp_bg_wins_25: {
    name: 'Người Trấn Giữ Trũng Gai',
    desc: 'Thắng 25 trận Cánh Đồng Trũng Gai.',
    title: 'Người Cầm Cờ',
  },
  pvp_bg_captures_100: {
    name: 'Một Trăm Lá Cờ',
    desc: 'Chiếm 100 lá cờ tại Cánh Đồng Trũng Gai trong suốt sự nghiệp của bạn.',
  },
  dgn_rift: {
    name: 'Người Đi Xuyên Rạn Nứt',
    desc: 'Dọn sạch một Rạn Nứt bằng cách đánh bại trùm của tầng đó.',
  },
  dgn_rift_s_rank: {
    name: 'Quân Vương Rạn Nứt',
    desc: 'Dọn sạch một Rạn Nứt hạng S, bậc khó nhất mà một cổng Rạn Nứt có thể sinh ra.',
  },
  dgn_helper_helper: {
    name: 'Người Giúp Sức',
    desc: 'Giúp một nhóm đánh bại trùm cuối của một hầm ngục Anh Hùng hoặc một raid 10 lần khi bạn đã giữ khóa chiến lợi phẩm của lượt chạy đó.',
    title: 'Người Giúp Sức',
  },
  dgn_helper_assistant: {
    name: 'Trợ Thủ',
    desc: 'Giúp một nhóm đánh bại trùm cuối của một hầm ngục Anh Hùng hoặc một raid 25 lần khi bạn đã giữ khóa chiến lợi phẩm của lượt chạy đó.',
    title: 'Trợ Thủ',
  },
  dgn_helper_oathkeeper: {
    name: 'Người Giữ Lời Thề',
    desc: 'Giúp một nhóm đánh bại trùm cuối của một hầm ngục Anh Hùng hoặc một raid 50 lần khi bạn đã giữ khóa chiến lợi phẩm của lượt chạy đó.',
    title: 'Người Giữ Lời Thề',
  },
  dgn_helper_lightbearer: {
    name: 'Người Mang Ánh Sáng',
    desc: 'Giúp một nhóm đánh bại trùm cuối của một hầm ngục Anh Hùng hoặc một raid 100 lần khi bạn đã giữ khóa chiến lợi phẩm của lượt chạy đó.',
    title: 'Người Mang Ánh Sáng',
  },
  dgn_helper_selfless: {
    name: 'Vị Tha',
    desc: 'Giúp một nhóm đánh bại trùm cuối của một hầm ngục Anh Hùng hoặc một raid 250 lần khi bạn đã giữ khóa chiến lợi phẩm của lượt chạy đó.',
    title: 'Kẻ Vị Tha',
  },
  dgn_riftforged: {
    name: 'Rèn Từ Rạn Nứt',
    desc: 'Rèn chiếc Nhẫn Rèn Rạn Nứt đầu tiên của bạn.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Gắn Kết Với Cõi Xa',
    desc: 'Nâng cấp Nhẫn Rèn Rạn Nứt của bạn thành Nhẫn Siêu Việt huyền thoại.',
  },
  dgn_flawless_resonance: {
    name: 'Cộng Hưởng Hoàn Mỹ',
    desc: 'Lấp đầy cả bốn ô khảm của Nhẫn Siêu Việt bằng đá quý hạng SS trở lên.',
  },
  dgn_transcendence: {
    name: 'Siêu Việt',
    desc: 'Lấp đầy cả bốn ô khảm của Nhẫn Siêu Việt bằng đá quý hạng SSS.',
  },
  dgn_master_of_the_rift: {
    name: 'Bậc Thầy Rạn Nứt',
    desc: 'Đạt được Rèn Từ Rạn Nứt, Gắn Kết Với Cõi Xa, Cộng Hưởng Hoàn Mỹ và Siêu Việt.',
    title: 'Bậc Thầy Rạn Nứt',
  },
  pvp_honor_sergeant: {
    name: 'Kẻ Phá Trận',
    desc: 'Kiếm được 10.000 danh dự trong suốt cuộc đời nhân vật. Tiêu nó đi không bao giờ khiến bạn mất cấp bậc.',
    title: 'Kẻ Phá Trận',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Kẻ Tàn Phá Chiến Trường',
    desc: 'Kiếm được 40.000 danh dự trong suốt cuộc đời nhân vật, cả một mùa chiến tranh thực sự phía sau bạn.',
    title: 'Kẻ Tàn Phá Chiến Trường',
  },
  pvp_honor_field_marshal: {
    name: 'Vương Miện Chiến Tranh',
    desc: 'Kiếm được 150.000 danh dự trong suốt cuộc đời nhân vật. Hiếm có trên bất kỳ vương quốc nào, và nó nên như vậy.',
    title: 'Vương Miện Chiến Tranh',
  },
  chr_drakemaw_broodlord: {
    name: 'Kẻ Phá Vỡ Ổ Trứng',
    desc: 'Hạ gục một Lãnh Chúa Bầy Drakemaw giữa bầy trứng của nó, vượt qua tiếng gầm, đòn chém bổ, và ngọn lửa.',
  },
  chr_maw_matriarch: {
    name: 'Bầu Trời Lặng Yên',
    desc: 'Hạ gục Cindraleth Mẫu Chúa Hàm trong tổ miệng núi lửa của nó, phía trên Drakemaw.',
  },
  chr_frostveil_gatherer: {
    name: 'Thu hoach tren ruong bac thang',
    desc: 'Thu hoach mot mach quang, mot vung go va mot luong thao moc o Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Lop bang dau tren ho nho',
    desc: 'Cau mot con ca trong vung nuoc Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'Vu thu hoach Amberfall',
    desc: 'Thu hoach mot mach quang, mot vung go va mot luong thao moc o Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Me ca tu dam lon',
    desc: 'Cau mot con ca trong vung nuoc Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'Vu thu hoach mong mo',
    desc: 'Thu hoach mot mach quang, mot vung go va mot luong thao moc o Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    desc: 'Cau mot con ca trong vung nuoc Nightbloom.',

    name: 'Gợn Sóng Trên Suối Trăng',
  },
  chr_wraithwood_gatherer: {
    name: 'Thu hoach duoi tan cay',
    desc: 'Thu hoach mot mach quang, mot vung go va mot luong thao moc o Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Lan cau trong vinh guong',
    desc: 'Cau mot con ca trong vung nuoc Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Thu hoach tren bai co',
    desc: 'Thu hoach mot mach quang, mot vung go va mot luong thao moc o Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Tha cau o dam sapphire',
    desc: 'Cau mot con ca trong vung nuoc Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'Loc cua vuon hoa',
    desc: 'Thu hoach mot mach quang, mot vung go va mot luong thao moc o Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Lan cau tren ao canh hoa',
    desc: 'Cau mot con ca trong vung nuoc Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'Luật Của Ta',
    desc: 'Thắng một ván Đấu Bài tại Bậc Thầy Bài.',
  },
  prog_first_steps: {
    name: 'Những Bước Đầu Tiên',
    desc: 'Đạt cấp 2 và đặt bước chân đầu tiên lên một con đường dài.',
  },
  prog_finding_your_feet: {
    name: 'Vững Đôi Chân',
    desc: 'Đạt cấp 5; chốn hoang dã trông đã nhỏ đi đôi chút.',
  },
  prog_double_digits: { name: 'Hai Chữ Số', desc: 'Đạt cấp 10 và mở khóa thiên phú của bạn.' },
  prog_the_long_middle: { name: 'Chặng Giữa Đằng Đẵng', desc: 'Đạt cấp 15.' },
  prog_level_cap: { name: 'Cảnh Sắc Từ Đỉnh Cao', desc: 'Đạt cấp 20, cấp tối đa.' },
  prog_well_rested: {
    name: 'Ngơi Nghỉ Trọn Vẹn',
    desc: 'Nghỉ chân tại quán trọ cho đến khi bạn tích được kinh nghiệm nghỉ ngơi.',
  },
  prog_talented: { name: 'Một Điểm Đáng Giá', desc: 'Tiêu điểm thiên phú đầu tiên của bạn.' },
  prog_specialized: {
    name: 'Tuyên Bố Chí Hướng',
    desc: 'Chọn một hệ phái và học kỹ năng đặc trưng của hệ phái ấy.',
  },
  prog_deep_roots: {
    name: 'Rễ Cắm Sâu',
    desc: 'Tiêu một điểm thiên phú vào một thiên phú thuộc hàng cuối.',
  },
  prog_full_build: {
    name: 'Trọn Bộ Sáu',
    desc: 'Chọn một phương án ở cả sáu hàng thiên phú trong cùng một lối xây dựng.',
  },
  prog_veteran: {
    name: 'Kỳ Cựu',
    desc: 'Tích lũy 250,000 điểm kinh nghiệm trọn đời.',
    title: 'Kỳ Cựu',
  },
  prog_champion: {
    name: 'Nhà Vô Địch',
    desc: 'Tích lũy 500,000 điểm kinh nghiệm trọn đời.',
    title: 'Nhà Vô Địch',
  },
  prog_paragon: {
    name: 'Tinh Hoa',
    desc: 'Tích lũy 1,000,000 điểm kinh nghiệm trọn đời.',
    title: 'Tinh Hoa',
  },
  prog_mythic: {
    name: 'Huyền Thoại',
    desc: 'Tích lũy 2,500,000 điểm kinh nghiệm trọn đời.',
    title: 'Huyền Thoại',
  },
  prog_eternal: {
    name: 'Vĩnh Hằng',
    desc: 'Tích lũy 5,000,000 điểm kinh nghiệm trọn đời.',
    title: 'Vĩnh Hằng',
  },
  prog_prestige: {
    name: 'Khởi Đầu Lại',
    desc: 'Đạt cấp tối đa, lấp đầy thanh kinh nghiệm thêm một lần nữa, và nhận bậc Uy Danh 1.',
  },
  prog_prestige_5: { name: 'Thói Quen Cũ', desc: 'Đạt bậc Uy Danh 5.' },
  prog_prestige_10: { name: 'Chuyển Động Vĩnh Cửu', desc: 'Đạt bậc Uy Danh 10.' },
  prog_first_harvest: {
    name: 'Hoa Trái Đồng Nội',
    desc: 'Thu hoạch điểm thu thập đầu tiên của bạn.',
  },
  prog_mining_100: { name: 'Quặng Trong Huyết Quản', desc: 'Đạt 100 điểm thành thạo Khai Khoáng.' },
  prog_logging_100: { name: 'Kẻ Đốn Lõi Gỗ', desc: 'Đạt 100 điểm thành thạo Đốn Gỗ.' },
  prog_herbalism_100: { name: 'Bậc Thầy Đồng Cỏ', desc: 'Đạt 100 điểm thành thạo Thảo Dược Học.' },
  prog_master_gatherer: {
    name: 'Bậc Thầy Thu Thập',
    desc: 'Đạt 100 điểm thành thạo trong bất kỳ ba nghề thu thập nào.',
  },
  prog_first_craft: {
    name: 'Làm Bằng Đôi Tay',
    desc: 'Hoàn thành lượt chế tác thành công đầu tiên của bạn.',
  },
  prog_craft_specialist: {
    name: 'Bí Mật Nhà Nghề',
    desc: 'Đạt 75 điểm kỹ năng trong bất kỳ một nghề chế tác nào và mở khóa các đặc quyền chuyên môn của nghề ấy.',
  },
  prog_around_the_ring: {
    name: 'Một Vòng Quanh Xưởng',
    desc: 'Đạt 25 điểm kỹ năng trong năm nghề chế tác khác nhau.',
  },
  cmb_first_blood: { name: 'Vết Máu Đầu Tiên', desc: 'Đánh bại kẻ địch đầu tiên của bạn.' },
  cmb_slayer: { name: 'Kẻ Tàn Sát', desc: 'Đánh bại 1,000 kẻ địch.' },
  cmb_legion_of_one: { name: 'Một Người Một Quân Đoàn', desc: 'Đánh bại 10,000 kẻ địch.' },
  cmb_heavy_hitter: { name: 'Tay Đấm Hạng Nặng', desc: 'Gây tổng cộng 500,000 sát thương.' },
  cmb_critical_eye: { name: 'Con Mắt Chí Mạng', desc: 'Tung 500 đòn chí mạng.' },
  cmb_giantslayer: {
    name: 'Kẻ Diệt Khổng Lồ',
    desc: 'Tung đòn kết liễu một kẻ địch cao hơn bạn ít nhất năm cấp.',
  },
  cmb_first_fall: {
    name: 'Phủi Bụi Đứng Dậy',
    desc: 'Chết lần đầu tiên; đến những người giỏi nhất cũng từng như thế.',
  },
  dgn_hollow_crypt: {
    name: 'Kẻ Phá Hầm Mộ',
    desc: 'Đánh bại Morthen Kẻ Gọi Mộ trong Hầm Mộ Rỗng.',
  },
  dgn_sunken_bastion: {
    name: 'Màn Sương Cởi Trói',
    desc: 'Đánh bại Vael Fogbinder trong Pháo Đài Chìm.',
  },
  dgn_drowned_temple: {
    name: 'Dìm Trăng Đáy Nước',
    desc: 'Đánh bại Ysolei, Hóa Thân Nguyệt Chết Chìm, trong Ngôi Đền Chết Chìm.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'Cự Long Bên Dưới',
    desc: 'Đánh bại Korzul Mộ Long trong Thánh Đường Mộ Long.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Anh Hùng: Hầm Mộ Rỗng',
    desc: 'Đánh bại Morthen Kẻ Gọi Mộ trong Hầm Mộ Rỗng ở độ khó Anh Hùng.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Anh Hùng: Pháo Đài Chìm',
    desc: 'Đánh bại Vael Fogbinder trong Pháo Đài Chìm ở độ khó Anh Hùng.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Anh Hùng: Ngôi Đền Chết Chìm',
    desc: 'Đánh bại Ysolei, Hóa Thân Nguyệt Chết Chìm, trong Ngôi Đền Chết Chìm ở độ khó Anh Hùng.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Anh Hùng: Thánh Đường Mộ Long',
    desc: 'Đánh bại Korzul Mộ Long trong Thánh Đường Mộ Long ở độ khó Anh Hùng.',
  },
  dgn_nythraxis: {
    name: 'Tai Họa Chấm Dứt',
    desc: 'Đánh bại Nythraxis, Tai Họa Đỉnh Gai, phía sau cánh cửa hoàng gia niêm phong.',
  },
  dgn_nythraxis_heroic: {
    name: 'Anh Hùng: Tai Họa Chấm Dứt',
    desc: 'Đánh bại Nythraxis, Tai Họa Đỉnh Gai, ở độ khó Anh Hùng.',
  },
  dgn_thornpeak_rounds: {
    name: 'Đảo Đủ Một Vòng',
    desc: 'Dọn sạch Hầm Mộ Rỗng, Pháo Đài Chìm, Ngôi Đền Chết Chìm, và Thánh Đường Mộ Long.',
  },
  dgn_deepward: {
    name: 'Trấn Giữ Vực Sâu',
    desc: 'Chinh phục mọi hầm ngục, raid, và cả hai hang sâu ở độ khó Anh Hùng.',
  },
  dgn_mark_circuit: {
    name: 'Trọn Một Vòng Đua',
    desc: 'Kiếm Dấu Ấn Anh Hùng từ cả bốn hầm ngục Anh Hùng trong cùng một ngày.',
  },
  dgn_boss_clears_50: { name: 'Năm Mươi Cánh Cửa Sâu', desc: 'Đánh bại 50 trùm cuối hầm ngục.' },
  dgn_morthen_flawless: {
    name: 'Không Ai Bỏ Xương Lại',
    desc: 'Đánh bại Morthen Kẻ Gọi Mộ ở độ khó Anh Hùng mà không một thành viên tổ đội nào tử trận.',
  },
  dgn_morthen_trio: {
    name: 'Ba Người Chống Nấm Mồ',
    desc: 'Đánh bại Morthen Kẻ Gọi Mộ với ba người chơi trở xuống.',
  },
  dgn_olen_arc: {
    name: 'Né Bước Tử Thần',
    desc: 'Đánh bại Hiệp Sĩ Chỉ Huy Olen mà Vòng Chém Gặt của hắn không đánh trúng ai ngoài mục tiêu hiện tại của hắn.',
  },
  dgn_vael_thralls: {
    name: 'Đừng Hòng Bắt Nô Lệ',
    desc: 'Đánh bại Vael Fogbinder khi mọi Nô Lệ Chết Chìm hắn triệu gọi đều đã bị giết từ trước.',
  },
  dgn_ysolei_moonspawn: {
    name: 'Không Sót Một Nguyệt Sinh',
    desc: 'Đánh bại Ysolei khi mọi Nguyệt Sinh nàng triệu gọi đều đã bị giết từ trước.',
  },
  dgn_ysolei_flawless: {
    name: 'Mắt Ráo Hoảnh',
    desc: 'Đánh bại Ysolei, Hóa Thân Nguyệt Chết Chìm, ở độ khó Anh Hùng mà không một thành viên tổ đội nào tử trận.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Cứ Nằm Yên Dưới Mộ',
    desc: 'Đánh bại Đại Tử Linh Sư Velkhar khi mọi Xác Xương Hồi Sinh đều bị tiêu diệt trước lúc hắn gục ngã.',
  },
  dgn_korzul_flawless: {
    name: 'Kẻ Đốn Long',
    desc: 'Đánh bại Korzul Mộ Long ở độ khó Anh Hùng mà không một thành viên tổ đội nào tử trận.',
    title: 'Kẻ Đốn Long',
  },
  dgn_sanctum_speed: {
    desc: 'Đánh bại Korzul Mộ Long trong vòng 15 phút kể từ khi tổ đội của bạn tiến chiếm Thánh Đường Mộ Long.',

    name: 'Cuộc Đua Thánh Điện',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Không Quỳ Trước Vua Nào',
    desc: 'Đánh bại Nythraxis mà Phá Mộ không hề đánh trúng ai ngoài mục tiêu hiện tại của hắn.',
  },
  dgn_nythraxis_wardens: {
    name: 'Người Giữ Đá Hộ Trận',
    desc: 'Đánh bại Nythraxis khi mọi đợt Cuồng Nộ Bất Tử đều bị phá trước khi kịp giáng xuống.',
  },
  dgn_nythraxis_deathless: {
    name: 'Không Ai Bất Tử Hơn',
    desc: 'Đánh bại Nythraxis, Tai Họa Đỉnh Gai, ở độ khó Anh Hùng mà không một thành viên raid nào tử trận.',
    title: 'Kẻ Bất Tử',
  },
  cmb_thunzharr: { name: 'Núi Đã Đổ', desc: 'Hạ gục Thunzharr, Đỉnh Núi Thức Giấc, tại Vách Bão.' },
  cmb_thunzharr_unbroken: {
    name: 'Kẻ Phá Đỉnh',
    desc: 'Hạ gục Thunzharr, Đỉnh Núi Thức Giấc, mà không chết lần nào từ đòn đầu tiên của bạn đến hơi thở cuối cùng của hắn.',
    title: 'Kẻ Phá Đỉnh',
  },
  cmb_thunzharr_ten: {
    name: 'Thói Quen Hạ Núi',
    desc: 'Hạ gục Thunzharr, Đỉnh Núi Thức Giấc, mười lần.',
  },
  dlv_reliquary: { name: 'Chân Chạy Thánh Tích', desc: 'Quét sạch Thánh Tích Sụp Đổ.' },
  dlv_reliquary_heroic: {
    name: 'Anh Hùng: Thánh Tích Sụp Đổ',
    desc: 'Quét sạch Thánh Tích Sụp Đổ ở bậc Anh Hùng.',
  },
  dlv_litany: { name: 'Bặt Tiếng Kinh Cầu', desc: 'Quét sạch Kinh Cầu Chết Chìm.' },
  dlv_litany_heroic: {
    name: 'Anh Hùng: Kinh Cầu Chết Chìm',
    desc: 'Quét sạch Kinh Cầu Chết Chìm ở bậc Anh Hùng.',
  },
  dlv_lore_journal: { name: 'Ghi Chú Bên Lề', desc: 'Mở khóa cả năm mục của nhật ký hang sâu.' },
  dlv_companion_max: {
    name: 'Bạn Nơi Vực Sâu',
    desc: 'Nâng một bạn đồng hành hang sâu lên bậc cao nhất của cô ấy.',
  },
  dlv_companions_both: {
    name: 'Hai Ngọn Đèn Cùng Sáng',
    desc: 'Nâng cả hai bạn đồng hành hang sâu, Tế Đồ Tessa và Edda Reedhand, lên bậc cao nhất.',
  },
  dlv_clears_50: { name: 'Năm Mươi Sải Sâu', desc: 'Hoàn thành 50 chuyến hang sâu.' },
  dlv_solo_heroic: {
    name: 'Hai Người Đã Đủ Chật',
    desc: 'Quét sạch một hang sâu bậc Anh Hùng không cùng người chơi nào khác, chỉ bạn và bạn đồng hành của mình.',
  },
  dlv_tumbler_premium: {
    name: 'Tinh Thông Đường Chốt Khóa',
    desc: 'Mở một rương thánh tích trấn phù ở mức cược cao nhất, hoàn hảo ngay trong lần thử duy nhất.',
  },
  dlv_rite_flawless: {
    name: 'Thuộc Làu Từng Chữ',
    desc: 'Hoàn thành Nghi Lễ Thánh Tích Chết Chìm mà không một lần sai sót.',
  },
  dlv_varric_ringers: {
    name: 'Chuông Ngừng Ngân',
    desc: 'Đánh bại Chấp Sự Vandric khi mọi Kẻ Rung Chuông Tang Lễ hắn dựng dậy đều đã bị diệt từ trước.',
  },
  dlv_nhalia_bells: {
    name: 'Kẻ Lặng Chuông',
    desc: 'Đánh bại Sơ Nhalia, Bản Thánh Ca Chết Chìm, mà không một thành viên tổ đội nào bị Chuông Ngân Vang đánh trúng.',
    title: 'Kẻ Lặng Chuông',
  },
  chr_vale_chapter_i: {
    name: 'Biên Niên Sử Thung Lũng, Chương I',
    desc: 'Hoàn thành chương đầu trong biên niên sử của Saul: những việc vặt mở màn ở Đông Khê, nắm rõ địa thế Thung Lũng, và nếm chút hương vị đầu tiên của các nghề nơi đây.',
  },
  chr_vale_chapter_ii: {
    name: 'Biên Niên Sử Thung Lũng, Chương II',
    desc: 'Hoàn thành chương hai trong biên niên sử của Saul: hạ bọn cướp, murloc và sâu bọ hầm mỏ, rồi dũng cảm bước vào Kỳ Trân Các.',
  },
  chr_vale_chapter_iii: {
    name: 'Trọn Bộ Biên Niên Sử Thung Lũng',
    desc: 'Theo trọn câu chuyện của Thung Lũng: Kẻ Gọi Mộ bị lột mặt nạ, Hầm Mộ Rỗng được thanh tẩy, và mọi nỗi kinh hoàng hữu danh của Thung Lũng đều bị hạ gục.',
    title: 'Xứ Thung Lũng',
  },
  chr_vale_gatherer: {
    name: 'Sống Nhờ Đất Mẹ',
    desc: 'Thu hoạch một mạch quặng, một cụm gỗ và một khóm thảo dược tại Thung Lũng Đông Khê.',
  },
  chr_vale_first_cast: {
    name: 'Có Gì Dưới Hồ Gương',
    desc: 'Câu một con cá từ vùng nước của Thung Lũng Đông Khê.',
  },
  chr_vale_packbreaker: { name: 'Kẻ Phá Bầy', desc: 'Hạ 3 Sói Rừng trong vòng 10 giây.' },
  chr_vale_cup_debut: {
    desc: 'Ra sân và chạm bóng trong một trận Cúp Vale tại Sân Heo Nái. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Kẻ Tranh Xô Đồng',
  },
  chr_vale_rares: {
    name: 'Nỗi Kinh Hoàng Thung Lũng',
    desc: 'Hạ năm nỗi kinh hoàng hữu danh của Thung Lũng Đông Khê: Lão Greyjaw, Mogger, Grix Vua Đường Hầm, Đội Trưởng Verlan và Kẻ Buộc Oan Hồn Maldrec.',
  },
  chr_marsh_chapter_i: {
    name: 'Biên Niên Sử Đầm Lầy, Chương I',
    desc: 'Hoàn thành chương đầu trong biên niên sử của Osric Fenn: đáp lời hiệu triệu Cầu Đầm, giữ vững đường đắp cao, và thuộc lòng hình hài đầm lầy.',
  },
  chr_marsh_chapter_ii: {
    name: 'Biên Niên Sử Đầm Lầy, Chương II',
    desc: 'Hoàn thành chương thứ hai trong biên niên sử của Osric Fenn: đốt sạch ổ nhện góa phụ, đưa những kẻ chết chìm về yên nghỉ, kéo được Cá Bố Già lên bờ, và liều mình bước vào Kinh Cầu Chết Chìm.',
  },
  chr_marsh_chapter_iii: {
    name: 'Trọn Bộ Biên Niên Sử Bùn Sâu',
    desc: 'Theo trọn câu chuyện của đầm lầy: doanh trại giáo phái bị đập tan, Fogbinder phải bặt tiếng trong Pháo Đài Chìm, và mọi nỗi kinh hoàng hữu danh của màn sương đều bị hạ gục.',
    title: 'Xứ Bùn Sâu',
  },
  chr_marsh_gatherer: {
    name: 'Lượm Lặt Cầu Đầm',
    desc: 'Thu hoạch một mạch quặng, một cụm gỗ và một khóm thảo dược tại Đầm Lầy Bùn Sâu.',
  },
  chr_marsh_unburst: {
    name: 'Chớ Đứng Trong Bào Tử',
    desc: 'Hạ 8 Quái Phình Đầm Lầy mà không dính đợt nổ Bào Tử Ăn Mòn của chúng.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Chặn Tay Thầy Chữa',
    desc: 'Tại Doanh Trại Triệu Mộ, hạ một Thầy Chữa Gọi Mộ trước bất kỳ tín đồ nào hắn đang chăm sóc.',
  },
  chr_marsh_rares: {
    name: 'Danh Xưng Trong Sương',
    desc: 'Hạ ba nỗi kinh hoàng hữu danh của Đầm Lầy Bùn Sâu: Mirejaw Háu Đói, Sloomtooth Kẻ Chết Chìm và Sơ Nhalia.',
  },
  chr_peaks_chapter_i: {
    name: 'Biên Niên Sử Cao Nguyên, Chương I',
    desc: 'Hoàn thành chương đầu trong biên niên sử của Zenzie: dọn sạch đường sườn núi, quét rỗng những hang đào, và thuộc từng lối đi mà Vọng Đài Cao canh giữ.',
  },
  chr_peaks_chapter_ii: {
    name: 'Biên Niên Sử Cao Nguyên, Chương II',
    desc: 'Hoàn thành chương thứ hai trong biên niên sử của Zenzie: đập tan Trại Chiến của Drogmar, đọc hiểu cơn bão đang thức giấc, và đứng nơi Hồ Lung Linh tỏa sáng.',
  },
  chr_peaks_chapter_iii: {
    name: 'Trọn Bộ Biên Niên Sử Đỉnh Gai',
    title: 'Xứ Đỉnh Gai',

    desc: 'Theo trọn câu chuyện của ngọn núi: đánh tan Giáo Phái Thệ Long, làm Thánh Điện im tiếng, hạ Đỉnh Núi Thức Giấc và tiêu diệt mọi nỗi kinh hoàng có tên giữa các vách đá.',
  },
  chr_peaks_sparring: {
    name: 'Luyện Đòn Trên Tường',
    desc: 'Gây tổng cộng 1.000 sát thương lên một hình nộm tập luyện.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Nước Lạnh, Ánh Sáng Còn Lạnh Hơn',
    desc: 'Câu một con cá từ Hồ Lung Linh.',
  },
  chr_peaks_moongate: {
    name: 'Qua Cánh Cổng Giá Lạnh',
    desc: 'Bước qua nguyệt môn bên bờ Hồ Lung Linh.',
  },
  chr_peaks_waking_witness: {
    name: 'Ngọn Núi Biết Đi',
    desc: 'Tận mắt nhìn thấy Thunzharr, Đỉnh Núi Thức Giấc khi hắn sải bước trên núi.',
  },
  chr_peaks_rares: {
    name: 'Những Cái Tên Khắc Vào Vách Đá',
    desc: 'Hạ bốn nỗi kinh hoàng hữu danh của Cao Nguyên Đỉnh Gai: Quản Đốc Mạch Sắt, Brutok Nghiền Sọ, Voskar Cánh Tàn Lửa và Lãnh Chúa Tủy Varkas.',
  },
  col_discovery_25: {
    name: 'Chuột Gom Đồ',
    desc: 'Khám phá 25 món đồ khác nhau (mỗi món được tính vào lần đầu tiên nó về tay bạn).',
  },
  col_discovery_75: { name: 'Chim Ác Là', desc: 'Khám phá 75 món đồ khác nhau.' },
  col_discovery_150: {
    name: 'Tủ Kỳ Trân',
    desc: 'Khám phá 150 món đồ khác nhau.',
    title: 'Người Giữ Kỳ Trân',
  },
  col_discovery_250: { name: 'Đại Danh Mục', desc: 'Khám phá 250 món đồ khác nhau.' },
  col_first_rare: {
    name: 'Chút Gì Xanh Biếc',
    desc: 'Sở hữu món đồ phẩm chất hiếm đầu tiên của bạn.',
  },
  col_first_epic: {
    name: 'Sinh Ra Trong Sắc Tía',
    desc: 'Sở hữu món đồ phẩm chất sử thi đầu tiên của bạn.',
  },
  col_first_legendary: {
    name: 'Số Đỏ Màu Cam',
    desc: 'Sở hữu món đồ phẩm chất huyền thoại đầu tiên của bạn.',
  },
  col_set_vale_arcanist: {
    name: 'Vương Phục Bí Thuật Sư Thung Lũng',
    desc: 'Khám phá đủ mọi món của bộ Vương Phục Bí Thuật Sư Thung Lũng.',
  },
  col_set_boundstone_vanguard: {
    name: 'Tiên Phong Đá Trói',
    desc: 'Khám phá đủ mọi món của bộ Tiên Phong Đá Trói.',
  },
  col_set_greyjaw_stalker: {
    name: 'Bộ Đồ Kẻ Rình Greyjaw',
    desc: 'Khám phá đủ mọi món của Bộ Đồ Kẻ Rình Greyjaw.',
  },
  col_set_deathlord: {
    name: 'Chiến Giáp Barrowlord',
    desc: 'Khám phá đủ mọi món của bộ Chiến Giáp Barrowlord.',
  },
  col_set_wyrmshadow: {
    name: 'Lễ Phục Nightfang',
    desc: 'Khám phá đủ mọi món của bộ Lễ Phục Nightfang.',
  },
  col_set_necromancers: {
    name: 'Y Phục Mournweave',
    desc: 'Khám phá đủ mọi món của bộ Y Phục Mournweave.',
  },
  col_set_crownforged: {
    name: 'Vương Phục Bonewrought',
    desc: 'Khám phá đủ mọi món của bộ Vương Phục Bonewrought.',
  },
  col_set_nighttalon: { name: 'Bộ Da Direfang', desc: 'Khám phá đủ mọi món của Bộ Da Direfang.' },
  col_set_soulflame: {
    name: 'Vương Phục Wraithfire',
    desc: 'Khám phá đủ mọi món của bộ Vương Phục Wraithfire.',
  },
  col_set_stormcallers: {
    name: 'Lễ Phục Galecall',
    desc: 'Khám phá đủ mọi món của bộ Lễ Phục Galecall.',
  },
  col_seven_regalia: {
    name: 'Tủ Áo Bảy Bộ',
    desc: 'Khám phá đủ mọi món của cả bảy dòng giáp sử thi.',
    title: 'Lộng Lẫy',
  },
  col_true_colors: {
    name: 'Bản Sắc Riêng',
    desc: 'Ra trận với một diện mạo khác với diện mạo mặc định của lớp nhân vật bạn.',
  },
  col_all_slots: {
    name: 'Mười Một Phân Vẹn Mười Một',
    desc: 'Trang bị đồ ở cả mười một ô trang bị cùng một lúc.',
  },
  col_quartermaster_buyout: {
    name: 'Khách Quen Hạng Nhất',
    desc: 'Khám phá đủ cả mười món trang bị của Quân Nhu Trưởng Vex.',
  },
  col_glimmerfin: {
    name: 'Tia Hy Vọng Lấp Lánh',
    desc: 'Câu được một Cá Koi Ánh Nắng.',
  },
  col_full_creel: {
    name: 'Giỏ Cá Đầy Ắp',
    desc: 'Khám phá đủ sáu loại cá thường từ vùng nước của Thung Lũng, Đầm Lầy và Cao Nguyên.',
  },
  col_junk_drawer: {
    name: 'Ngăn Kéo Đồ Đồng Nát',
    desc: 'Khám phá 10 món đồ phẩm chất kém khác nhau.',
  },
  pvp_arena_first_match: {
    name: 'Cát Trong Đôi Giày',
    desc: 'Đấu một trận xếp hạng tại Đấu Trường Tro Tàn, ở nhánh đấu bất kỳ.',
  },
  pvp_arena_first_win: {
    name: 'Khán Đài Gầm Vang',
    desc: 'Thắng một trận đấu trường xếp hạng ở nhánh đấu bất kỳ.',
  },
  pvp_arena_1v1_1600: {
    name: 'Ứng Viên Đấu Trường',
    desc: 'Đạt 1600 điểm xếp hạng ở nhánh đấu trường 1v1.',
  },
  pvp_arena_1v1_1750: {
    name: 'Kình Địch Đấu Trường',
    desc: 'Đạt 1750 điểm xếp hạng ở nhánh đấu trường 1v1.',
  },
  pvp_arena_1v1_1900: {
    name: 'Giác Đấu Sĩ',
    desc: 'Đạt 1900 điểm xếp hạng ở nhánh đấu trường 1v1.',
    title: 'Giác Đấu Sĩ',
  },
  pvp_arena_2v2_1600: {
    name: 'Song Kiếm Hợp Bích',
    desc: 'Đạt 1600 điểm xếp hạng ở nhánh đấu trường 2v2.',
  },
  pvp_arena_2v2_1750: {
    name: 'Cặp Đôi Đáng Gờm',
    desc: 'Đạt 1750 điểm xếp hạng ở nhánh đấu trường 2v2.',
  },
  pvp_arena_2v2_1900: {
    name: 'Ăn Ý Tuyệt Đối',
    desc: 'Đạt 1900 điểm xếp hạng ở nhánh đấu trường 2v2.',
  },
  pvp_duel_first_win: { name: 'Ra Ngoài Giải Quyết', desc: 'Thắng một trận đấu tay đôi.' },
  pvp_duel_grace: {
    name: 'Bài Học Khiêm Nhường',
    desc: 'Thua một trận đấu tay đôi mà thể diện vẫn gần như nguyên vẹn.',
  },
  pvp_vcup_first_match: {
    desc: 'Chơi trọn một trận Cúp Vale tại Sân Heo Nái, thắng hay thua đều được. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Đôi Giày Chạm Cỏ',
  },
  pvp_vcup_first_win: {
    desc: 'Thắng một trận Cúp Vale xếp hạng. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Chiếc Cúp Đầu Tay',
  },
  pvp_vcup_wins_10: {
    name: 'Cầu Thủ Dạn Dày',
    desc: 'Thắng 10 trận Cúp Vale xếp hạng. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
  },
  pvp_vcup_wins_25: {
    desc: 'Thắng 25 trận Cúp Vale xếp hạng. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Huyền Thoại Bóng Heo Rừng',
    title: 'Huyền Thoại Bóng Heo Rừng',
  },
  pvp_vcup_first_goal: {
    desc: 'Ghi bàn trong một trận Cúp Vale xếp hạng. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Khai Nòng',
  },
  pvp_vcup_hat_trick: {
    desc: 'Ghi ba bàn trong cùng một trận Cúp Vale xếp hạng, ở hạng 3v3 trở lên. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Người Hùng Hat-trick',
  },
  pvp_vcup_golden_goal: {
    desc: 'Ghi bàn thắng vàng quyết định một trận Cúp Vale xếp hạng. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Khoảnh Khắc Vàng',
  },
  pvp_vcup_first_save: {
    desc: 'Thực hiện một pha cản phá với vai trò thủ môn trong trận Cúp Vale xếp hạng ở hạng 3v3 trở lên. Chỉ cú sút đủ nhanh để thử thách khả năng bắt bóng mới được tính; bắt bóng nhẹ không được tính. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Đôi Tay Vững Vàng',
  },
  pvp_vcup_clean_sheet: {
    desc: 'Thắng một trận Cúp Vale xếp hạng với vai trò thủ môn mà không để thủng lưới, ở hạng 3v3 trở lên. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Đừng Hòng Qua Được Ta',
  },
  pvp_vcup_guild_win: {
    desc: 'Thắng một trận Cúp Vale xếp hạng dưới lá cờ bang hội của bạn. Các trận Cúp Vale không còn chơi được, nên thành tích này không thể kiếm mới.',
    name: 'Vì Màu Cờ Sắc Áo',
  },
  pvp_fiesta_first_bout: {
    desc: 'Đấu trọn một trận Fiesta 2v2, thắng hay thua đều được. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
    name: 'Khách Không Mời',
  },
  pvp_fiesta_first_win: {
    name: 'Linh Hồn Của Bữa Tiệc',
    desc: 'Thắng một trận Fiesta 2v2. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
  },
  pvp_fiesta_double: {
    desc: 'Hạ hai đối thủ trong Fiesta trong vòng bốn giây. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
    name: 'Họa Vô Đơn Chí',
  },
  pvp_fiesta_shutdown: {
    desc: 'Hạ một đối thủ Fiesta đang có chuỗi từ ba mạng trở lên. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
    name: 'Kẻ Phá Đám',
  },
  pvp_fiesta_full_build: {
    desc: 'Thắng một trận Fiesta với một cường hóa được khóa từ cả ba đợt. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
    name: 'Chỉnh Tề Dự Tiệc',
  },
  pvp_fiesta_powerups: {
    desc: 'Nhặt mỗi cường hóa vòng đấu trong bốn loại ít nhất một lần: Quỷ Tốc Độ, Người Khổng Lồ, Giày Mặt Trăng và Cuồng Sĩ. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
    name: 'Mỗi Thứ Một Chút',
  },
  pvp_fiesta_five_kills: {
    desc: 'Hạ năm đối thủ trong một trận Fiesta. Các trận Fiesta không còn xuất hiện trong hàng chờ Đấu Trường, nên thành tích này không thể kiếm mới.',
    name: 'Gánh Cả Bữa Tiệc',
  },
  soc_first_party: { name: 'Có Nhau Vẫn Hơn', desc: 'Gia nhập một tổ đội cùng người chơi khác.' },
  soc_full_house: { name: 'Kín Đội Hình', desc: 'Dọn sạch một hầm ngục với tổ đội đủ năm người.' },
  soc_guild_joined: { name: 'Dưới Một Ngọn Cờ', desc: 'Trở thành thành viên của một bang hội.' },
  soc_guild_founded: {
    name: 'Ngòi Bút Khai Hội',
    desc: 'Tự tay sáng lập một bang hội của riêng bạn.',
  },
  soc_first_trade: {
    name: 'Thuận Mua Vừa Bán',
    desc: 'Hoàn tất một giao dịch với người chơi khác.',
  },
  soc_first_sale: {
    name: 'Mở Hàng',
    desc: 'Nhận tiền từ món hàng đầu tiên bạn bán được trên Chợ Thế Giới.',
  },
  soc_steady_custom: {
    name: 'Buôn May Bán Đắt',
    desc: 'Thu về tổng cộng trọn đời 10 vàng từ các món hàng bạn bán trên Chợ Thế Giới.',
  },
  soc_market_magnate: {
    name: 'Trùm Thương Trường',
    desc: 'Thu về tổng cộng trọn đời 100 vàng từ các món hàng bạn bán trên Chợ Thế Giới.',
    title: 'Đại Thương Gia',
  },
  soc_by_ravens_wing: {
    name: 'Theo Cánh Quạ Đen',
    desc: 'Gửi một lá thư qua đường Quạ Thư kèm theo tiền hoặc bưu kiện.',
  },
  soc_room_for_more: {
    name: 'Còn Chỗ Chứa Thêm',
    desc: 'Mua lần mở rộng ngân hàng đầu tiên của bạn.',
  },
  soc_gilded_strongbox: {
    name: 'Két Sắt Mạ Vàng',
    desc: 'Mua hết mọi lần mở rộng ngân hàng mà các thủ quỹ chịu bán cho bạn.',
  },
  soc_meet_bursar: {
    name: 'Niềm Tin Đặt Nơi Fernando',
    desc: 'Đến bái kiến Thủ Quỹ Fernando, người trông coi Két Sắt Mạ Vàng ở Đông Khê.',
  },
  soc_pocket_money: { name: 'Tiền Tiêu Vặt', desc: 'Nhặt được tổng cộng trọn đời 1 vàng tiền xu.' },
  soc_heavy_purse: {
    name: 'Hầu Bao Nặng Trĩu',
    desc: 'Nhặt được tổng cộng trọn đời 10 vàng tiền xu.',
  },
  soc_wyrms_hoard: {
    name: 'Kho Báu Của Rồng',
    desc: 'Nhặt được tổng cộng trọn đời 100 vàng tiền xu.',
  },
  soc_civic_duty: {
    name: 'Nghĩa Vụ Công Dân',
    desc: 'Phân bổ điểm trọng tâm thị trấn đầu tiên của bạn.',
  },
  exp_long_road_north: {
    name: 'Đường Dài Lên Phương Bắc',
    desc: 'Ghé thăm cả ba khu định cư trung tâm: Đông Khê, Cầu Đầm và Vọng Đài Cao.',
  },
  exp_vale_wayfarer: {
    name: 'Lữ Khách Thung Lũng',
    desc: 'Ghé thăm đủ mười một địa danh của Thung Lũng Đông Khê.',
  },
  exp_marsh_wayfarer: {
    name: 'Lữ Khách Đầm Lầy',
    desc: 'Ghé thăm đủ tám địa danh của Đầm Lầy Bùn Sâu.',
  },
  exp_peaks_wayfarer: {
    name: 'Lữ Khách Cao Nguyên',
    desc: 'Ghé thăm đủ mười địa danh của Cao Nguyên Đỉnh Gai.',
  },
  exp_world_traveler: {
    name: 'Kẻ Chu Du Thiên Hạ',
    desc: 'Lập kỳ công lữ khách của cả ba vùng đất.',
    title: 'Lữ Khách',
  },
  exp_something_shiny: {
    name: 'Thứ Gì Đó Lấp Lánh',
    desc: 'Nhặt một vật thể lấp lánh trên mặt đất.',
  },
  exp_first_ore: {
    name: 'Cuốc Chạm Đá',
    desc: 'Thu hoạch mạch quặng đầu tiên của bạn.',
  },
  exp_first_timber: { name: 'Cây Đổ Đấy!', desc: 'Thu hoạch cụm gỗ đầu tiên của bạn.' },
  exp_first_herb: { name: 'Mát Tay', desc: 'Thu hoạch bụi thảo dược đầu tiên của bạn.' },
  feat_era_cap: {
    name: 'Đứa Con Của Kỷ Nguyên Thứ Nhất',
    desc: 'Đã đạt cấp 20 khi Kỷ Nguyên Thứ Nhất vẫn còn hiện hành.',
  },
  feat_book_complete: {
    name: 'Trọn Vẹn Cả Cuốn Sách',
    desc: 'Lập mọi kỳ công trong Sách Kỳ Công.',
  },
  feat_brightwood_relic: {
    name: 'Ký Ức Rừng Sáng',
    desc: 'Giữ một di vật của Rừng Sáng xưa: Áo Da Gai Góc hoặc Vương Miện Quân Vương.',
  },
  hid_saul_footnote: {
    name: 'Cước Chú Trong Sử Sách',
    desc: 'Đã quấy rầy Sử Quan Saul chín lần liền không ngơi nghỉ.',
    title: 'Cước Chú',
  },
  hid_gilded_tour: {
    name: 'Chuyến Tham Quan Mạ Vàng',
    desc: 'Đã giao dịch với cả ba chi nhánh của Két Sắt Mạ Vàng.',
  },
  hid_fall_death: {
    name: 'Trọng Lực Luôn Thắng',
    desc: 'Đã bỏ mạng vì một cuộc chuyện trò quá dài với mặt đất.',
  },
  hid_keepers_toll_twice: {
    name: 'Người Canh Giữ Thu Phí Hai Lần',
    desc: 'Đã bỏ mạng khi Cái Giá Của Người Canh Giữ vẫn còn đè nặng lên bạn.',
  },
  hid_roll_hundred: {
    name: 'Trăm Điểm Tròn Trĩnh',
    desc: 'Đã đổ ra đúng 100 hoàn hảo với một lệnh /roll thường.',
  },
  hid_yumi_cheer: {
    name: 'Người Hâm Mộ Cuồng Nhiệt Nhất Của Yumi',
    desc: 'Đã cổ vũ cho Yumi ở nơi cô nàng nghe thấy bạn, ngay giữa trận đấu.',
  },
  hid_bountiful_coffer: {
    name: 'Chiếc Rương Tím',
    desc: 'Đã cạy mở một Rương Hậu Hĩnh trước khi nó kịp kẹt khóa.',
  },
  hid_companion_save: {
    name: 'Có Cô Ấy Ở Đây',
    desc: 'Người bạn đồng hành hang sâu của bạn đã kéo một đồng đội gục ngã đứng dậy trở lại.',
  },
  hid_codfather: {
    name: 'Gia Nhập Gia Đình',
    desc: 'Đã lôi được Cá Bố Già lên khỏi Vũng Cạn Đầm Sâu.',
  },
  prog_crown_below: {
    name: 'Vương Miện Dưới Lòng Đất',
    desc: 'Lần theo vương miện từ bãi xương bất an đến lăng mộ của Vua Nythraxis và theo nhiệm vụ Hồi Kết Của Tai Họa đến tận cùng.',
  },
  prog_mere_at_rest: {
    name: 'Mặt Hồ Yên Nghỉ',
    desc: 'Theo cuộc canh giữ của Ondrel Vane đến hồi kết: dàn hợp ca câm lặng, Cuộn Nhợt bị hạ, và Nguyệt Chết Chìm được yên nghỉ.',
  },
  prog_callused_hands: {
    name: 'Đôi Tay Chai Sạn',
    desc: 'Hoàn thành nhiệm vụ Một Nghề Cho Mỗi Bàn Tay và kiếm vết chai đầu tiên trong các nghề của Đông Khê.',
  },
  prog_tools_of_the_trade: {
    name: 'Dụng Cụ Nhà Nghề',
    desc: 'Hoàn thành một lượt chế tác tại trạm chế tác.',
  },
  dgn_nythraxis_crypt: {
    name: 'Điều Hầm Mộ Cất Giữ',
    desc: 'Dấn thân vào Hầm Mộ Hoang Phế và thu hồi cả hai nửa đá khóa cùng cuốn nhật ký cổ xưa từ những kẻ canh giữ nơi ấy.',
  },
  chr_marsh_first_cast: {
    name: 'Lươn Trong Lau Sậy',
    desc: 'Câu một con cá từ vùng nước của Đầm Lầy Bùn Sâu.',
  },
  prog_guildsworn: {
    name: 'Thề Nguyện Thủ Công',
    desc: 'Gắn kết bản thân với một đôi kiểu mẫu và dấn thân vào các nghề của nó một cách thực sự.',
    title: 'Thề Nguyện Thủ Công',
  },
  prog_masterwright: {
    name: 'Thợ Đại Tài',
    desc: 'Chế tạo kiệt tác đầu tiên của bạn, một tác phẩm tinh xảo đến mức cả khu vực đều nghe danh.',
    title: 'Thợ Đại Tài',
  },
  prog_fishing_100: {
    name: 'Lão Muối',
    desc: 'Đạt 100 điểm thành thạo Câu Cá.',
  },
  prog_master_angler: {
    name: 'Ngư Sư Thành Thạo',
    desc: 'Đạt 200 điểm thành thạo Câu Cá, đỉnh cao tuyệt đối của nghệ thuật câu cá.',
    title: 'Ngư Sư Thành Thạo',
  },
  prog_engineering_50: {
    name: 'Bánh Răng và Lò Xo',
    desc: 'Đạt 50 điểm kỹ năng Cơ Khí.',
  },
  prog_alchemy_50: {
    name: 'Những Pha Chế Kỳ Lạ',
    desc: 'Đạt 50 điểm kỹ năng Giả Kim.',
  },
  prog_cooking_50: {
    name: 'Đầu Bếp Có Kinh Nghiệm',
    desc: 'Đạt 50 điểm kỹ năng Nấu Ăn.',
  },
  prog_leatherworking_50: {
    name: 'Nghề Thợ Thuộc Da',
    desc: 'Đạt 50 điểm kỹ năng Thuộc Da.',
  },
  prog_tailoring_50: {
    name: 'Đường May Đẹp',
    desc: 'Đạt 50 điểm kỹ năng May Vá.',
  },
  prog_enchanting_50: {
    name: 'Ánh Huyền Thuật Đầu Tiên',
    desc: 'Đạt 50 điểm kỹ năng Pháp Khắc.',
  },
  prog_weaponcrafting_50: {
    name: 'Lưỡi và Tôi Luyện',
    desc: 'Đạt 50 điểm kỹ năng Rèn Vũ Khí.',
  },
  prog_armorcrafting_50: {
    name: 'Búa và Giáp Tấm',
    desc: 'Đạt 50 điểm kỹ năng Rèn Giáp.',
  },
  prog_grandmaster_engineering: {
    name: 'Đại Sư Cơ Khí',
    desc: 'Đạt 125 điểm kỹ năng Cơ Khí, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Cơ Khí',
  },
  prog_grandmaster_alchemy: {
    name: 'Đại Sư Giả Kim',
    desc: 'Đạt 125 điểm kỹ năng Giả Kim, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Giả Kim',
  },
  prog_grandmaster_cooking: {
    name: 'Đại Sư Nấu Ăn',
    desc: 'Đạt 125 điểm kỹ năng Nấu Ăn, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Nấu Ăn',
  },
  prog_grandmaster_leatherworking: {
    name: 'Đại Sư Thuộc Da',
    desc: 'Đạt 125 điểm kỹ năng Thuộc Da, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Thuộc Da',
  },
  prog_grandmaster_tailoring: {
    name: 'Đại Sư May Vá',
    desc: 'Đạt 125 điểm kỹ năng May Vá, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư May Vá',
  },
  prog_grandmaster_enchanting: {
    name: 'Đại Sư Pháp Khắc',
    desc: 'Đạt 125 điểm kỹ năng Pháp Khắc, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Pháp Khắc',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Đại Sư Rèn Vũ Khí',
    desc: 'Đạt 125 điểm kỹ năng Rèn Vũ Khí, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Rèn Vũ Khí',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Đại Sư Rèn Giáp',
    desc: 'Đạt 125 điểm kỹ năng Rèn Giáp, đỉnh cao tuyệt đối của nghề.',
    title: 'Đại Sư Rèn Giáp',
  },
  col_pristine_vein: {
    name: 'Mạch Quặng Nguyên Sơ',
    desc: 'Phá vỡ một mạch quặng nguyên sơ và để cả khu vực nghe tin về điều đó.',
  },
  col_ancient_heartwood: {
    name: 'Lõi Gỗ Cổ Đại',
    desc: 'Khai thác một đoạn lõi gỗ cổ đại từ một bãi cây đã đổ xuống.',
  },
  col_moonlit_bloom: {
    name: 'Hoa Nở Dưới Ánh Trăng',
    desc: 'Thu hái một bông hoa nở dưới ánh trăng đúng vào khoảnh khắc nó bung cánh.',
  },
  col_perfect_specimen: {
    name: 'Mẫu Vật Hoàn Hảo',
    desc: 'Lấy ra một mẫu vật hoàn hảo từ xác thú vừa thu hoạch, không một vết xước hay tỳ vết.',
  },
  soc_first_salvage: {
    name: 'Không Bỏ Phí Thứ Gì',
    desc: 'Tháo dỡ một món trang bị thành nguyên liệu thô.',
  },
  soc_salvage_50: {
    name: 'Bãi Phế Liệu',
    desc: 'Tháo dỡ 50 món trang bị thành nguyên liệu thô.',
  },
  dgn_wildheart_basin: {
    name: 'Lòng Chảo Phản Đòn',
    desc: 'Đánh bại Zulgar, Tiếng Nói Của Vùng Trũng, trong Lòng Chảo Trái Tim Hoang Dã.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Anh Hùng: Lòng Chảo Trái Tim Hoang Dã',
    desc: 'Đánh bại Zulgar, Tiếng Nói Của Vùng Trũng, trong Lòng Chảo Trái Tim Hoang Dã ở độ khó Anh Hùng.',
  },
  chr_peaks_gatherer: {
    name: 'Mùa Gặt Chốn Non Cao',
    desc: 'Thu hoạch một mạch quặng, một cụm gỗ và một khóm thảo dược tại Cao Nguyên Đỉnh Gai.',
  },
  chr_marsh_rares_ii: {
    name: 'Kẻ Phàm Ăn, Được Ghi Sổ',
    desc: 'Hạ Grubjaw Phàm Ăn, nỗi kinh hoàng hữu danh thứ tư của Đầm Lầy Bùn Sâu bị bỏ sót trong lần điểm danh đầu tiên.',
  },
  chr_peaks_rares_ii: {
    name: 'Thêm Những Cái Tên Khắc Vào Vách Đá',
    desc: 'Hạ Cragmaw Già và Lãnh Chúa Mảnh Vỡ Kazzix, thêm hai nỗi kinh hoàng hữu danh của Cao Nguyên Đỉnh Gai bị bỏ sót trong lần điểm danh đầu tiên.',
  },
  chr_gleamstag: {
    name: 'Huyền Thoại Không Bao Giờ Ra Tay Trước',
    desc: 'Hạ Hươu Lấp Lánh, một tinh anh hiếm gặp và nhút nhát, chỉ tấn công khi bị dồn vào đường cùng.',
  },
  chr_hollow_rares: {
    name: 'Bầy Đàn Ghi Nhớ',
    desc: 'Hạ Marrowshell Già và Aurelhorn, Kẻ Đầu Đàn, hai trùm hiếm lang thang của Thung Lũng Sương Phủ.',
  },
  chr_willowfen_gatherer: {
    name: 'Lộc Trời Đầm Liễu',
    desc: 'Thu hoạch một mạch quặng, một cụm gỗ và một khóm thảo dược tại Đầm Liễu.',
  },
  chr_willowfen_first_cast: {
    name: 'Gợn Sóng Nơi Lilymoors',
    desc: 'Câu một con cá từ vùng nước của Đầm Liễu.',
  },
  chr_galecrest_gatherer: {
    name: 'Mùa Gặt Trên Mũi Đất',
    desc: 'Thu hoạch một mạch quặng, một cụm gỗ và một khóm thảo dược tại Đỉnh Gió Lộng.',
  },
  chr_galecrest_first_cast: {
    name: 'Buông Câu Xuống Hồ Gương',
    desc: 'Câu một con cá từ vùng nước của Đỉnh Gió Lộng.',
  },
  chr_farshore_gatherer: {
    name: 'Lương Thảo Hải Đảo',
    desc: 'Thu hoạch một mạch quặng, một cụm gỗ và một khóm thảo dược tại Bờ Biển Xa Xôi.',
  },
  chr_farshore_first_cast: {
    name: 'Điều Lũ Mòng Biển Biết',
    desc: 'Câu một con cá từ vùng nước của Bờ Biển Xa Xôi.',
  },
  prog_engineering_rare: {
    name: 'Cơ Khí Chính Xác',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong Cơ Khí.',
  },
  prog_alchemy_rare: {
    name: 'Rượu Vang Quý Hiếm',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong Giả Kim.',
  },
  prog_cooking_rare: {
    name: 'Món Ăn Đáng Nhớ',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong Nấu Ăn.',
  },
  prog_leatherworking_rare: {
    name: 'Thuộc Da Tinh Xảo',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong Thuộc Da.',
  },
  prog_tailoring_rare: {
    name: 'Đường Kim Bậc Thầy',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong May Vá.',
  },
  prog_weaponcrafting_rare: {
    name: 'Tôi Luyện Đến Sáng Bóng',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong Rèn Vũ Khí.',
  },
  prog_armorcrafting_rare: {
    name: 'Mạ Đến Hoàn Hảo',
    desc: 'Chế tạo vật phẩm hiếm đầu tiên trong Rèn Giáp.',
  },
  col_reliquary_rank_2: {
    name: 'Người Giữ Chiến Lợi',
    desc: 'Đạt cấp Quản Thủ 2 trong Kỳ Trân Các (10 kỳ trân độc nhất đã biên mục).',
    title: 'Người Giữ Chiến Lợi',
  },
  col_reliquary_rank_3: {
    name: 'Người Biên Mục',
    desc: 'Đạt cấp Quản Thủ 3 trong Kỳ Trân Các (25 kỳ trân độc nhất đã biên mục).',
    title: 'Người Biên Mục',
  },
  col_reliquary_rank_4: {
    name: 'Đại Quản Thủ',
    desc: 'Đạt cấp Quản Thủ 4 trong Kỳ Trân Các (50 kỳ trân độc nhất đã biên mục).',
    title: 'Đại Quản Thủ',
  },
  col_reliquary_rank_5: {
    name: 'Chiến Lợi Vĩnh Hằng',
    desc: 'Đạt cấp Quản Thủ 5 trong Kỳ Trân Các (100 kỳ trân độc nhất đã biên mục).',
  },
  col_reliquary_complete: {
    name: 'Đại Kỳ Trân Các',
    desc: 'Biên mục mọi kỳ trân trong Kỳ Trân Các mà một nhân vật có thể giữ. Về sau mục lục có mở rộng cũng không bao giờ lấy lại điều đó.',
    title: 'Quản Thủ Kho Báu',
  },
  col_reliquary_conquerors: {
    name: 'Kệ Kẻ Chinh Phục',
    desc: 'Biên mục mọi kỳ trân trên kệ Kẻ Chinh Phục của Kỳ Trân Các. Về sau mục lục có mở rộng cũng không bao giờ lấy lại điều đó.',
    title: 'Kẻ Phá Kho Báu',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis Rực Sáng',
    desc: 'Làm rực sáng trang Anh Hùng: Raid Nythraxis của Kỳ Trân Các.',
    title: 'Ánh Sáng Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr Rực Sáng',
    desc: 'Làm rực sáng trang Thunzharr, Đỉnh Núi Thức Giấc của Kỳ Trân Các.',
    title: 'Ánh Sáng Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Thánh Đường Rực Sáng',
    desc: 'Làm rực sáng trang Anh Hùng: Thánh Đường Mộ Long của Kỳ Trân Các.',
    title: 'Ánh Sáng Thánh Đường',
  },
  soc_strongbox_outfitter: {
    name: 'Người Trang Bị Két Sắt',
    desc: 'Mở khóa ô túi ngân hàng đầu tiên của bạn.',
  },
  soc_four_bags_deep: {
    name: 'Trọn Bộ Bốn Túi',
    desc: 'Mở khóa cả bốn ô túi ngân hàng.',
  },
  dgn_ignivar: {
    name: 'Sứ Giả Ngã Xuống',
    desc: 'Đánh bại Ignivar, Sứ Giả Ngọn Lửa Cuối Cùng, tại Lò Luyện Suối Nguồn Cuối Cùng.',
  },
  dgn_ignivar_heroic: {
    name: 'Anh Hùng: Sứ Giả Ngã Xuống',
    desc: 'Đánh bại Ignivar, Sứ Giả Ngọn Lửa Cuối Cùng, ở độ khó Anh Hùng.',
  },
  dgn_varkhul: {
    name: 'Lò Rèn Nguội Lạnh',
    desc: 'Đánh bại Varkhul, Tổ Phụ Lò Rèn của Ngọn Lửa Cuối Cùng, tại Lò Luyện Bên Trong.',
  },
  dgn_varkhul_heroic: {
    name: 'Anh Hùng: Lò Rèn Nguội Lạnh',
    desc: 'Đánh bại Varkhul, Tổ Phụ Lò Rèn của Ngọn Lửa Cuối Cùng, ở độ khó Anh Hùng.',
  },
  dgn_varkhul_flawless: {
    name: 'Không Một Tia Lửa Nào Tắt',
    desc: 'Đánh bại Varkhul, Tổ Phụ Lò Rèn của Ngọn Lửa Cuối Cùng, ở độ khó Anh Hùng mà không một thành viên raid nào tử trận.',
    title: 'Kẻ Bất Thiêu',
  },
  col_set_bramblehide: {
    name: 'Da Gai Của Roots',
    desc: 'Khám phá đủ mọi món của bộ Da Gai Của Roots.',
  },
  prog_jewelcrafting_rare: {
    desc: 'Chế tạo vật phẩm bậc hiếm đầu tiên trong nghề Kim Hoàn.',
    name: 'Đánh Bóng Đến Rực Rỡ',
  },
  prog_jewelcrafting_50: {
    desc: 'Đạt 50 điểm kỹ năng trong nghề Kim Hoàn.',
    name: 'Mặt Cắt Và Hoa Văn',
  },
  prog_grandmaster_jewelcrafting: {
    desc: 'Đạt 125 điểm kỹ năng trong nghề Kim Hoàn, đỉnh cao của nghề.',

    name: 'Đại Sư Chế Tác Trang Sức',
    title: 'Đại Sư Chế Tác Trang Sức',
  },
  prog_inscription_rare: {
    desc: 'Chế tạo vật phẩm bậc hiếm đầu tiên trong nghề Khắc Chữ.',
    name: 'Viết Bằng Mực Tinh Xảo',
  },
  prog_inscription_50: {
    desc: 'Đạt 50 điểm kỹ năng trong nghề Khắc Chữ.',
    name: 'Bút Lông Và Sắc Tố',
  },
  prog_grandmaster_inscription: {
    desc: 'Đạt 125 điểm kỹ năng trong nghề Khắc Chữ, đỉnh cao của nghề.',

    name: 'Đại Sư Minh Văn',
    title: 'Đại Sư Minh Văn',
  },
  col_deepest_cast: {
    desc: 'Có được Cần Câu Clockreel, cây cần duy nhất có thể câu được những mẻ cá sâu nhất.',

    name: 'Cú Quăng Câu Sâu Nhất',
  },
  prog_first_planting: {
    desc: 'Trồng vụ mùa đầu tiên của bạn trong một luống vườn.',
    name: 'Khởi Đầu Từ Hạt Giống',
  },
  chr_vale_first_harvest: {
    desc: 'Thu hoạch vụ mùa tươi tốt đầu tiên từ luống vườn ở Thung Lũng Eastbrook.',

    name: 'Trái Đầu Mùa Của Thung Lũng',
  },
  chr_marsh_first_harvest: {
    desc: 'Thu hoạch vụ mùa tươi tốt đầu tiên từ luống vườn ở Đầm Lầy Mirefen.',

    name: 'Mầm Non Trong Than Bùn',
  },
  chr_peaks_first_harvest: {
    desc: 'Thu hoạch vụ mùa tươi tốt đầu tiên từ luống vườn ở Cao Nguyên Thornpeak.',

    name: 'Vụ Mùa Giữa Vách Đá',
  },
  chr_evergarden_first_harvest: {
    desc: 'Thu hoạch vụ mùa tươi tốt đầu tiên từ luống vườn ở Vườn Vĩnh Hằng.',

    name: 'Mảnh Vườn Chốn Thiên Đường',
  },
  col_golden_harvest: {
    desc: 'Gặt một vụ mùa vàng và để cả khu vực nghe thấy tin này.',
    name: 'Mùa Gặt Vàng',
  },
  prog_farming_100: {
    desc: 'Đạt 100 điểm thành thạo nghề Nông.',
    name: 'Bậc Thầy Thu Hoạch',
    title: 'Bậc Thầy Thu Hoạch',
  },
  col_farm_roster: {
    desc: 'Thu hoạch mọi vụ mùa mà bốn khu vườn trồng được.',
    name: 'Mọi Luống Đều Đầy',
  },
  prog_field_to_feast: {
    desc: 'Nấu một bữa tiệc đỉnh cao mà cả raid có thể cùng ăn.',
    name: 'Từ Đồng Ruộng Đến Yến Tiệc',
  },
  prog_legendmaker: {
    desc: 'Dùng Giấy Chế Tác để nâng một tác phẩm Đã Hoàn Thiện thành huyền thoại và đặt cho nó một cái tên riêng.',

    name: 'Người Tạo Huyền Thoại',
  },
  hid_forgebreaker: {
    desc: 'Tự tay tạo hình Kẻ Phá Lò rồi trở về gặp Maelin với chiếc búa đã hoàn thành.',

    name: 'Suối Nguồn Thoát Xiềng',
  },
  exp_arcane_calligraphy: {
    name: 'Bàn Tay Ổn Định',
    desc: 'Hoàn thành Thư Pháp Bí Thuật ở Thung Lũng Eastbrook.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Viết Trong Ánh Sáng Sao',
    desc: 'Kiếm được xếp hạng Vàng trong Thư Pháp Bí Thuật.',
    title: 'Người Gọi Runes',
  },
  exp_forge_helper: {
    name: 'Búa Giúp Đỡ',
    desc: 'Giúp đỡ Thợ Rèn Mara hoàn thành một chiếc khiên tại Wyrmwatch.',
  },
  exp_last_barricade: {
    name: 'Hàng Rào Cuối Cùng',
    desc: 'Giữ vững lối vào rừng chống lại đoàn quân tử thần.',
  },
  exp_borrowed_face: {
    name: 'Khuôn Mặt Mượn Của Mình',
    desc: 'Phơi bày và đánh bại kẻ ngoại tình trong canh kỵ Fenbridge.',
  },
  exp_windrider_slalom: {
    name: 'Slalom Người Cưỡi Gió',
    desc: 'Hoàn thành cuộc đường dốc máy lượn cơ học qua hẻm núi Galecrest.',
  },
  exp_duskweave_dispatches: {
    name: 'Công Văn Duskweave',
    desc: 'Lấy lại công văn kẻ cướp đường trong khi mặc áo choàng phù phép của Valerie.',
  },
  exp_wisp_maze: {
    name: 'Ánh Sáng Trong Mê Cung',
    desc: 'Lấy lại túi tiền bị đánh cắp và thoát khỏi mê cung Evergarden.',
  },
  prog_rift_watch_trusted: {
    name: 'Được Tin Tưởng Bởi Rìa Nứt',
    desc: 'Đạt được danh tiếng Được Tin Tưởng với Rìa Nứt.',
  },
  prog_church_order_trusted: {
    name: 'Được Tin Tưởng Bởi Tông Đồ Nhà Thờ',
    desc: 'Đạt được danh tiếng Được Tin Tưởng với Tông Đồ Nhà Thờ.',
  },
  prog_automatons_trusted: {
    name: 'Được Tin Tưởng Bởi Tự Động Hóa',
    desc: 'Đạt được danh tiếng Được Tin Tưởng với Tự Động Hóa.',
  },
  prog_rift_watch_champion: {
    name: 'Nhà Vô Địch Của Rìa Nứt',
    desc: 'Đạt được danh tiếng Nhà Vô Địch với Rìa Nứt.',
    title: 'Người Bảo Vệ Rìa Nứt',
  },
  prog_church_order_champion: {
    name: 'Nhà Vô Địch Của Tông Đồ Nhà Thờ',
    desc: 'Đạt được danh tiếng Nhà Vô Địch với Tông Đồ Nhà Thờ.',
    title: 'Người Giữ Bình Minh',
  },
  prog_automatons_champion: {
    name: 'Nhà Vô Địch Của Tự Động Hóa',
    desc: 'Đạt được danh tiếng Nhà Vô Địch với Tự Động Hóa.',
    title: 'Chủ Lò Rèn',
  },
  prog_faction_champion_all: {
    name: 'Nhà Vô Địch Của Mọi Biểu Ngữ',
    desc: 'Đạt được danh tiếng Nhà Vô Địch với Rìa Nứt, Tông Đồ Nhà Thờ và Tự Động Hóa.',
  },
  exp_clue_first_casket: {
    name: 'Kho Bạu Tìm Thấy',
    desc: 'Mở một Rương Kho Bạu khai quật ở cuối cuộc thám hiểm câu đố gợi ý.',
  },
  exp_clue_ten_caskets: {
    name: 'Thợ Săn Kho Bạu',
    desc: 'Mở 10 Rương Kho Bạu khai quật ở cuối những cuộc thám hiểm câu đố gợi ý.',
    title: 'Thợ Săn Kho Bạu',
  },
  exp_harbor_to_harbor: {
    name: 'Cảng Tới Cảng',
    desc: 'Chạy cả hai phà qua lại: Eastbrook đến Moonrest, và Wickharbor đến Wyrmwatch.',
  },
  cmb_coinsack_caught: {
    name: 'Bắt Quả Tang',
    desc: 'Bắt được một Chuột Chạy Túi Tiền trong một Kho Báu Bị Chôn trước khi nó trốn thoát với vàng.',
  },
  exp_wisp_maze_hard: {
    name: 'Sang hon bong toi',
    desc: 'Thu hoi cac tui tien bi danh cap va thoat khoi me cung Evergarden o do kho Hard.',
  },
  prog_titan: {
    name: 'Cự Nhân',
    desc: 'Tích lũy tổng cộng 10.000.000 kinh nghiệm trọn đời.',
    title: 'Cự Nhân',
  },
  pvp_flag_1h: {
    name: 'Táo Bạo',
    desc: 'Duy trì PvP Thế Giới trong 1 giờ thời gian chơi khi còn sống ở thế giới mở hoặc một trận PvP. Thánh địa, phụ bản PvE, cái chết và đăng xuất tạm dừng tiến độ; tắt PvP sẽ đặt lại tiến độ. Danh hiệu đã nhận là vĩnh viễn.',
    title: 'Táo Bạo',
  },
  pvp_flag_3h: {
    name: 'Bất Phục',
    desc: 'Duy trì PvP Thế Giới trong 3 giờ thời gian chơi khi còn sống ở thế giới mở hoặc một trận PvP. Thánh địa, phụ bản PvE, cái chết và đăng xuất tạm dừng tiến độ; tắt PvP sẽ đặt lại tiến độ. Danh hiệu đã nhận là vĩnh viễn.',
    title: 'Bất Phục',
  },
  pvp_flag_6h: {
    name: 'Vô Úy',
    desc: 'Duy trì PvP Thế Giới trong 6 giờ thời gian chơi khi còn sống ở thế giới mở hoặc một trận PvP. Thánh địa, phụ bản PvE, cái chết và đăng xuất tạm dừng tiến độ; tắt PvP sẽ đặt lại tiến độ. Danh hiệu đã nhận là vĩnh viễn.',
    title: 'Vô Úy',
  },
  pvp_flag_24h: {
    name: 'Bất Khuất',
    desc: 'Duy trì PvP Thế Giới trong 24 giờ thời gian chơi khi còn sống ở thế giới mở hoặc một trận PvP. Thánh địa, phụ bản PvE, cái chết và đăng xuất tạm dừng tiến độ; tắt PvP sẽ đặt lại tiến độ. Danh hiệu đã nhận là vĩnh viễn.',
    title: 'Bất Khuất',
  },
  pvp_flag_168h: {
    name: 'Bất Bại',
    desc: 'Duy trì PvP Thế Giới trong 7 ngày thời gian chơi khi còn sống ở thế giới mở hoặc một trận PvP. Thánh địa, phụ bản PvE, cái chết và đăng xuất tạm dừng tiến độ; tắt PvP sẽ đặt lại tiến độ. Danh hiệu đã nhận là vĩnh viễn.',
    title: 'Bất Bại',
  },
  cmb_balgath: {
    name: 'Không Còn Là Đốc Công',
    desc: 'Đưa Đốc Công Bị Chôn về lại mộ của hắn.',
  },
  cmb_balgath_ten: {
    name: 'Gò Mộ Chẳng Giữ Được Gì',
    desc: 'Hạ Đốc Công Bị Chôn mười lần.',
  },
  cmb_point_taken: {
    name: 'Đã Hiểu Mũi Nhọn',
    desc: 'Dập đèn của Đốc Công Rơm ở sân tập của trại tập kết và đánh vào những tấm ván của nó bằng đòn đủ sức.',
  },
  dgn_olen_buttress: {
    name: 'Giữ Vững Tường Thành',
    desc: 'Hạ Hiệp Sĩ Chỉ Huy Olen mà không để Thành Lũy Bật Lại của hắn trúng người chơi thứ hai lần nào.',
  },
  dgn_ossick_moored: {
    name: 'Bến Cảng An Toàn',
    desc: 'Hạ Cai Ngục Ossick mà không ai bị kéo xuống Hố Chết Đuối.',
  },
  dgn_vael_beacon: {
    name: 'Dưới Ánh Hải Đăng',
    desc: 'Hạ Vael Kẻ Trói Sương mà không làm nổ bất kỳ Bóng Sương nào.',
  },
  dgn_turretback: {
    name: 'Lệnh Trục Xuất',
    desc: 'Hạ Thuyền Trưởng Tàu Đắm mà không ai trúng Loạt Pháo Ma.',
  },
  dgn_selthe_pitch: {
    name: 'Mọi Giọng Đều Hòa Điệu',
    desc: 'Hạ Mẫu Ca Selthe khi mọi Đồng Ca đều được ít nhất hai người chia sẻ và không Đơn Ca nào chạm người khác.',
  },
  dgn_colossus_mirror: {
    name: 'Đập Vỡ Kính',
    desc: 'Hạ Cự Tượng Kính Triều khi mọi Ảnh Phản Chiếu đều bị phá trong vòng 15 giây sau khi xuất hiện.',
  },
  dgn_ysolei_high_and_dry: {
    name: 'Cao Và Khô Ráo',
    desc: 'Hạ Ysolei, Hóa Thân Nguyệt Chết Chìm, mà không ai trúng Triều Va Đập của cô ta.',
  },
  dgn_mere_hydra: {
    name: 'Mọi Đầu Đều Gục',
    desc: 'Giết cả ba đầu của Hydra Hồ trong vòng 10 giây tính từ đầu tiên đến đầu cuối.',
  },
  dgn_crypt_knellwyrm: {
    name: 'Không Cháy Một Sợi Tóc',
    desc: 'Hạ Rồng Chuông Tử mà không ai bị đốt bởi Lướt Phun Lửa Thiêu của nó.',
  },
  dgn_turnkey_cage: {
    name: 'Không Lồng Nào Giam Được Ta',
    desc: 'Hạ Kẻ Giữ Chìa Nhà Lao mà không ai bị nghiền trong Lồng Sắt.',
  },
  dgn_beastmaster_apart: {
    name: 'Giữ Ngoài Tầm',
    desc: 'Hạ Thuần Thú Sư Lãnh Chúa Nanh cùng Báo Đốm Lớn của hắn với tổng thời gian Liên Kết Bầy Đàn tồn tại dưới 10 giây.',
  },
  dgn_gorgebloom_clean: {
    name: 'Diệt Cỏ Dại',
    desc: 'Hạ Hoa Hẻm Núi mà không để bất kỳ Chồi Gai nào mọc lên.',
  },
  dgn_zulgar_uncaught: {
    name: 'Chưa Từng Bị Bắt',
    desc: 'Hạ Zulgar, Tiếng Nói Của Vùng Trũng, mà không ai bị Vồ Xé.',
  },
  dgn_great_saurian: {
    name: 'Người Khổng Lồ Gục Ngã',
    desc: 'Hạ Đại Thằn Lằn và Kẻ Gọi Bùa Trên Bành của nó cách nhau không quá 20 giây.',
  },
  dgn_korgath_all_chains: {
    name: 'Kết Thúc Nhân Từ Hơn',
    desc: 'Hạ Korgath Bị Trói khi cả bốn sợi xích của hắn đều đã đứt.',
  },
  dgn_korgath_still_bound: {
    name: 'Khóa Vẫn Giữ Vững',
    desc: 'Hạ Korgath Bị Trói ở độ khó Anh Hùng với ít nhất hai sợi xích của hắn chưa từng bị phá.',
  },
  dgn_velkhar_cold: {
    name: 'Niềm An Ủi Lạnh Lẽo',
    desc: 'Hạ Đại Tử Linh Sư Velkhar mà không để bất kỳ Kẻ Bước Xương Được Hồi Sinh nào trỗi dậy lần hai.',
  },
  dgn_korzul_thin_ice: {
    name: 'Băng Mỏng',
    desc: 'Hạ Korzul Mộ Long khi ít nhất mười hai trong số mười chín mảng băng trên hồ vẫn nguyên vẹn.',
  },
  dgn_sledge_tusker: {
    name: 'Hàng Hóa Lạnh',
    desc: 'Hạ Thú Nanh Kéo Xe mà không ai trúng Giẫm Đạp của nó.',
  },
  dgn_drowned_temple_cantor: {
    name: 'Khổ Ca Cuối',
    desc: 'Hạ Ysolei, Hóa Thân Nguyệt Chết Chìm, với Người Lĩnh Xướng Cuối của Ca Đoàn Nhợt Nhạt bên cạnh.',
    title: 'Nhân Chứng Ca Đoàn',
  },
  dgn_marrow_tidy: {
    name: 'Nghĩa Địa Gọn Gàng',
    desc: 'Hạ Quản Mộ Marrow với mọi Mộ Mở đều được đặt ở rìa Sân Chuông.',
  },
  dgn_lady_nobody_hanging: {
    name: 'Không Ai Bị Bỏ Treo',
    desc: 'Hạ Phu Nhân Lạnh Xương mà không để cô ta làm rơi ai khỏi Vòng Ôm Băng Giá.',
  },
  dgn_ilvane_hush: {
    name: 'Im Nào',
    desc: 'Hạ Người Lĩnh Xướng Ilvane mà không để Khúc Tang Rỗng của cô ta trúng bất kỳ ai.',
  },
  dgn_morthen_candlelight: {
    name: 'Mọi Ngọn Nến Đều Sáng',
    desc: 'Hạ Morthen Kẻ Gọi Mộ sau khi thắp lại cả bốn Nến Tưởng Niệm trong vòng 20 giây kể từ khi Kết Giới Bất An của hắn xuất hiện.',
  },
  dgn_guild_first_contract: {
    name: 'Khế Ước Đã Ký',
    desc: 'Hoàn thành một hợp đồng hầm ngục hằng tuần của Sảnh Đèn Lồng.',
  },
  dgn_guild_ten_contracts: {
    name: 'Khách Quen Bảng Tin',
    desc: 'Hoàn thành 10 hợp đồng hầm ngục hằng tuần của Sảnh Đèn Lồng.',
  },
  dgn_guild_fifty_contracts: {
    name: 'Cựu Binh Hợp Đồng',
    desc: 'Hoàn thành 50 hợp đồng hầm ngục hằng tuần của Sảnh Đèn Lồng.',
  },
  feat_guild_writ_runner: {
    name: 'Người Chạy Khế Ước',
    desc: 'Mua từ Garrick Holt, quân nhu của Sảnh Đèn Lồng, với 6 Ấn Đèn Lồng.',
    title: 'Người Chạy Khế Ước',
  },
  feat_guild_hallsworn: {
    name: 'Người Thề Với Sảnh',
    desc: 'Mua từ Garrick Holt, quân nhu của Sảnh Đèn Lồng, với 14 Ấn Đèn Lồng.',
    title: 'Người Thề Với Sảnh',
  },
  feat_guild_of_lantern_hall: {
    name: 'Người Của Sảnh Đèn Lồng',
    desc: 'Mua từ Garrick Holt, quân nhu của Sảnh Đèn Lồng, với 24 Ấn Đèn Lồng.',
    title: 'Người Của Sảnh Đèn Lồng',
  },
  feat_gourdlight_guise: {
    name: 'Hóa Trang Đèn Bí Ngô',
    desc: 'Sở hữu Đầu Bí Ngô Chạm Khắc lấy từ Lão Rơm Cười ở ruộng bên kia Đồng Cỏ Lợn Lòi trong Đêm Đèn Bí Ngô.',
  },
  feat_old_thatchgrin: {
    name: 'Gốc Rạ Và Tro',
    desc: 'Góp sức hạ Lão Rơm Cười tại ruộng bí bên kia Đồng Cỏ Lợn Lòi trong Đêm Đèn Bí Ngô.',
  },
  feat_title_gourdlit: {
    name: 'Người Mang Ánh Bí Ngô',
    desc: 'Đọc Chứng Thư Ánh Bí Ngô đổi từ Hester Bấc Bí Ngô bằng Kẹo Đèn Bí Ngô trong Đêm Đèn Bí Ngô.',
    title: 'Người Mang Ánh Bí Ngô',
  },
  feat_title_trickster: {
    name: 'Kẻ Tinh Quái',
    desc: 'Đọc Chứng Thư Kẻ Tinh Quái đổi từ Hester Bấc Bí Ngô bằng Kẹo Đèn Bí Ngô trong Đêm Đèn Bí Ngô.',
    title: 'Kẻ Tinh Quái',
  },
  feat_title_hollow_grinned: {
    name: 'Kẻ Cười Rỗng',
    desc: 'Đọc Chứng Thư Nụ Cười Rỗng đổi từ Hester Bấc Bí Ngô bằng Kẹo Đèn Bí Ngô trong Đêm Đèn Bí Ngô.',
    title: 'Kẻ Cười Rỗng',
  },
  feat_pumpkin_hunter: {
    name: 'Thợ Săn Bí Ngô',
    desc: 'Tìm tất cả Bí Ngô Ma Ám ẩn khắp thế giới trong Đêm Đèn Bí Ngô.',
    title: 'Kẻ Rỗng',
  },
  feat_gourdlight_doorsteps: {
    name: 'Mọi Bậc Cửa',
    desc: 'Xin kẹo hoặc ghẹo mọi người dân mở cửa ở Đông Khê, Cầu Đầm và Vọng Đài Cao trong Đêm Đèn Bí Ngô.',
  },
  feat_gourdlight_errands: {
    name: 'Sẵn Sàng Phục Vụ Hester',
    desc: 'Hoàn thành ít nhất một lần mỗi việc vặt luân phiên của Hester Bấc Bí Ngô trong Đêm Đèn Bí Ngô.',
  },
  feat_gourdlight_frights: {
    name: 'Ba Thị Trấn Hoảng Hốt',
    desc: 'Trong việc vặt Hù! của Hester, dọa một người dân ở mỗi nơi: Đông Khê, Cầu Đầm và Vọng Đài Cao.',
  },
  feat_gourdlight_eve_complete: {
    name: 'Đèn Bí Ngô Từ Đầu Đến Cuối',
    desc: 'Hoàn thành toàn bộ Đêm Đèn Bí Ngô: hạ Lão Rơm Cười, tìm tất cả Bí Ngô Ma Ám, làm mọi việc vặt của Hester, gõ mọi cánh cửa và dọa một người dân ở mỗi thị trấn trong ba nơi.',
    title: 'Người Thề Với Bí Ngô',
  },
};
