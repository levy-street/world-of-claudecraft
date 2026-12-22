// Deed name / desc / title locale table for id_ID (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Siap Berpetualang',
    desc: 'Lulus dari Pesisir Pembuktian: selesaikan setiap pelajaran di pulau itu, lalu bunyikan lonceng feri pulang ke Eastbrook.',
  },
  exp_dawnhold_castle: {
    name: 'Pintu Terbuka di Taman',
    desc: 'Kunjungi Kastil Dawnhold dan jelajahi aula tamannya yang bermandikan cahaya.',
  },
  exp_the_last_keep: {
    name: 'Aula yang Sunyi',
    desc: 'Masuklah melalui pintu Benteng Terakhir dan susuri aula-aulanya yang sunyi.',
  },
  pvp_bg_first_capture: {
    name: 'Bendera di Tangan',
    desc: 'Rebut bendera di Medan Thornhollow.',
  },
  pvp_bg_first_win: {
    name: 'Thornhollow Bertahan',
    desc: 'Menangkan pertempuran di Medan Thornhollow.',
  },
  pvp_bg_wins_25: {
    name: 'Penjaga Thornhollow',
    desc: 'Menangkan 25 pertempuran di Medan Thornhollow.',
    title: 'Pembawa Panji',
  },
  pvp_bg_captures_100: {
    name: 'Seratus Bendera',
    desc: 'Rebut 100 bendera di Medan Thornhollow sepanjang kariermu.',
  },
  dgn_rift: {
    name: 'Penjelajah Rift',
    desc: 'Bersihkan Rift dengan mengalahkan bos lantainya.',
  },
  dgn_rift_s_rank: {
    name: 'Penguasa Rift',
    desc: 'Bersihkan Rift peringkat S, tingkat tersulit yang bisa dimunculkan portal Rift.',
  },
  dgn_helper_helper: {
    name: 'Penolong',
    desc: 'Bantu sebuah kelompok mengalahkan bos terakhir dungeon Heroik atau raid sebanyak 10 kali saat kamu sudah memegang kunci jarahan perjalanan itu.',
    title: 'Sang Penolong',
  },
  dgn_helper_assistant: {
    name: 'Asisten',
    desc: 'Bantu sebuah kelompok mengalahkan bos terakhir dungeon Heroik atau raid sebanyak 25 kali saat kamu sudah memegang kunci jarahan perjalanan itu.',
    title: 'Sang Asisten',
  },
  dgn_helper_oathkeeper: {
    name: 'Penjaga Sumpah',
    desc: 'Bantu sebuah kelompok mengalahkan bos terakhir dungeon Heroik atau raid sebanyak 50 kali saat kamu sudah memegang kunci jarahan perjalanan itu.',
    title: 'Sang Penjaga Sumpah',
  },
  dgn_helper_lightbearer: {
    name: 'Pembawa Cahaya',
    desc: 'Bantu sebuah kelompok mengalahkan bos terakhir dungeon Heroik atau raid sebanyak 100 kali saat kamu sudah memegang kunci jarahan perjalanan itu.',
    title: 'Sang Pembawa Cahaya',
  },
  dgn_helper_selfless: {
    name: 'Tanpa Pamrih',
    desc: 'Bantu sebuah kelompok mengalahkan bos terakhir dungeon Heroik atau raid sebanyak 250 kali saat kamu sudah memegang kunci jarahan perjalanan itu.',
    title: 'Sang Tanpa Pamrih',
  },
  dgn_riftforged: {
    name: 'Tempaan Rift',
    desc: 'Tempa Cincin Tempaan Rift pertamamu.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Terikat pada Yang Di Seberang',
    desc: 'Tingkatkan Cincin Tempaan Rift-mu menjadi Cincin Transendensi yang legendaris.',
  },
  dgn_flawless_resonance: {
    name: 'Resonansi Sempurna',
    desc: 'Isi keempat soket Cincin Transendensi dengan permata peringkat SS atau lebih tinggi.',
  },
  dgn_transcendence: {
    name: 'Transendensi',
    desc: 'Isi keempat soket Cincin Transendensi dengan permata peringkat SSS.',
  },
  dgn_master_of_the_rift: {
    name: 'Mahaguru Rift',
    desc: 'Raih Tempaan Rift, Terikat pada Yang Di Seberang, Resonansi Sempurna, dan Transendensi.',
    title: 'Mahaguru Rift',
  },
  pvp_honor_sergeant: {
    name: 'Pemecah Barisan',
    desc: 'Raih 10.000 kehormatan seumur hidupmu. Membelanjakannya tidak akan pernah menghilangkan pangkat ini.',
    title: 'Pemecah Barisan',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Perusak Medan',
    desc: 'Raih 40.000 kehormatan seumur hidupmu, satu musim perang sungguhan di belakangmu.',
    title: 'Perusak Medan',
  },
  pvp_honor_field_marshal: {
    name: 'Bermahkota Perang',
    desc: 'Raih 150.000 kehormatan seumur hidupmu. Langka di realm mana pun, dan memang seharusnya begitu.',
    title: 'Bermahkota Perang',
  },
  chr_drakemaw_broodlord: {
    name: 'Pemusnah Tetasan',
    desc: 'Tumpaskan seekor Penguasa Sarang Drakemaw di tengah telur-telurnya, menembus raungan, tebasan, dan apinya.',
  },
  chr_maw_matriarch: {
    name: 'Langit Membisu',
    desc: 'Tumpaskan Cindraleth Sang Matriark Rahang di sarang kawahnya di atas Drakemaw.',
  },
  chr_frostveil_gatherer: {
    name: 'Panen Teras',
    desc: 'Panen urat bijih, tegakan kayu, dan petak herba di Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Es Pertama di Tarn',
    desc: 'Tangkap ikan dari perairan Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'Panen Amberfall',
    desc: 'Panen urat bijih, tegakan kayu, dan petak herba di Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Tangkapan dari Rawa Besar',
    desc: 'Tangkap ikan dari perairan Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'Panen Bermimpi',
    desc: 'Panen urat bijih, tegakan kayu, dan petak herba di Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    desc: 'Tangkap ikan dari perairan Nightbloom.',

    name: 'Kuncup Malam Pertama',
  },
  chr_wraithwood_gatherer: {
    name: 'Panen di Bawah Kanopi',
    desc: 'Panen urat bijih, tegakan kayu, dan petak herba di Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Lemparan di Teluk Cermin',
    desc: 'Tangkap ikan dari perairan Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Panen di Pantai Palem',
    desc: 'Panen urat bijih, tegakan kayu, dan petak herba di Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Melempar di Laguna Safir',
    desc: 'Tangkap ikan dari perairan Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'Karunia Parterre',
    desc: 'Panen urat bijih, tegakan kayu, dan petak herba di Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Lemparan di Kolam Kelopak',
    desc: 'Tangkap ikan dari perairan Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'Aturan Sendiri',
    desc: 'Menangkan Duel Kartu di hadapan Ahli Kartu.',
  },
  prog_first_steps: {
    name: 'Langkah Pertama',
    desc: 'Capai level 2 dan ayunkan langkah pertamamu di jalan yang masih panjang.',
  },
  prog_finding_your_feet: {
    name: 'Mulai Menapak',
    desc: 'Capai level 5; alam liar sudah terasa sedikit lebih kecil.',
  },
  prog_double_digits: { name: 'Dua Digit', desc: 'Capai level 10 dan buka talentamu.' },
  prog_the_long_middle: { name: 'Jalan Tengah yang Panjang', desc: 'Capai level 15.' },
  prog_level_cap: {
    name: 'Pemandangan dari Puncak',
    desc: 'Capai level 20, batas level tertinggi.',
  },
  prog_well_rested: {
    name: 'Istirahat Cukup',
    desc: 'Beristirahatlah di penginapan hingga kau memperoleh pengalaman istirahat.',
  },
  prog_talented: { name: 'Poin yang Tak Sia-sia', desc: 'Gunakan poin talenta pertamamu.' },
  prog_specialized: {
    name: 'Pernyataan Tekad',
    desc: 'Pilih satu spesialisasi dan pelajari kemampuan khasnya.',
  },
  prog_deep_roots: {
    name: 'Akar yang Dalam',
    desc: 'Gunakan satu poin talenta pada talenta di baris terakhir.',
  },
  prog_full_build: {
    name: 'Enam Lengkap',
    desc: 'Pilih satu opsi pada keenam baris talenta dalam satu build.',
  },
  prog_veteran: {
    name: 'Pejuang Berpengalaman',
    desc: 'Kumpulkan total 250.000 pengalaman sepanjang hayat.',
    title: 'Pejuang Berpengalaman',
  },
  prog_champion: {
    name: 'Juara',
    desc: 'Kumpulkan total 500.000 pengalaman sepanjang hayat.',
    title: 'Juara',
  },
  prog_paragon: {
    name: 'Teladan',
    desc: 'Kumpulkan total 1.000.000 pengalaman sepanjang hayat.',
    title: 'Teladan',
  },
  prog_mythic: {
    name: 'Mistis',
    desc: 'Kumpulkan total 2.500.000 pengalaman sepanjang hayat.',
    title: 'Mistis',
  },
  prog_eternal: {
    name: 'Abadi',
    desc: 'Kumpulkan total 5.000.000 pengalaman sepanjang hayat.',
    title: 'Abadi',
  },
  prog_prestige: {
    name: 'Mulai Lagi dari Awal',
    desc: 'Capai batas level, penuhi bilah pengalaman sekali lagi, dan raih peringkat prestise 1.',
  },
  prog_prestige_5: { name: 'Kebiasaan Lama', desc: 'Capai peringkat prestise 5.' },
  prog_prestige_10: { name: 'Gerak Abadi', desc: 'Capai peringkat prestise 10.' },
  prog_first_harvest: { name: 'Buah Ladang', desc: 'Panen titik pengumpulan pertamamu.' },
  prog_mining_100: { name: 'Bijih dalam Darah', desc: 'Capai 100 kecakapan Penambangan.' },
  prog_logging_100: { name: 'Penebas Inti Kayu', desc: 'Capai 100 kecakapan Penebangan Kayu.' },
  prog_herbalism_100: { name: 'Penguasa Padang Rumput', desc: 'Capai 100 kecakapan Herbalisme.' },
  prog_master_gatherer: {
    name: 'Pengumpul Ulung',
    desc: 'Capai kecakapan 100 dalam tiga kerajinan pengumpulan apa pun.',
  },
  prog_first_craft: { name: 'Buatan Tangan', desc: 'Selesaikan hasil kerajinan sukses pertamamu.' },
  prog_craft_specialist: {
    name: 'Rahasia Dapur',
    desc: 'Capai 75 keahlian pada satu kerajinan mana pun dan buka bonus spesialisasinya.',
  },
  prog_around_the_ring: {
    name: 'Mengitari Lingkaran',
    desc: 'Capai 25 keahlian pada lima kerajinan yang berbeda.',
  },
  cmb_first_blood: { name: 'Darah Pertama', desc: 'Kalahkan musuh pertamamu.' },
  cmb_slayer: { name: 'Pembantai', desc: 'Kalahkan 1.000 musuh.' },
  cmb_legion_of_one: { name: 'Legiun Seorang Diri', desc: 'Kalahkan 10.000 musuh.' },
  cmb_heavy_hitter: { name: 'Pemukul Kelas Berat', desc: 'Timbulkan total 500.000 kerusakan.' },
  cmb_critical_eye: { name: 'Mata Jeli', desc: 'Daratkan 500 serangan kritis.' },
  cmb_giantslayer: {
    name: 'Penumbang Raksasa',
    desc: 'Daratkan pukulan penghabisan pada musuh yang setidaknya lima level di atasmu.',
  },
  cmb_first_fall: {
    name: 'Tepis Debu, Bangkit Lagi',
    desc: 'Mati untuk pertama kalinya; itu terjadi pada yang terbaik sekalipun.',
  },
  dgn_hollow_crypt: {
    name: 'Pendobrak Kripta',
    desc: 'Kalahkan Morthen sang Pemanggil Kubur di Kripta Berongga.',
  },
  dgn_sunken_bastion: {
    name: 'Ikatan Kabut Terurai',
    desc: 'Kalahkan Vael sang Fogbinder di Benteng Karam.',
  },
  dgn_drowned_temple: {
    name: 'Menenggelamkan Sang Bulan',
    desc: 'Kalahkan Ysolei, Awatara Bulan Tenggelam, di Kuil Tenggelam.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'Wyrm di Kedalaman',
    desc: 'Kalahkan Korzul sang Gravewyrm di Sanktum Gravewyrm.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Heroik: Kripta Berongga',
    desc: 'Kalahkan Morthen sang Pemanggil Kubur di Kripta Berongga pada tingkat kesulitan Heroik.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Heroik: Benteng Karam',
    desc: 'Kalahkan Vael sang Fogbinder di Benteng Karam pada tingkat kesulitan Heroik.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Heroik: Kuil Tenggelam',
    desc: 'Kalahkan Ysolei, Awatara Bulan Tenggelam, di Kuil Tenggelam pada tingkat kesulitan Heroik.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Heroik: Sanktum Gravewyrm',
    desc: 'Kalahkan Korzul sang Gravewyrm di Sanktum Gravewyrm pada tingkat kesulitan Heroik.',
  },
  dgn_nythraxis: {
    name: 'Tamatlah Sang Bencana',
    desc: 'Kalahkan Nythraxis, Bencana Thornpeak, di balik pintu kerajaan yang tersegel.',
  },
  dgn_nythraxis_heroic: {
    name: 'Heroik: Tamatlah Sang Bencana',
    desc: 'Kalahkan Nythraxis, Bencana Thornpeak, pada tingkat kesulitan Heroik.',
  },
  dgn_thornpeak_rounds: {
    name: 'Ronda Keliling',
    desc: 'Tuntaskan Kripta Berongga, Benteng Karam, Kuil Tenggelam, dan Sanktum Gravewyrm.',
  },
  dgn_deepward: {
    name: 'Penjaga Kedalaman',
    desc: 'Taklukkan setiap dungeon, raid, dan kedua delve pada tingkat kesulitan Heroik.',
  },
  dgn_mark_circuit: {
    name: 'Sirkuit Penuh',
    desc: 'Dapatkan Tanda Heroik dari keempat dungeon Heroik dalam satu hari yang sama.',
  },
  dgn_boss_clears_50: {
    name: 'Lima Puluh Gerbang Tumbang',
    desc: 'Kalahkan 50 bos pamungkas dungeon.',
  },
  dgn_morthen_flawless: {
    name: 'Tak Sebatang Tulang Patah',
    desc: 'Kalahkan Morthen sang Pemanggil Kubur pada tingkat kesulitan Heroik tanpa satu pun anggota party yang mati.',
  },
  dgn_morthen_trio: {
    name: 'Bertiga Melawan Kubur',
    desc: 'Kalahkan Morthen sang Pemanggil Kubur dengan tiga pemain atau kurang.',
  },
  dgn_olen_arc: {
    name: 'Mengelak dari Sang Penuai',
    desc: 'Kalahkan Komandan Ksatria Olen tanpa Busur Penuai miliknya mengenai siapa pun selain target yang sedang diincarnya.',
  },
  dgn_vael_thralls: {
    name: 'Bukan Budakku',
    desc: 'Kalahkan Vael sang Fogbinder dengan setiap Budak Tenggelam yang dipanggilnya telah tewas lebih dulu.',
  },
  dgn_ysolei_moonspawn: {
    name: 'Tak Satu Anak Bulan Tersisa',
    desc: 'Kalahkan Ysolei dengan setiap Anak Bulan yang dipanggilnya telah tewas lebih dulu.',
  },
  dgn_ysolei_flawless: {
    name: 'Mata yang Kering',
    desc: 'Kalahkan Ysolei, Awatara Bulan Tenggelam, pada tingkat kesulitan Heroik tanpa satu pun anggota party yang mati.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Tetaplah Terkubur',
    desc: 'Kalahkan Nekromancer Agung Velkhar dengan setiap Pejalan Tulang Bangkit dihancurkan sebelum ia tumbang.',
  },
  dgn_korzul_flawless: {
    name: 'Penumbang Wyrm',
    desc: 'Kalahkan Korzul sang Gravewyrm pada tingkat kesulitan Heroik tanpa satu pun anggota party yang mati.',
    title: 'Penumbang Wyrm',
  },
  dgn_sanctum_speed: {
    desc: 'Kalahkan Korzul sang Gravewyrm dalam 15 menit sejak party-mu mengklaim Sanktum Gravewyrm.',

    name: 'Sanktum Kilat',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Tak Bertekuk Lutut pada Raja',
    desc: 'Kalahkan Nythraxis tanpa Pembelah Kubur mengenai siapa pun selain target yang sedang diincarnya.',
  },
  dgn_nythraxis_wardens: {
    name: 'Penjaga Batu Penangkal',
    desc: 'Kalahkan Nythraxis dengan setiap Amukan Nirmaut dipatahkan sebelum sempat menghantam.',
  },
  dgn_nythraxis_deathless: {
    name: 'Tiada yang Lebih Nirmaut',
    desc: 'Kalahkan Nythraxis, Bencana Thornpeak, pada tingkat kesulitan Heroik tanpa satu pun anggota raid yang mati.',
    title: 'sang Nirmaut',
  },
  cmb_thunzharr: {
    name: 'Gunung pun Tumbang',
    desc: 'Tumbangkan Thunzharr, Puncak yang Terjaga, di Stormcrag.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Pemecah Puncak',
    desc: 'Tumbangkan Thunzharr, Puncak yang Terjaga, tanpa mati sejak pukulan pertamamu hingga napas terakhirnya.',
    title: 'Pemecah Puncak',
  },
  cmb_thunzharr_ten: {
    name: 'Kebiasaan Menumbangkan Gunung',
    desc: 'Tumbangkan Thunzharr, Puncak yang Terjaga, sepuluh kali.',
  },
  dlv_reliquary: { name: 'Pelari Reliquary', desc: 'Tuntaskan Reliquary yang Runtuh.' },
  dlv_reliquary_heroic: {
    name: 'Heroik: Reliquary yang Runtuh',
    desc: 'Tuntaskan Reliquary yang Runtuh pada tingkat Heroik.',
  },
  dlv_litany: { name: 'Bungkam Litani', desc: 'Tuntaskan Litani Tenggelam.' },
  dlv_litany_heroic: {
    name: 'Heroik: Litani Tenggelam',
    desc: 'Tuntaskan Litani Tenggelam pada tingkat Heroik.',
  },
  dlv_lore_journal: { name: 'Catatan Pinggir', desc: 'Buka kelima entri jurnal delve.' },
  dlv_companion_max: {
    name: 'Sahabat di Kedalaman',
    desc: 'Naikkan seorang pendamping delve hingga pangkat tertingginya.',
  },
  dlv_companions_both: {
    name: 'Dua Lentera Menyala',
    desc: 'Naikkan kedua pendamping delve, Akolit Tessa dan Edda Reedhand, hingga pangkat tertinggi mereka.',
  },
  dlv_clears_50: { name: 'Lima Puluh Depa', desc: 'Tuntaskan 50 penjelajahan delve.' },
  dlv_solo_heroic: {
    name: 'Berdua Saja Sudah Ramai',
    desc: 'Tuntaskan sebuah delve tingkat Heroik tanpa pemain lain, hanya kau dan pendampingmu.',
  },
  dlv_tumbler_premium: {
    name: 'Jalan Sang Pembuka Kunci, Paripurna',
    desc: 'Buka sebuah peti relikuari bersegel pelindung pada taruhan tertinggi, mulus pada satu-satunya percobaanmu.',
  },
  dlv_rite_flawless: {
    name: 'Hafal Kata demi Kata',
    desc: 'Selesaikan Ritus Relikuari Tenggelam tanpa satu pun kesalahan.',
  },
  dlv_varric_ringers: {
    name: 'Lonceng-Lonceng Terdiam',
    desc: 'Kalahkan Diaken Vandric dengan setiap Pembunyi Lonceng Pemakaman yang ia bangkitkan telah tewas lebih dulu.',
  },
  dlv_nhalia_bells: {
    name: 'Peredam Lonceng',
    desc: 'Kalahkan Suster Nhalia, Sang Kidung Tenggelam, tanpa satu pun anggota party terkena hantaman Lonceng Berdentang.',
    title: 'Peredam Lonceng',
  },
  chr_vale_chapter_i: {
    name: 'Kronik Lembah, Bab I',
    desc: 'Selesaikan bab pertama kronik Saul: tugas-tugas pembuka Eastbrook, seluk-beluk Lembah, dan cicipan pertama kerajinannya.',
  },
  chr_vale_chapter_ii: {
    name: 'Kronik Lembah, Bab II',
    desc: 'Selesaikan bab kedua kronik Saul: tumbangkan bandit, murloc, dan hama tambang, lalu beranikan diri memasuki Relikuari.',
  },
  chr_vale_chapter_iii: {
    name: 'Kronik Sang Lembah',
    desc: 'Tuntaskan seluruh kisah Lembah: kedok sang Pemanggil Kubur terbongkar, Kripta Berongga disucikan, dan setiap teror bernama di Lembah ditumbangkan.',
    title: 'dari Lembah',
  },
  chr_vale_gatherer: {
    name: 'Hidup dari Hasil Bumi',
    desc: 'Panen satu urat bijih, satu tegakan kayu, dan satu petak herba di Lembah Eastbrook.',
  },
  chr_vale_first_cast: {
    name: 'Ada Sesuatu di Danau Cermin',
    desc: 'Pancing seekor ikan dari perairan Lembah Eastbrook.',
  },
  chr_vale_packbreaker: {
    name: 'Pemecah Kawanan',
    desc: 'Bantai 3 Serigala Hutan dalam waktu 10 detik.',
  },
  chr_vale_cup_debut: {
    desc: 'Masuki lapangan dan sentuh bola dalam pertandingan Piala Vale di Sowfield. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Penantang Ember Tembaga',
  },
  chr_vale_rares: {
    name: 'Teror-Teror Lembah',
    desc: 'Bantai lima teror bernama di Lembah Eastbrook: Greyjaw Tua, Mogger, Grix sang Raja Terowongan, Kapten Verlan, dan Pengikat Arwah Maldrec.',
  },
  chr_marsh_chapter_i: {
    name: 'Kronik Rawa, Bab I',
    desc: 'Selesaikan bab pertama kronik Osric Fenn: penuhi panggilan mobilisasi Jembatan Rawa, amankan jalan lintasnya, dan kenali seluk-beluk rawa.',
  },
  chr_marsh_chapter_ii: {
    name: 'Kronik Rawa, Bab II',
    desc: 'Selesaikan bab kedua kronik Osric Fenn: sarang para janda dibakar habis, kaum tenggelam dibaringkan dalam damai, Sang Bapak Kod didaratkan, dan Litani dijajal.',
  },
  chr_marsh_chapter_iii: {
    name: 'Kronik Mirefen',
    desc: 'Tuntaskan seluruh kisah rawa: perkemahan sekte diporak-porandakan, sang Fogbinder dibungkam di Benteng Karam, dan setiap teror bernama di dalam kabut ditumbangkan.',
    title: 'dari Mirefen',
  },
  chr_marsh_gatherer: {
    name: 'Meramban di Jembatan Rawa',
    desc: 'Panen satu urat bijih, satu tegakan kayu, dan satu petak herba di Rawa Mirefen.',
  },
  chr_marsh_unburst: {
    name: 'Jangan Berdiri di Dalam Spora',
    desc: 'Bantai 8 Kembung Rawa tanpa terkena ledakan Spora Kaustik mereka.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Bungkam Sang Penambal',
    desc: 'Di Perkemahan Gravecaller, bantai seorang Penambal Pemanggil Kubur sebelum satu pun kultis yang dirawatnya tumbang.',
  },
  chr_marsh_rares: {
    name: 'Nama-Nama dalam Kabut',
    desc: 'Bantai tiga teror bernama di Rawa Mirefen: Mirejaw sang Rakus, Sloomtooth sang Tenggelam, dan Suster Nhalia.',
  },
  chr_peaks_chapter_i: {
    name: 'Kronik Puncak, Bab I',
    desc: 'Selesaikan bab pertama kronik Zenzie: bersihkan jalan punggung bukit, kosongkan liang-liang, dan kenali setiap jalur yang dijaga Menara Pengawas.',
  },
  chr_peaks_chapter_ii: {
    name: 'Kronik Puncak, Bab II',
    desc: 'Selesaikan bab kedua kronik Zenzie: hancurkan Kemah Perang Drogmar, baca tanda-tanda badai yang terjaga, dan berdirilah di tempat Glimmermere berpendar.',
  },
  chr_peaks_chapter_iii: {
    name: 'Kronik Thornpeak',
    desc: 'Tuntaskan seluruh kisah gunung: Broodsworn dihancurkan, Sanktum dibungkam, sang Puncak yang Terjaga dirobohkan, dan setiap teror bernama di tebing-tebing ditumbangkan.',
    title: 'dari Thornpeak',
  },
  chr_peaks_sparring: {
    name: 'Latihan Tembok',
    desc: 'Berikan total 1.000 kerusakan pada sebuah boneka latihan.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Air Dingin, Cahaya Lebih Dingin',
    desc: 'Pancing seekor ikan dari Glimmermere.',
  },
  chr_peaks_moongate: {
    name: 'Melewati Gerbang Dingin',
    desc: 'Melangkahlah melewati gerbang bulan di tepian Glimmermere.',
  },
  chr_peaks_waking_witness: {
    name: 'Gunung yang Berjalan',
    desc: 'Saksikan Thunzharr, Puncak yang Terjaga, saat ia melangkah di gunung.',
  },
  chr_peaks_rares: {
    name: 'Nama Terpahat di Tebing',
    desc: 'Bantai empat teror bernama di Dataran Tinggi Thornpeak: Mandor Ironvein, Brutok Penghancur Tengkorak, Voskar sang Sayap Bara, dan Tuan Sumsum Varkas.',
  },
  col_discovery_25: {
    name: 'Tukang Timbun',
    desc: 'Temukan 25 barang berbeda (sebuah barang terhitung saat pertama kali masuk ke dalam kepemilikanmu).',
  },
  col_discovery_75: { name: 'Pemburu Kilauan', desc: 'Temukan 75 barang berbeda.' },
  col_discovery_150: {
    name: 'Lemari Keajaiban',
    desc: 'Temukan 150 barang berbeda.',
    title: 'sang Kurator',
  },
  col_discovery_250: { name: 'Katalog Agung', desc: 'Temukan 250 barang berbeda.' },
  col_first_rare: {
    name: 'Sesuatu yang Biru',
    desc: 'Dapatkan barang pertamamu yang berkualitas langka.',
  },
  col_first_epic: {
    name: 'Berdarah Ungu',
    desc: 'Dapatkan barang pertamamu yang berkualitas epik.',
  },
  col_first_legendary: {
    name: 'Rezeki Jingga',
    desc: 'Dapatkan barang pertamamu yang berkualitas legendaris.',
  },
  col_set_vale_arcanist: {
    name: 'Regalia Arkanis Lembah',
    desc: 'Temukan setiap bagian dari Regalia Arkanis Lembah.',
  },
  col_set_boundstone_vanguard: {
    name: 'Garda Depan Batu Terikat',
    desc: 'Temukan setiap bagian dari Garda Depan Batu Terikat.',
  },
  col_set_greyjaw_stalker: {
    name: 'Perlengkapan Pengintai Greyjaw',
    desc: 'Temukan setiap bagian dari Perlengkapan Pengintai Greyjaw.',
  },
  col_set_deathlord: {
    name: 'Perlengkapan Tempur Barrowlord',
    desc: 'Temukan setiap bagian dari Perlengkapan Tempur Barrowlord.',
  },
  col_set_wyrmshadow: {
    name: 'Jubah Nightfang',
    desc: 'Temukan setiap bagian dari Jubah Nightfang.',
  },
  col_set_necromancers: {
    name: 'Busana Mournweave',
    desc: 'Temukan setiap bagian dari Busana Mournweave.',
  },
  col_set_crownforged: {
    name: 'Regalia Bonewrought',
    desc: 'Temukan setiap bagian dari Regalia Bonewrought.',
  },
  col_set_nighttalon: { name: 'Bulu Direfang', desc: 'Temukan setiap bagian dari Bulu Direfang.' },
  col_set_soulflame: {
    name: 'Regalia Wraithfire',
    desc: 'Temukan setiap bagian dari Regalia Wraithfire.',
  },
  col_set_stormcallers: {
    name: 'Jubah Galecall',
    desc: 'Temukan setiap bagian dari Jubah Galecall.',
  },
  col_seven_regalia: {
    name: 'Lemari Busana Tujuh Rupa',
    desc: 'Temukan setiap bagian dari ketujuh keluarga zirah epik.',
    title: 'yang Gemilang',
  },
  col_true_colors: {
    name: 'Warna Sejati',
    desc: 'Turun ke lapangan mengenakan tampilan apa pun selain tampilan bawaan kelasmu.',
  },
  col_all_slots: {
    name: 'Necis Sebelas Slot',
    desc: 'Kenakan barang di kesebelas slot perlengkapan pada saat yang sama.',
  },
  col_quartermaster_buyout: {
    name: 'Pelanggan Kesayangan',
    desc: 'Temukan kesepuluh barang perlengkapan dagangan Kepala Perbekalan Vex.',
  },
  col_glimmerfin: {
    name: 'Kilau Harapan',
    desc: 'Tangkap seekor Koi Kerlip Surya.',
  },
  col_full_creel: {
    name: 'Keranjang Ikan Penuh',
    desc: 'Temukan keenam tangkapan umum dari perairan Lembah, Rawa, dan Dataran Tinggi.',
  },
  col_junk_drawer: {
    name: 'Laci Rongsokan',
    desc: 'Temukan 10 barang berbeda yang berkualitas buruk.',
  },
  pvp_arena_first_match: {
    name: 'Pasir di Sepatu Bot',
    desc: 'Bertarunglah dalam satu pertandingan berperingkat di Koliseum Abu, di divisi mana pun.',
  },
  pvp_arena_first_win: {
    name: 'Gemuruh Penonton',
    desc: 'Menangkan satu pertandingan arena berperingkat di divisi mana pun.',
  },
  pvp_arena_1v1_1600: {
    name: 'Penantang Koliseum',
    desc: 'Capai rating 1600 di divisi arena 1v1.',
  },
  pvp_arena_1v1_1750: { name: 'Rival Koliseum', desc: 'Capai rating 1750 di divisi arena 1v1.' },
  pvp_arena_1v1_1900: {
    name: 'Gladiator Arena',
    desc: 'Capai rating 1900 di divisi arena 1v1.',
    title: 'Gladiator Arena',
  },
  pvp_arena_2v2_1600: { name: 'Kuat Berdua', desc: 'Capai rating 1600 di divisi arena 2v2.' },
  pvp_arena_2v2_1750: { name: 'Duet Maut', desc: 'Capai rating 1750 di divisi arena 2v2.' },
  pvp_arena_2v2_1900: {
    name: 'Kemitraan Sempurna',
    desc: 'Capai rating 1900 di divisi arena 2v2.',
  },
  pvp_duel_first_win: { name: 'Selesaikan di Luar', desc: 'Menangkan sebuah duel.' },
  pvp_duel_grace: {
    name: 'Pelajaran Kerendahan Hati',
    desc: 'Kalah dalam duel dengan martabat yang sebagian besar masih utuh.',
  },
  pvp_vcup_first_match: {
    desc: 'Selesaikan pertandingan Piala Vale penuh di Sowfield, menang atau kalah. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Turun ke Lapangan',
  },
  pvp_vcup_first_win: {
    desc: 'Menangkan pertandingan Piala Vale berperingkat. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Trofi Pertama',
  },
  pvp_vcup_wins_10: {
    desc: 'Menangkan 10 pertandingan Piala Vale berperingkat. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Pebola Babi Hutan Kawakan',
  },
  pvp_vcup_wins_25: {
    desc: 'Menangkan 25 pertandingan Piala Vale berperingkat. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Legenda Bola Babi Hutan',
    title: 'Legenda Bola Babi Hutan',
  },
  pvp_vcup_first_goal: {
    desc: 'Cetak gol dalam pertandingan Piala Vale berperingkat. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Pecah Telur',
  },
  pvp_vcup_hat_trick: {
    desc: 'Cetak tiga gol dalam satu pertandingan Piala Vale berperingkat, di kelompok 3v3 atau lebih besar. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Pahlawan Hat-trick',
  },
  pvp_vcup_golden_goal: {
    desc: 'Cetak gol emas yang menentukan pertandingan Piala Vale berperingkat. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Momen Emas',
  },
  pvp_vcup_first_save: {
    desc: 'Lakukan penyelamatan sebagai penjaga gawang dalam pertandingan Piala Vale berperingkat di kelompok 3v3 atau lebih besar. Hanya tembakan yang cukup cepat untuk menguji peganganmu yang dihitung; tangkapan lembut tidak dihitung. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Tangan Andal',
  },
  pvp_vcup_clean_sheet: {
    desc: 'Menangkan pertandingan Piala Vale berperingkat sebagai penjaga gawang tanpa kebobolan, di kelompok 3v3 atau lebih besar. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Tak Satu Pun Lolos',
  },
  pvp_vcup_guild_win: {
    desc: 'Menangkan pertandingan Piala Vale berperingkat dengan panji guild-mu. Pertandingan Piala Vale tidak lagi dapat dimainkan, jadi ini tidak dapat diperoleh lagi.',
    name: 'Demi Sang Panji',
  },
  pvp_fiesta_first_bout: {
    desc: 'Jalani pertarungan Fiesta 2v2 penuh, menang atau kalah. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
    name: 'Penyusup Pesta',
  },
  pvp_fiesta_first_win: {
    name: 'Bintang Fiesta',
    desc: 'Menangkan pertarungan Fiesta 2v2. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
  },
  pvp_fiesta_double: {
    desc: 'Jatuhkan dua lawan dalam Fiesta dalam waktu empat detik. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
    name: 'Sekali Dayung, Dua Tumbang',
  },
  pvp_fiesta_shutdown: {
    desc: 'Jatuhkan lawan Fiesta yang sedang memiliki rentetan tiga atau lebih. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
    name: 'Perusak Pesta',
  },
  pvp_fiesta_full_build: {
    desc: 'Menangkan pertarungan Fiesta dengan satu penguatan terkunci dari ketiga gelombang. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
    name: 'Berdandan untuk Pesta',
  },
  pvp_fiesta_powerups: {
    desc: 'Ambil keempat peningkat kekuatan cincin setidaknya sekali: Speed Demon, Colossus, Moon Boots, dan Berserker. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
    name: 'Cicipi Semuanya',
  },
  pvp_fiesta_five_kills: {
    desc: 'Jatuhkan lima lawan dalam satu pertarungan Fiesta. Pertarungan Fiesta tidak lagi ditawarkan dalam antrean Arena, jadi ini tidak dapat diperoleh lagi.',
    name: 'Tulang Punggung Pesta',
  },
  soc_first_party: {
    name: 'Lebih Baik Bersama',
    desc: 'Bergabunglah dalam satu party bersama pemain lain.',
  },
  soc_full_house: {
    name: 'Formasi Lengkap',
    desc: 'Taklukkan sebuah dungeon dengan party lengkap berisi lima orang.',
  },
  soc_guild_joined: { name: 'Di Bawah Satu Panji', desc: 'Jadilah anggota sebuah guild.' },
  soc_guild_founded: { name: 'Pena Sang Pendiri', desc: 'Dirikan guild milikmu sendiri.' },
  soc_first_trade: {
    name: 'Pertukaran yang Adil',
    desc: 'Selesaikan satu pertukaran barang dengan pemain lain.',
  },
  soc_first_sale: {
    name: 'Buka Lapak',
    desc: 'Ambil uang hasil penjualan pertamamu di Pasar Dunia.',
  },
  soc_steady_custom: {
    name: 'Pelanggan Tetap',
    desc: 'Kumpulkan total 10 emas seumur hidup dari penjualanmu di Pasar Dunia.',
  },
  soc_market_magnate: {
    name: 'Taipan Pasar',
    desc: 'Kumpulkan total 100 emas seumur hidup dari penjualanmu di Pasar Dunia.',
    title: 'Taipan',
  },
  soc_by_ravens_wing: {
    name: 'Lewat Sayap Gagak',
    desc: 'Kirim sepucuk surat Pos Gagak yang memuat uang atau paket.',
  },
  soc_room_for_more: { name: 'Ruang Tambahan', desc: 'Beli perluasan bank pertamamu.' },
  soc_gilded_strongbox: {
    name: 'Brankas Bersepuh Emas',
    desc: 'Beli setiap perluasan bank yang bersedia dijual para bendahara kepadamu.',
  },
  soc_meet_bursar: {
    name: 'Kepada Fernando Kami Percaya',
    desc: 'Beri hormat kepada Bendahara Fernando, penjaga Brankas Bersepuh Emas di Eastbrook.',
  },
  soc_pocket_money: {
    name: 'Uang Jajan',
    desc: 'Jarah total 1 emas seumur hidup dalam bentuk kepingan uang.',
  },
  soc_heavy_purse: {
    name: 'Pundi-Pundi Berat',
    desc: 'Jarah total 10 emas seumur hidup dalam bentuk kepingan uang.',
  },
  soc_wyrms_hoard: {
    name: 'Timbunan Sang Wyrm',
    desc: 'Jarah total 100 emas seumur hidup dalam bentuk kepingan uang.',
  },
  soc_civic_duty: { name: 'Tugas Warga', desc: 'Alokasikan poin fokus kota pertamamu.' },
  exp_long_road_north: {
    name: 'Jalan Panjang ke Utara',
    desc: 'Kunjungi ketiga permukiman pusat: Eastbrook, Jembatan Rawa, dan Menara Pengawas.',
  },
  exp_vale_wayfarer: {
    name: 'Pengelana Lembah',
    desc: 'Kunjungi kesebelas tempat bernama di Lembah Eastbrook.',
  },
  exp_marsh_wayfarer: {
    name: 'Pengelana Rawa',
    desc: 'Kunjungi kedelapan tempat bernama di Rawa Mirefen.',
  },
  exp_peaks_wayfarer: {
    name: 'Pengelana Dataran Tinggi',
    desc: 'Kunjungi kesepuluh tempat bernama di Dataran Tinggi Thornpeak.',
  },
  exp_world_traveler: {
    name: 'Penjelajah Dunia',
    desc: 'Raih jasa pengelana dari ketiga zona.',
    title: 'Sang Pengelana',
  },
  exp_something_shiny: {
    name: 'Sesuatu yang Berkilau',
    desc: 'Pungut sebuah benda berkilauan dari tanah.',
  },
  exp_first_ore: {
    name: 'Beliung Menemui Batu',
    desc: 'Panen titik bijih pertamamu.',
  },
  exp_first_timber: { name: 'Awas, Tumbang!', desc: 'Panen titik kayu pertamamu.' },
  exp_first_herb: { name: 'Tangan Dingin', desc: 'Panen titik herba pertamamu.' },
  feat_era_cap: {
    name: 'Anak Era Pertama',
    desc: 'Mencapai level 20 selagi Era Pertama masih berjalan.',
  },
  feat_book_complete: { name: 'Seisi Kitab', desc: 'Raih setiap jasa dalam Kitab Jasa.' },
  feat_brightwood_relic: {
    name: 'Mengenang Brightwood',
    desc: 'Simpan sebuah relik dari Brightwood lama: Jaket Kulit Berduri atau Mahkota Sang Raja.',
  },
  hid_saul_footnote: {
    name: 'Catatan Kaki Sejarah',
    desc: 'Mengusik Saul sang Juru Kronik sembilan kali tanpa jeda.',
    title: 'Sang Catatan Kaki',
  },
  hid_gilded_tour: {
    name: 'Tur Bersepuh Emas',
    desc: 'Bertransaksi dengan ketiga cabang Brankas Bersepuh Emas.',
  },
  hid_fall_death: {
    name: 'Gravitasi Selalu Menang',
    desc: 'Mati akibat percakapan panjang dengan tanah.',
  },
  hid_keepers_toll_twice: {
    name: 'Sang Penjaga Menagih Dua Kali',
    desc: 'Mati selagi Upeti Sang Penjaga masih membebanimu.',
  },
  hid_roll_hundred: {
    name: 'Seratus Sempurna',
    desc: 'Melempar angka 100 sempurna pada /roll biasa.',
  },
  hid_yumi_cheer: {
    name: 'Penggemar Berat Yumi',
    desc: 'Bersorak untuk Yumi di tempat yang bisa ia dengar, di tengah laga.',
  },
  hid_bountiful_coffer: {
    name: 'Peti Ungu',
    desc: 'Membobol sebuah Peti Melimpah sebelum peti itu sempat macet.',
  },
  hid_companion_save: {
    name: 'Tidak Selama Ia Berjaga',
    desc: 'Pendamping delve-mu menarik rekan party yang tumbang hingga berdiri kembali.',
  },
  hid_codfather: {
    name: 'Masuk ke Dalam Keluarga',
    desc: 'Menyeret Sang Bapak Kod keluar dari Perairan Dangkal Deepfen.',
  },
  prog_crown_below: {
    name: 'Mahkota di Kedalaman',
    desc: 'Ikuti jejak sang mahkota dari padang tulang yang gelisah hingga ke makam Raja Nythraxis dan tuntaskan Akhir Sang Bencana.',
  },
  prog_mere_at_rest: {
    name: 'Danau yang Tenteram',
    desc: 'Tuntaskan penjagaan Ondrel Vane hingga akhir: paduan suara dibungkam, sang Lingkar Pucat ditumbangkan, dan Bulan Tenggelam diistirahatkan.',
  },
  prog_callused_hands: {
    name: 'Tangan Kapalan',
    desc: 'Selesaikan Kerja untuk Setiap Tangan dan dapatkan kapalan pertamamu dalam aneka pertukangan Eastbrook.',
  },
  prog_tools_of_the_trade: {
    name: 'Perkakas Sang Tukang',
    desc: 'Selesaikan proses pembuatan di stasiun kerajinan.',
  },
  dgn_nythraxis_crypt: {
    name: 'Yang Disimpan Kripta',
    desc: 'Beranikan diri memasuki Kripta Terbengkalai dan dapatkan kembali kedua belahan batu kunci serta buku harian kuno dari para penjaganya.',
  },
  chr_marsh_first_cast: {
    name: 'Belut di Sela Buluh',
    desc: 'Pancing seekor ikan dari perairan Rawa Mirefen.',
  },
  prog_guildsworn: {
    name: 'Tersumpah Karya',
    desc: 'Selaraskan dirimu pada sepasang arketipe dan tekuni perdagangan-perdagangannya dengan sungguh-sungguh.',
    title: 'Tersumpah Karya',
  },
  prog_masterwright: {
    name: 'Pandai Karya',
    desc: 'Ciptakan karya besarmu yang pertama, sebuah karya sedemikian indah hingga seluruh zona mendengarnya.',
    title: 'Pandai Karya',
  },
  prog_fishing_100: {
    name: 'Garam Tua',
    desc: 'Capai 100 kecakapan Memancing.',
  },
  prog_master_angler: {
    name: 'Pemancing Mahir',
    desc: 'Capai 200 kecakapan Memancing, puncak tertinggi seni memancing.',
    title: 'Pemancing Mahir',
  },
  prog_engineering_50: {
    name: 'Roda Gigi dan Per',
    desc: 'Capai 50 keahlian Rekayasa.',
  },
  prog_alchemy_50: {
    name: 'Ramuan Aneh',
    desc: 'Capai 50 keahlian Alkimia.',
  },
  prog_cooking_50: {
    name: 'Koki Berpengalaman',
    desc: 'Capai 50 keahlian Memasak.',
  },
  prog_leatherworking_50: {
    name: 'Perdagangan Penyamak',
    desc: 'Capai 50 keahlian Pengolahan Kulit.',
  },
  prog_tailoring_50: {
    name: 'Jahitan Halus',
    desc: 'Capai 50 keahlian Menjahit.',
  },
  prog_enchanting_50: {
    name: 'Sekilas Arkana',
    desc: 'Capai 50 keahlian Pemantraan.',
  },
  prog_weaponcrafting_50: {
    name: 'Bilah dan Tempa',
    desc: 'Capai 50 keahlian Penempaan Senjata.',
  },
  prog_armorcrafting_50: {
    name: 'Palu dan Pelat',
    desc: 'Capai 50 keahlian Penempaan Zirah.',
  },
  prog_grandmaster_engineering: {
    name: 'Rekayasa Mahaguru',
    desc: 'Capai 125 keahlian Rekayasa, puncak tertinggi kerajinan ini.',
    title: 'Rekayasa Mahaguru',
  },
  prog_grandmaster_alchemy: {
    name: 'Alkimia Mahaguru',
    desc: 'Capai 125 keahlian Alkimia, puncak tertinggi kerajinan ini.',
    title: 'Alkimia Mahaguru',
  },
  prog_grandmaster_cooking: {
    name: 'Memasak Mahaguru',
    desc: 'Capai 125 keahlian Memasak, puncak tertinggi kerajinan ini.',
    title: 'Memasak Mahaguru',
  },
  prog_grandmaster_leatherworking: {
    name: 'Pengolahan Kulit Mahaguru',
    desc: 'Capai 125 keahlian Pengolahan Kulit, puncak tertinggi kerajinan ini.',
    title: 'Pengolahan Kulit Mahaguru',
  },
  prog_grandmaster_tailoring: {
    name: 'Menjahit Mahaguru',
    desc: 'Capai 125 keahlian Menjahit, puncak tertinggi kerajinan ini.',
    title: 'Menjahit Mahaguru',
  },
  prog_grandmaster_enchanting: {
    name: 'Pemantraan Mahaguru',
    desc: 'Capai 125 keahlian Pemantraan, puncak tertinggi kerajinan ini.',
    title: 'Pemantraan Mahaguru',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Penempaan Senjata Mahaguru',
    desc: 'Capai 125 keahlian Penempaan Senjata, puncak tertinggi kerajinan ini.',
    title: 'Penempaan Senjata Mahaguru',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Penempaan Zirah Mahaguru',
    desc: 'Capai 125 keahlian Penempaan Zirah, puncak tertinggi kerajinan ini.',
    title: 'Penempaan Zirah Mahaguru',
  },
  col_pristine_vein: {
    name: 'Urat Murni',
    desc: 'Pecahkan sebuah urat murni dan biarkan seluruh zona mendengarnya.',
  },
  col_ancient_heartwood: {
    name: 'Kayu Hati Kuno',
    desc: 'Dapatkan sepotong kayu hati kuno dari pohon yang telah ditebang.',
  },
  col_moonlit_bloom: {
    name: 'Mekar Bulan Purnama',
    desc: 'Pungut sekuntum mekar bulan purnama tepat pada saat mekarnya.',
  },
  col_perfect_specimen: {
    name: 'Spesimen Sempurna',
    desc: 'Ambil spesimen sempurna dari bangkai binatang buruan, tanpa satu cacat pun.',
  },
  soc_first_salvage: {
    name: 'Tak Ada yang Terbuang',
    desc: 'Salvasi sepotong perlengkapan kembali menjadi material mentah.',
  },
  soc_salvage_50: {
    name: 'Halaman Pembongkaran',
    desc: 'Salvasi 50 potong perlengkapan kembali menjadi material mentah.',
  },
  dgn_wildheart_basin: {
    name: 'Cekungan Membalas',
    desc: 'Kalahkan Zulgar, Suara Cekungan, di Cekungan Hati Liar.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Heroik: Cekungan Hati Liar',
    desc: 'Kalahkan Zulgar, Suara Cekungan, di Cekungan Hati Liar pada tingkat kesulitan Heroik.',
  },
  chr_peaks_gatherer: {
    name: 'Tuaian dari Dataran Tinggi',
    desc: 'Panen satu urat bijih, satu tegakan kayu, dan satu petak herba di Dataran Tinggi Thornpeak.',
  },
  chr_marsh_rares_ii: {
    name: 'Sang Pelahap, Diperhitungkan',
    desc: 'Bantai Grubjaw sang Pelahap, teror bernama keempat di Rawa Mirefen yang luput dari perhitungan pertama.',
  },
  chr_peaks_rares_ii: {
    name: 'Lebih Banyak Nama Terpahat di Tebing',
    desc: 'Bantai Cragmaw Tua dan Tuan Serpihan Kazzix, dua teror bernama lagi di Dataran Tinggi Thornpeak yang luput dari perhitungan pertama.',
  },
  chr_gleamstag: {
    name: 'Legenda yang Tak Pernah Menyerang Lebih Dulu',
    desc: 'Bantai Rusa Kemilau, elite langka dan pemalu yang hanya menyerang bila terdesak.',
  },
  chr_hollow_rares: {
    name: 'Kawanan Itu Ingat',
    desc: 'Bantai Marrowshell Tua dan Aurelhorn, yang Pertama dari Kawanan, dua bos langka pengembara di Ceruk Terselubung.',
  },
  chr_willowfen_gatherer: {
    name: 'Limpahan Tanah Paya',
    desc: 'Panen satu urat bijih, satu tegakan kayu, dan satu petak herba di Paya Willow.',
  },
  chr_willowfen_first_cast: {
    name: 'Riak di Paya Lili',
    desc: 'Pancing seekor ikan dari perairan Paya Willow.',
  },
  chr_galecrest_gatherer: {
    name: 'Tuaian di Ujung Tanjung',
    desc: 'Panen satu urat bijih, satu tegakan kayu, dan satu petak herba di Puncak Angin.',
  },
  chr_galecrest_first_cast: {
    name: 'Seutas Kail di Danau Cermin',
    desc: 'Pancing seekor ikan dari perairan Puncak Angin.',
  },
  chr_farshore_gatherer: {
    name: 'Perbekalan dari Pulau',
    desc: 'Panen satu urat bijih, satu tegakan kayu, dan satu petak herba di Pesisir Jauh.',
  },
  chr_farshore_first_cast: {
    name: 'Yang Diketahui Para Camar',
    desc: 'Pancing seekor ikan dari perairan Pesisir Jauh.',
  },
  prog_engineering_rare: {
    name: 'Rekayasa Presisi',
    desc: 'Buat barang bertingkat langka pertamamu dalam Rekayasa.',
  },
  prog_alchemy_rare: {
    name: 'Vintage Langka',
    desc: 'Buat barang bertingkat langka pertamamu dalam Alkimia.',
  },
  prog_cooking_rare: {
    name: 'Hidangan yang Tak Terlupakan',
    desc: 'Buat barang bertingkat langka pertamamu dalam Memasak.',
  },
  prog_leatherworking_rare: {
    name: 'Penyamakan Halus',
    desc: 'Buat barang bertingkat langka pertamamu dalam Pengolahan Kulit.',
  },
  prog_tailoring_rare: {
    name: 'Jahitan Sang Maestro',
    desc: 'Buat barang bertingkat langka pertamamu dalam Menjahit.',
  },
  prog_weaponcrafting_rare: {
    name: 'Ditempa hingga Berkilau',
    desc: 'Buat barang bertingkat langka pertamamu dalam Penempaan Senjata.',
  },
  prog_armorcrafting_rare: {
    name: 'Dilapisi hingga Sempurna',
    desc: 'Buat barang bertingkat langka pertamamu dalam Penempaan Zirah.',
  },
  col_reliquary_rank_2: {
    name: 'Penjaga Rampasan',
    desc: 'Capai peringkat Kurator 2 di Relikuari (10 relik unik terkatalog).',
    title: 'Penjaga Rampasan',
  },
  col_reliquary_rank_3: {
    name: 'Sang Pembuat Katalog',
    desc: 'Capai peringkat Kurator 3 di Relikuari (25 relik unik terkatalog).',
    title: 'sang Pembuat Katalog',
  },
  col_reliquary_rank_4: {
    name: 'Kurator Utama',
    desc: 'Capai peringkat Kurator 4 di Relikuari (50 relik unik terkatalog).',
    title: 'Kurator Utama',
  },
  col_reliquary_rank_5: {
    name: 'Rampasan Abadi',
    desc: 'Capai peringkat Kurator 5 di Relikuari (100 relik unik terkatalog).',
  },
  col_reliquary_complete: {
    name: 'Relikuari Agung',
    desc: 'Katalogkan setiap relik di Relikuari yang bisa disimpan sebuah karakter. Pertumbuhan katalog di kemudian hari tidak pernah menariknya kembali.',
    title: 'Kurator Ruang Simpan',
  },
  col_reliquary_conquerors: {
    name: 'Rak Penakluk',
    desc: 'Katalogkan setiap relik di rak Penakluk pada Relikuari. Pertumbuhan katalog di kemudian hari tidak pernah menariknya kembali.',
    title: 'Pembobol Ruang Simpan',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis Diterangi',
    desc: 'Terangi halaman Heroik: Raid Nythraxis pada Relikuari.',
    title: 'Cahaya Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr Diterangi',
    desc: 'Terangi halaman Thunzharr, Puncak yang Terjaga pada Relikuari.',
    title: 'Cahaya Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Sanktum Diterangi',
    desc: 'Terangi halaman Heroik: Sanktum Gravewyrm pada Relikuari.',
    title: 'Cahaya Sanktum',
  },
  soc_strongbox_outfitter: {
    name: 'Penata Brankas',
    desc: 'Buka slot tas bank pertamamu.',
  },
  soc_four_bags_deep: {
    name: 'Keempat Tas',
    desc: 'Buka keempat slot tas bank.',
  },
  dgn_ignivar: {
    name: 'Sang Utusan Tumbang',
    desc: 'Kalahkan Ignivar, Utusan Api Terakhir, di Tungku Mata Air Terakhir.',
  },
  dgn_ignivar_heroic: {
    name: 'Heroik: Sang Utusan Tumbang',
    desc: 'Kalahkan Ignivar, Utusan Api Terakhir, di Tungku Mata Air Terakhir pada tingkat kesulitan heroik.',
  },
  dgn_varkhul: {
    name: 'Tungku Mendingin',
    desc: 'Kalahkan Varkhul, Bapak Penempa Api Terakhir, di Tungku Dalam.',
  },
  dgn_varkhul_heroic: {
    name: 'Heroik: Tungku Mendingin',
    desc: 'Kalahkan Varkhul, Bapak Penempa Api Terakhir, di Tungku Dalam pada tingkat kesulitan heroik.',
  },
  dgn_varkhul_flawless: {
    name: 'Tak Sebutir Bara Pun Hilang',
    desc: 'Kalahkan Varkhul, Bapak Penempa Api Terakhir, di Tungku Dalam tanpa ada pemain yang gugur.',
    title: 'sang Nirbakar',
  },
  col_set_bramblehide: {
    name: 'Kulit Semak Duri',
    desc: 'Temukan setiap bagian dari Kulit Semak Duri.',
  },
  prog_jewelcrafting_rare: {
    desc: 'Buat item tingkat langka pertamamu dalam Perhiasan.',
    name: 'Dipoles hingga Cemerlang',
  },
  prog_jewelcrafting_50: { desc: 'Capai keahlian 50 dalam Perhiasan.', name: 'Segi dan Filigran' },
  prog_grandmaster_jewelcrafting: {
    desc: 'Capai keahlian 125 dalam Perhiasan, puncak kerajinan ini.',

    name: 'Pembuatan Perhiasan Mahaguru',
    title: 'Pembuatan Perhiasan Mahaguru',
  },
  prog_inscription_rare: {
    desc: 'Buat item tingkat langka pertamamu dalam Inskripsi.',
    name: 'Tertulis dengan Tinta Halus',
  },
  prog_inscription_50: { desc: 'Capai keahlian 50 dalam Inskripsi.', name: 'Pena dan Pigmen' },
  prog_grandmaster_inscription: {
    desc: 'Capai keahlian 125 dalam Inskripsi, puncak kerajinan ini.',

    name: 'Prasasti Mahaguru',
    title: 'Prasasti Mahaguru',
  },
  col_deepest_cast: {
    desc: 'Dapatkan Joran Clockreel, satu-satunya joran yang mencapai tangkapan terdalam.',

    name: 'Lemparan Terdalam',
  },
  prog_first_planting: { desc: 'Tanam tanaman pertamamu di petak kebun.', name: 'Benih Awal' },
  chr_vale_first_harvest: {
    desc: 'Panen tanaman subur pertamamu dari petak kebun di Eastbrook Vale.',

    name: 'Buah Pertama Lembah',
  },
  chr_marsh_first_harvest: {
    desc: 'Panen tanaman subur pertamamu dari petak kebun di Rawa Mirefen.',

    name: 'Tunas di Gambut',
  },
  chr_peaks_first_harvest: {
    desc: 'Panen tanaman subur pertamamu dari petak kebun di Puncak Thornpeak.',

    name: 'Tanaman di Antara Tebing',
  },
  chr_evergarden_first_harvest: {
    desc: 'Panen tanaman subur pertamamu dari petak kebun di Evergarden.',

    name: 'Petak di Firdaus',
  },
  col_golden_harvest: {
    desc: 'Panen emas dan biarkan seluruh zona mendengarnya.',
    name: 'Panen Emas',
  },
  prog_farming_100: {
    desc: 'Capai kecakapan 100 dalam Bertani.',
    name: 'Master Panen',
    title: 'Master Panen',
  },
  col_farm_roster: {
    desc: 'Panen setiap tanaman yang ditumbuhkan keempat kebun.',
    name: 'Setiap Alur Terisi',
  },
  prog_field_to_feast: {
    desc: 'Masak pesta tingkat puncak yang dapat disantap seluruh raid.',
    name: 'Dari Ladang ke Pesta',
  },
  prog_legendmaker: {
    desc: 'Naikkan karya yang Disempurnakan menjadi legenda dengan Surat Pembuatan, lalu beri nama yang sepenuhnya milikmu.',

    name: 'Pembuat Legenda',
  },
  hid_forgebreaker: {
    desc: 'Bentuk Pemecah Tempa dengan tanganmu sendiri dan kembali ke Maelin membawa palu yang sudah selesai.',

    name: 'Mata Air Terbelenggu',
  },
  exp_arcane_calligraphy: {
    name: 'Tangan yang Stabil',
    desc: 'Selesaikan Kaligrafi Arkan di Lembah Eastbrook.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Ditulis di Cahaya Bintang',
    desc: 'Raih peringkat Emas di Kaligrafi Arkan.',
    title: 'Pemanggil Rune',
  },
  exp_forge_helper: {
    name: 'Palu Pembantu',
    desc: 'Bantu Pandai Smith Mara menyelesaikan perisai di Wyrmwatch.',
  },
  exp_last_barricade: {
    name: 'Barrikade Terakhir',
    desc: 'Bertahan di jalur hutan melawan gerombolan mayat hidup.',
  },
  exp_borrowed_face: {
    name: 'Wajah yang Dipinjam',
    desc: 'Ungkap dan mengalahkan penyusup di antara pengawas Fenbridge.',
  },
  exp_windrider_slalom: {
    name: 'Slalom Angin Naik',
    desc: 'Selesaikan keturunan peluncur mekanisme melalui ngarai Galecrest.',
  },
  exp_duskweave_dispatches: {
    name: 'Pengiriman Anyaman Senja',
    desc: 'Pulihkan pengiriman bandit sambil memakai jubah bersinisme Valerie.',
  },
  exp_wisp_maze: {
    name: 'Cahaya di Labirin',
    desc: 'Pulihkan kantong koin yang dicuri dan keluar dari labirin Evergarden.',
  },
  prog_rift_watch_trusted: {
    name: 'Dipercaya oleh Pengawas Celah',
    desc: 'Capai status Dipercaya dengan Pengawas Celah.',
  },
  prog_church_order_trusted: {
    name: 'Dipercaya oleh Ordo Gereja',
    desc: 'Capai status Dipercaya dengan Ordo Gereja.',
  },
  prog_automatons_trusted: {
    name: 'Dipercaya oleh Automaton',
    desc: 'Capai status Dipercaya dengan Automaton.',
  },
  prog_rift_watch_champion: {
    name: 'Juara Pengawas Celah',
    desc: 'Capai status Juara dengan Pengawas Celah.',
    title: 'Penjaga Celah',
  },
  prog_church_order_champion: {
    name: 'Juara Ordo Gereja',
    desc: 'Capai status Juara dengan Ordo Gereja.',
    title: 'Penjaga Fajar',
  },
  prog_automatons_champion: {
    name: 'Juara Automaton',
    desc: 'Capai status Juara dengan Automaton.',
    title: 'Maestro Pengrajin',
  },
  prog_faction_champion_all: {
    name: 'Juara Setiap Bendera',
    desc: 'Capai status Juara dengan Pengawas Celah, Ordo Gereja dan Automaton.',
  },
  exp_clue_first_casket: {
    name: 'Harta Ditemukan',
    desc: 'Buka Peti Harta yang digali di akhir perburuan gulir petunjuk.',
  },
  exp_clue_ten_caskets: {
    name: 'Pemburu Harta',
    desc: 'Buka 10 Peti Harta yang digali di akhir perburuan gulir petunjuk.',
    title: 'Pemburu Harta',
  },
  exp_harbor_to_harbor: {
    name: 'Pelabuhan ke Pelabuhan',
    desc: 'Berlayar dengan kedua feri bolak-balik: Eastbrook ke Moonrest, dan Wickharbor ke Wyrmwatch.',
  },
  cmb_coinsack_caught: {
    name: 'Tertangkap Saat Berbuat Buruk',
    desc: 'Tangkap Penari Mata Uang dalam Harta Karun Terkubur sebelum dia kabur dengan emas.',
  },
  exp_wisp_maze_hard: {
    name: 'Lebih Terang dari Bayangan',
    desc: 'Rebut kembali kantong koin yang dicuri dan keluar dari labirin Evergarden pada tingkat Hard.',
  },
  prog_titan: {
    name: 'Raksasa',
    desc: 'Dapatkan total 10.000.000 pengalaman seumur hidup.',
    title: 'Raksasa',
  },
  pvp_flag_1h: {
    name: 'Berani',
    desc: 'Pertahankan PvP Dunia tetap aktif selama 1 jam waktu bermain ketika masih hidup di dunia terbuka atau pertandingan PvP. Suaka, instans PvE, kematian, dan keluar menjeda kemajuan; menonaktifkannya mengatur ulang kemajuan. Gelar yang diperoleh bersifat permanen.',
    title: 'Berani',
  },
  pvp_flag_3h: {
    name: 'Pembangkang',
    desc: 'Pertahankan PvP Dunia tetap aktif selama 3 jam waktu bermain ketika masih hidup di dunia terbuka atau pertandingan PvP. Suaka, instans PvE, kematian, dan keluar menjeda kemajuan; menonaktifkannya mengatur ulang kemajuan. Gelar yang diperoleh bersifat permanen.',
    title: 'Pembangkang',
  },
  pvp_flag_6h: {
    name: 'Tak Gentar',
    desc: 'Pertahankan PvP Dunia tetap aktif selama 6 jam waktu bermain ketika masih hidup di dunia terbuka atau pertandingan PvP. Suaka, instans PvE, kematian, dan keluar menjeda kemajuan; menonaktifkannya mengatur ulang kemajuan. Gelar yang diperoleh bersifat permanen.',
    title: 'Tak Gentar',
  },
  pvp_flag_24h: {
    name: 'Tak Tergoyahkan',
    desc: 'Pertahankan PvP Dunia tetap aktif selama 24 jam waktu bermain ketika masih hidup di dunia terbuka atau pertandingan PvP. Suaka, instans PvE, kematian, dan keluar menjeda kemajuan; menonaktifkannya mengatur ulang kemajuan. Gelar yang diperoleh bersifat permanen.',
    title: 'Tak Tergoyahkan',
  },
  pvp_flag_168h: {
    name: 'Tak Tertaklukkan',
    desc: 'Pertahankan PvP Dunia tetap aktif selama 7 hari waktu bermain ketika masih hidup di dunia terbuka atau pertandingan PvP. Suaka, instans PvE, kematian, dan keluar menjeda kemajuan; menonaktifkannya mengatur ulang kemajuan. Gelar yang diperoleh bersifat permanen.',
    title: 'Tak Tertaklukkan',
  },
  dgn_morthen_candlelight: {
    name: 'Semua Lilin Menyala',
    desc: 'Kalahkan Morthen Pemanggil Makam setelah menyalakan kembali keempat Lilin Kenangan dalam 20 detik setelah Perisai Arwah Gelisahnya muncul.',
  },
  dgn_ilvane_hush: {
    name: 'Diamlah Kini',
    desc: 'Kalahkan Kantor Ilvane tanpa Ratapan Kehampaannya pernah mengenai siapa pun.',
  },
  dgn_lady_nobody_hanging: {
    name: 'Tak Ada yang Dibiarkan Menggantung',
    desc: 'Kalahkan Nyonya Dingin Tulang tanpa ia pernah menjatuhkan siapa pun dari Pelukan Bekunya.',
  },
  dgn_marrow_tidy: {
    name: 'Halaman Gereja yang Rapi',
    desc: 'Kalahkan Pengurus Makam Marrow dengan setiap Makam Terbuka ditempatkan di tepi Halaman Lonceng.',
  },
  dgn_drowned_temple_cantor: {
    name: 'Bait Terakhir',
    desc: 'Kalahkan Ysolei, Avatar Bulan Tenggelam, dengan Kantor Terakhir Paduan Suara Pucat di sisimu.',
    title: 'Saksi Paduan Suara',
  },
  dgn_sledge_tusker: {
    name: 'Muatan Dingin',
    desc: 'Kalahkan Binatang Gading Penarik Kereta tanpa siapa pun terkena Injak-injaknya.',
  },
  dgn_korzul_thin_ice: {
    name: 'Es Tipis',
    desc: 'Kalahkan Korzul Wyrm Makam dengan setidaknya dua belas dari sembilan belas lempeng danau tetap utuh.',
  },
  dgn_velkhar_cold: {
    name: 'Penghiburan Dingin',
    desc: 'Kalahkan Nekromancer Agung Velkhar tanpa satu pun Pejalan Tulang yang Dibangkitkan bangkit untuk kedua kalinya.',
  },
  dgn_korgath_still_bound: {
    name: 'Gembok Tetap Kukuh',
    desc: 'Kalahkan Korgath yang Terikat pada kesulitan Heroik dengan setidaknya dua rantainya tidak pernah diputus.',
  },
  dgn_korgath_all_chains: {
    name: 'Akhir yang Lebih Belas Kasih',
    desc: 'Kalahkan Korgath yang Terikat setelah memutus keempat rantainya.',
  },
  dgn_great_saurian: {
    name: 'Titan Tumbang',
    desc: 'Kalahkan Kadal Raksasa dan Pemanggil Kutukan Tandunya dengan selisih waktu tidak lebih dari 20 detik.',
  },
  dgn_zulgar_uncaught: {
    name: 'Tak Pernah Tertangkap',
    desc: 'Kalahkan Zulgar, Suara Cekungan, tanpa siapa pun dicabik.',
  },
  dgn_gorgebloom_clean: {
    name: 'Pengendalian Gulma',
    desc: 'Kalahkan Bunga Pelahap tanpa satu pun Tunas Duri tumbuh.',
  },
  dgn_beastmaster_apart: {
    name: 'Tetap Berjauhan',
    desc: 'Kalahkan Penguasa Taring Sang Penguasa Binatang dan Jaguar Besarnya dengan Ikatan Kawanan aktif kurang dari 10 detik secara keseluruhan.',
  },
  dgn_turnkey_cage: {
    name: 'Tak Ada Kurungan yang Menahan Kami',
    desc: 'Kalahkan Sipir Penjara tanpa siapa pun diremukkan di dalam Kurungan Besi.',
  },
  dgn_crypt_knellwyrm: {
    name: 'Tak Sehelai Rambut Hangus',
    desc: 'Kalahkan Wyrm Lonceng Kematian tanpa siapa pun terbakar Sapuan Api Unggunnya.',
  },
  dgn_mere_hydra: {
    name: 'Semua Kepala Tumbang',
    desc: 'Bunuh ketiga kepala Hidra Danau dengan selisih waktu tidak lebih dari 10 detik.',
  },
  dgn_ysolei_high_and_dry: {
    name: 'Tinggi dan Kering',
    desc: 'Kalahkan Ysolei, Avatar Bulan Tenggelam, tanpa siapa pun terkena Hantaman Pasangnya.',
  },
  dgn_colossus_mirror: {
    name: 'Pecahkan Kacanya',
    desc: 'Kalahkan Kolosus Kaca Pasang dengan setiap Bayangan dihancurkan dalam 15 detik setelah muncul.',
  },
  dgn_selthe_pitch: {
    name: 'Semua Suara Selaras',
    desc: 'Kalahkan Ibu Paduan Suara Selthe dengan setiap Paduan Suara ditanggung bersama oleh dua pemain atau lebih dan tanpa Solo menyentuh pemain lain.',
  },
  dgn_turretback: {
    name: 'Pemberitahuan Pengusiran',
    desc: 'Kalahkan Kapten Kapal Karam tanpa siapa pun terkena Rentetan Meriam Hantu.',
  },
  dgn_vael_beacon: {
    name: 'Dengan Cahaya Mercusuar',
    desc: 'Kalahkan Vael Pengikat Kabut tanpa meledakkan satu pun Bayangan Kabut.',
  },
  dgn_ossick_moored: {
    name: 'Pelabuhan Aman',
    desc: 'Kalahkan Sipir Ossick tanpa siapa pun terseret ke Lubang Penenggelaman.',
  },
  dgn_olen_buttress: {
    name: 'Pertahankan Tembok',
    desc: 'Kalahkan Komandan Kesatria Olen tanpa Benteng Memantul miliknya pernah mengenai pemain kedua.',
  },
  cmb_point_taken: {
    name: 'Ujung Tombak Berbicara',
    desc: 'Padamkan lentera Mandor Jerami di lapangan latihan pengerahan dan buat papan-papannya merasakan hantaman.',
  },
  cmb_balgath_ten: {
    name: 'Gundukan Tak Menyimpan Apa Pun',
    desc: 'Tumbangkan Mandor Terkubur sepuluh kali.',
  },
  cmb_balgath: {
    name: 'Bukan Mandor Lagi',
    desc: 'Kembalikan Mandor Terkubur ke gundukan makamnya.',
  },
  dgn_guild_first_contract: {
    name: 'Surat Perintah Ditandatangani',
    desc: 'Selesaikan satu kontrak dungeon mingguan Balai Lentera.',
  },
  dgn_guild_ten_contracts: {
    name: 'Langganan Papan Kontrak',
    desc: 'Selesaikan 10 kontrak dungeon mingguan Balai Lentera.',
  },
  dgn_guild_fifty_contracts: {
    name: 'Veteran Kontrak',
    desc: 'Selesaikan 50 kontrak dungeon mingguan Balai Lentera.',
  },
  feat_guild_writ_runner: {
    name: 'Pembawa Surat Perintah',
    desc: 'Dibeli dari Garrick Holt, pengurus perbekalan Balai Lentera, dengan 6 Segel Lentera.',
    title: 'Pembawa Surat Perintah',
  },
  feat_guild_hallsworn: {
    name: 'Setia pada Balai',
    desc: 'Dibeli dari Garrick Holt, pengurus perbekalan Balai Lentera, dengan 14 Segel Lentera.',
    title: 'Setia pada Balai',
  },
  feat_guild_of_lantern_hall: {
    name: 'Dari Balai Lentera',
    desc: 'Dibeli dari Garrick Holt, pengurus perbekalan Balai Lentera, dengan 24 Segel Lentera.',
    title: 'dari Balai Lentera',
  },
  feat_gourdlight_guise: {
    name: 'Wujud Cahaya Labu',
    desc: 'Miliki Kepala Labu Ukir yang diambil dari Si Tua Seringai Jerami di ladangnya melewati Padang Babi Hutan selama Malam Cahaya Labu.',
  },
  feat_old_thatchgrin: {
    name: 'Jerami dan Abu',
    desc: 'Bantu tumbangkan Si Tua Seringai Jerami di ladang labunya melewati Padang Babi Hutan selama Malam Cahaya Labu.',
  },
  feat_title_gourdlit: {
    name: 'Si Bercahaya Labu',
    desc: 'Baca Piagam Si Bercahaya Labu yang ditukar dari Hester Sumbu Labu dengan Permen Cahaya Labu selama Malam Cahaya Labu.',
    title: 'Si Bercahaya Labu',
  },
  feat_title_trickster: {
    name: 'Si Usil',
    desc: 'Baca Piagam Si Usil yang ditukar dari Hester Sumbu Labu dengan Permen Cahaya Labu selama Malam Cahaya Labu.',
    title: 'Si Usil',
  },
  feat_title_hollow_grinned: {
    name: 'Si Seringai Hampa',
    desc: 'Baca Piagam Seringai Hampa yang ditukar dari Hester Sumbu Labu dengan Permen Cahaya Labu selama Malam Cahaya Labu.',
    title: 'Si Seringai Hampa',
  },
  feat_pumpkin_hunter: {
    name: 'Pemburu Labu',
    desc: 'Temukan setiap Labu Berhantu yang tersembunyi di seluruh dunia selama Malam Cahaya Labu.',
    title: 'Si Hampa',
  },
  feat_gourdlight_doorsteps: {
    name: 'Setiap Ambang Pintu',
    desc: 'Mintalah permen atau keisengan kepada setiap warga yang membuka pintu di Eastbrook, Jembatan Rawa, dan Menara Pengawas selama Malam Cahaya Labu.',
  },
  feat_gourdlight_errands: {
    name: 'Siap Melayani Hester',
    desc: 'Selesaikan setiap tugas bergilir Malam Cahaya Labu dari Hester Sumbu Labu setidaknya sekali.',
  },
  feat_gourdlight_frights: {
    name: 'Tiga Kota Terkejut',
    desc: 'Pada tugas Huu! dari Hester, takuti seorang warga di masing-masing kota Eastbrook, Jembatan Rawa, dan Menara Pengawas.',
  },
  feat_gourdlight_eve_complete: {
    name: 'Cahaya Labu, Awal hingga Akhir',
    desc: 'Selesaikan seluruh Malam Cahaya Labu: tumbangkan Si Tua Seringai Jerami, temukan setiap Labu Berhantu, selesaikan setiap tugas Hester, ketuk setiap pintu, dan takuti seorang warga di masing-masing dari ketiga kota.',
    title: 'Si Tersumpah Labu',
  },
};
