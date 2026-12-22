// Deed name / desc / title locale table for tr_TR (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Maceraya Hazır',
    desc: "Sınav Kıyısı'ndan mezun ol: adadaki her dersi bitir, sonra Doğudere'ye dönmek için feribot çanını çal.",
  },
  exp_dawnhold_castle: {
    name: 'Bahçede Açık Bir Kapı',
    desc: "Dawnhold Şatosu'na uğra ve güneşli bahçe salonlarında dolaş.",
  },
  exp_the_last_keep: {
    name: 'Sessiz Salonlar',
    desc: "Son Kale'nin kapılarından geç ve sessiz salonlarında yürü.",
  },
  pvp_bg_first_capture: {
    name: 'Elde Sancak',
    desc: "Dikenvadi Ovası'nda bir sancak ele geçir.",
  },
  pvp_bg_first_win: {
    name: 'Vadi Tutunuyor',
    desc: 'Bir Dikenvadi Ovası savaşını kazan.',
  },
  pvp_bg_wins_25: {
    name: 'Vadinin Muhafızı',
    desc: '25 Dikenvadi Ovası savaşı kazan.',
    title: 'Sancaktar',
  },
  pvp_bg_captures_100: {
    name: 'Yüz Sancak',
    desc: "Kariyerin boyunca Dikenvadi Ovası'nda 100 sancak ele geçir.",
  },
  dgn_rift: {
    name: 'Yarık Gezgini',
    desc: 'Kat şefini yenerek bir Yarığı temizle.',
  },
  dgn_rift_s_rank: {
    name: 'Yarık Hükümdarı',
    desc: 'Bir Yarık portalının oluşturabileceği en zor kademe olan S dereceli bir Yarığı temizle.',
  },
  pvp_honor_sergeant: {
    name: 'Saf Kıran',
    desc: 'Ömrün boyunca 10.000 onur kazan. Onu harcamak rütbeni asla kaybettirmez.',
    title: 'Saf Kıran',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Meydan Yağmacısı',
    desc: 'Ömrün boyunca 40.000 onur kazan, arkanda gerçek bir savaş mevsimi bırak.',
    title: 'Meydan Yağmacısı',
  },
  pvp_honor_field_marshal: {
    name: 'Savaş Taçlısı',
    desc: 'Ömrün boyunca 150.000 onur kazan. Herhangi bir diyarda nadirdir, ve öyle de olmalı.',
    title: 'Savaş Taçlısı',
  },
  chr_drakemaw_broodlord: {
    name: 'Kuluçka Kırıcı',
    desc: "Bir Ejder Ağzı Yuva Lordu'nu, narasına, yarma darbesine ve ateşine rağmen, yumurtalarının ortasında öldür.",
  },
  chr_maw_matriarch: {
    name: 'Gök Sessizleşiyor',
    desc: "Ağız Anaerkili Cindraleth'i, Ejder Ağzı'nın üzerindeki krater tüneğinde öldür.",
  },
  chr_frostveil_gatherer: {
    name: 'Teras Hasadi',
    desc: 'Frostveil de bir cevher damari, bir odun alani ve bir ot yatagi hasat et.',
  },
  chr_frostveil_first_cast: {
    name: 'Golcukte Ilk Buz',
    desc: 'Frostveil sularindan bir balik yakala.',
  },
  chr_amberfall_gatherer: {
    name: 'Amberfall Hasadi',
    desc: 'Amberfall da bir cevher damari, bir odun alani ve bir ot yatagi hasat et.',
  },
  chr_amberfall_first_cast: {
    name: 'Buyuk Batakliktan Bir Av',
    desc: 'Amberfall sularindan bir balik yakala.',
  },
  chr_nightbloom_gatherer: {
    name: 'Dusleyen Hasat',
    desc: 'Nightbloom da bir cevher damari, bir odun alani ve bir ot yatagi hasat et.',
  },
  chr_nightbloom_first_cast: {
    desc: 'Nightbloom sularindan bir balik yakala.',

    name: 'Ay Kaynağında Bir Dalgalanma',
  },
  chr_wraithwood_gatherer: {
    name: 'Golge Altinda Hasat',
    desc: 'Wraithwood da bir cevher damari, bir odun alani ve bir ot yatagi hasat et.',
  },
  chr_wraithwood_first_cast: {
    name: 'Ayna Koyunda Bir Atis',
    desc: 'Wraithwood sularindan bir balik yakala.',
  },
  chr_palmreach_gatherer: {
    name: 'Palmiye Kiyisinda Hasat',
    desc: 'Palmreach te bir cevher damari, bir odun alani ve bir ot yatagi hasat et.',
  },
  chr_palmreach_first_cast: {
    name: 'Safir Lagune Atis',
    desc: 'Palmreach sularindan bir balik yakala.',
  },
  chr_evergarden_gatherer: {
    name: 'Parterin Bereketi',
    desc: 'Evergarden da bir cevher damari, bir odun alani ve bir ot yatagi hasat et.',
  },
  chr_evergarden_first_cast: {
    name: 'Yaprak Havuzunda Bir Atis',
    desc: 'Evergarden sularindan bir balik yakala.',
  },
  pvp_card_duel_first_win: {
    name: 'Ev Kuralları',
    desc: "Kart Ustası'nın yanında bir Kart Düellosu kazan.",
  },
  prog_first_steps: {
    name: 'İlk Adımlar',
    desc: '2. seviyeye ulaş ve uzun bir yolun ilk adımını at.',
  },
  prog_finding_your_feet: {
    name: 'Ayaklar Alışıyor',
    desc: '5. seviyeye ulaş; yaban şimdiden biraz daha küçük görünüyor.',
  },
  prog_double_digits: {
    name: 'Çift Haneler',
    desc: '10. seviyeye ulaş ve yeteneklerinin kilidini aç.',
  },
  prog_the_long_middle: { name: 'Yolun Uzun Ortası', desc: '15. seviyeye ulaş.' },
  prog_level_cap: { name: 'Zirveden Manzara', desc: 'Seviye tavanı olan 20. seviyeye ulaş.' },
  prog_well_rested: {
    name: 'Dinlenmiş ve Dinç',
    desc: 'Dinlenmiş tecrübe kazanana kadar bir hana yerleş.',
  },
  prog_talented: { name: 'Yerini Bulan Puan', desc: 'İlk yetenek puanını harca.' },
  prog_specialized: {
    name: 'Niyet Beyanı',
    desc: 'Bir uzmanlık seç ve onun imza yeteneğini öğren.',
  },
  prog_deep_roots: { name: 'Derin Kökler', desc: 'Son sıradaki bir yeteneğe yetenek puanı harca.' },
  prog_full_build: {
    name: 'Altının Tamamı',
    desc: 'Tek bir dizilimde altı yetenek sırasının her birinden bir seçenek seç.',
  },
  prog_veteran: {
    name: 'Kıdemli',
    desc: 'Ömür boyu toplam 250.000 tecrübe puanı kazan.',
    title: 'Kıdemli',
  },
  prog_champion: {
    name: 'Şampiyon',
    desc: 'Ömür boyu toplam 500.000 tecrübe puanı kazan.',
    title: 'Şampiyon',
  },
  prog_paragon: {
    name: 'Erdem Timsali',
    desc: 'Ömür boyu toplam 1.000.000 tecrübe puanı kazan.',
    title: 'Erdem Timsali',
  },
  prog_mythic: {
    name: 'Efsanevi',
    desc: 'Ömür boyu toplam 2.500.000 tecrübe puanı kazan.',
    title: 'Efsanevi',
  },
  prog_eternal: {
    name: 'Ebedi',
    desc: 'Ömür boyu toplam 5.000.000 tecrübe puanı kazan.',
    title: 'Ebedi',
  },
  prog_prestige: {
    name: 'Baştan Al',
    desc: 'Seviye tavanına ulaş, çubuğu bir kez daha doldur ve 1. prestij rütbesini al.',
  },
  prog_prestige_5: { name: 'Eski Alışkanlıklar', desc: '5. prestij rütbesine ulaş.' },
  prog_prestige_10: { name: 'Devridaim', desc: '10. prestij rütbesine ulaş.' },
  prog_first_harvest: { name: 'Tarlanın Meyveleri', desc: 'İlk toplama kaynağını hasat et.' },
  prog_mining_100: { name: 'Kanında Cevher Var', desc: 'Madencilikte 100 yetkinliğe ulaş.' },
  prog_logging_100: { name: 'Öz Odun Baltacısı', desc: 'Odunculukta 100 yetkinliğe ulaş.' },
  prog_herbalism_100: {
    name: 'Çayırların Efendisi',
    desc: 'Şifalı Otçulukta 100 yetkinliğe ulaş.',
  },
  prog_master_gatherer: {
    name: 'Usta Toplayıcı',
    desc: 'Herhangi üç toplama zanaatında 100 yetkinliğe ulaş.',
  },
  prog_first_craft: { name: 'El Emeği Göz Nuru', desc: 'İlk başarılı üretimini tamamla.' },
  prog_craft_specialist: {
    name: 'Meslek Sırları',
    desc: 'Herhangi bir zanaatta 75 beceriye ulaş ve uzmanlık avantajlarının kilidini aç.',
  },
  prog_around_the_ring: { name: 'Halkayı Dolaşmak', desc: 'Beş farklı zanaatta 25 beceriye ulaş.' },
  cmb_first_blood: { name: 'İlk Kan', desc: 'İlk düşmanını alt et.' },
  cmb_slayer: { name: 'Kıyıcı', desc: '1.000 düşman alt et.' },
  cmb_legion_of_one: { name: 'Tek Kişilik Ordu', desc: '10.000 düşman alt et.' },
  cmb_heavy_hitter: { name: 'Eli Ağır', desc: 'Toplam 500.000 hasar ver.' },
  cmb_critical_eye: { name: 'Kritik Göz', desc: '500 kritik vuruş isabet ettir.' },
  cmb_giantslayer: {
    name: 'Devkıran',
    desc: 'Senden en az beş seviye yüksek bir düşmana son darbeyi indir.',
  },
  cmb_first_fall: {
    name: 'Silkelen ve Kalk',
    desc: 'İlk kez öl; en iyilerimizin bile başına gelir.',
  },
  dgn_hollow_crypt: { name: 'Mezarkıran', desc: "Oyuk Mezar'da Mezarçağıran Morthen'i alt et." },
  dgn_sunken_bastion: {
    name: 'Sisin Bağı Çözüldü',
    desc: "Batık Kale'de Fogbinder Vael'i alt et.",
  },
  dgn_drowned_temple: {
    name: "Ay'ı Boğmak",
    desc: "Boğulmuş Tapınak'ta Ysolei, Boğulmuş Ay'ın Avatarı'nı alt et.",
  },
  dgn_gravewyrm_sanctum: {
    name: 'Aşağıdaki Ejder',
    desc: "Mezarejderi Mabedi'nde Mezarejderi Korzul'u alt et.",
  },
  dgn_hollow_crypt_heroic: {
    name: 'Kahramanca: Oyuk Mezar',
    desc: "Oyuk Mezar'da Mezarçağıran Morthen'i Kahramanca zorlukta alt et.",
  },
  dgn_sunken_bastion_heroic: {
    name: 'Kahramanca: Batık Kale',
    desc: "Batık Kale'de Fogbinder Vael'i Kahramanca zorlukta alt et.",
  },
  dgn_drowned_temple_heroic: {
    name: 'Kahramanca: Boğulmuş Tapınak',
    desc: "Boğulmuş Tapınak'ta Ysolei, Boğulmuş Ay'ın Avatarı'nı Kahramanca zorlukta alt et.",
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Kahramanca: Mezarejderi Mabedi',
    desc: "Mezarejderi Mabedi'nde Mezarejderi Korzul'u Kahramanca zorlukta alt et.",
  },
  dgn_nythraxis: {
    name: 'Artık Bela Yok',
    desc: "Mühürlü kraliyet kapısının ardında Nythraxis, Dikenzirve Belası'nı alt et.",
  },
  dgn_nythraxis_heroic: {
    name: 'Kahramanca: Artık Bela Yok',
    desc: "Nythraxis, Dikenzirve Belası'nı Kahramanca zorlukta alt et.",
  },
  dgn_thornpeak_rounds: {
    name: 'Devriye Turu',
    desc: "Oyuk Mezar'ı, Batık Kale'yi, Boğulmuş Tapınak'ı ve Mezarejderi Mabedi'ni temizle.",
  },
  dgn_deepward: {
    name: 'Derinlerin Bekçisi',
    desc: 'Tüm zindanları, akını ve her iki mağara seferini Kahramanca zorlukta fethet.',
  },
  dgn_mark_circuit: {
    name: 'Tam Tur',
    desc: 'Dört Kahramanca zindanın hepsinden tek bir günde Kahramanca Nişan kazan.',
  },
  dgn_boss_clears_50: { name: 'Ellinci Kapı', desc: "50 zindan sonu boss'unu alt et." },
  dgn_morthen_flawless: {
    name: 'Kemiğimiz Bile Kırılmadı',
    desc: "Hiçbir grup üyesi ölmeden Mezarçağıran Morthen'i Kahramanca zorlukta alt et.",
  },
  dgn_morthen_trio: {
    name: 'Mezara Karşı Üç Kişi',
    desc: "Mezarçağıran Morthen'i en fazla üç oyuncuyla alt et.",
  },
  dgn_olen_arc: {
    name: "Azrail'e Çalım",
    desc: "Şövalye-Komutan Olen'i, Biçen Yay'ı mevcut hedefinden başka kimseye isabet etmeden alt et.",
  },
  dgn_vael_thralls: {
    name: 'Bana Köle Sökmez',
    desc: "Fogbinder Vael'i, çağırdığı her Boğulmuş Köle çoktan öldürülmüşken alt et.",
  },
  dgn_ysolei_moonspawn: {
    name: 'Son Ay Dölüne Dek',
    desc: "Ysolei'yi, çağırdığı her Ay Dölü çoktan öldürülmüşken alt et.",
  },
  dgn_ysolei_flawless: {
    name: 'Gözler Kupkuru',
    desc: "Hiçbir grup üyesi ölmeden Ysolei, Boğulmuş Ay'ın Avatarı'nı Kahramanca zorlukta alt et.",
  },
  dgn_velkhar_bonewalkers: {
    name: 'Gömülü Kalın',
    desc: "Yüce Nekromcu Velkhar'ı, o düşmeden önce her Diriltilmiş Kemikyürüyen yok edilmişken alt et.",
  },
  dgn_korzul_flawless: {
    name: 'Ejderdeviren',
    desc: "Hiçbir grup üyesi ölmeden Mezarejderi Korzul'u Kahramanca zorlukta alt et.",
    title: 'Ejderdeviren',
  },
  dgn_sanctum_speed: {
    desc: "Grubunun Mezarejderi Mabedi'ni almasından itibaren 15 dakika içinde Mezarejderi Korzul'u alt et.",

    name: 'Mabed Yarışı',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Hiçbir Krala Diz Çökme',
    desc: "Nythraxis'i, Kabirkıran mevcut hedefinden başka kimseye asla isabet etmeden alt et.",
  },
  dgn_nythraxis_wardens: {
    name: 'Koruma Taşlarının Bekçileri',
    desc: "Nythraxis'i, her Ölümsüz Öfke daha inmeden kırılmışken alt et.",
  },
  dgn_nythraxis_deathless: {
    name: 'Daha Ölümsüzü Yok',
    desc: "Tek bir akıncı bile ölmeden Nythraxis, Dikenzirve Belası'nı Kahramanca zorlukta alt et.",
    title: 'Ölümsüz',
  },
  cmb_thunzharr: {
    name: 'Dağ Devrildi',
    desc: "Fırtınakaya'da Thunzharr, Uyanan Zirve'yi yere ser.",
  },
  cmb_thunzharr_unbroken: {
    name: 'Zirvekıran',
    desc: "İlk darbenden onun son nefesine dek hiç ölmeden Thunzharr, Uyanan Zirve'yi yere ser.",
    title: 'Zirvekıran',
  },
  cmb_thunzharr_ten: {
    name: 'Dağ Devirme Alışkanlığı',
    desc: "Thunzharr, Uyanan Zirve'yi on kez yere ser.",
  },
  dlv_reliquary: { name: 'Emanetlik Akıncısı', desc: "Çökmüş Emanetlik'i temizle." },
  dlv_reliquary_heroic: {
    name: 'Kahramanca: Çökmüş Emanetlik',
    desc: "Çökmüş Emanetlik'i Kahramanca kademesinde temizle.",
  },
  dlv_litany: { name: 'Litanyayı Sustur', desc: "Boğulmuş Litanya'yı temizle." },
  dlv_litany_heroic: {
    name: 'Kahramanca: Boğulmuş Litanya',
    desc: "Boğulmuş Litanya'yı Kahramanca kademesinde temizle.",
  },
  dlv_lore_journal: {
    name: 'Derkenar',
    desc: 'Mağara seferi günlüğündeki beş kaydın tümünün kilidini aç.',
  },
  dlv_companion_max: {
    name: 'Derinlerde Bir Dost',
    desc: 'Bir mağara seferi yoldaşını en yüksek rütbesine çıkar.',
  },
  dlv_companions_both: {
    name: 'İki Fener de Yanıyor',
    desc: "Her iki mağara seferi yoldaşını da, Çömez Tessa ile Edda Reedhand'i, en yüksek rütbelerine çıkar.",
  },
  dlv_clears_50: { name: 'Elli Kulaç', desc: '50 mağara seferi tamamla.' },
  dlv_solo_heroic: {
    name: 'İki Kişilik Kalabalık',
    desc: 'Kahramanca kademesindeki bir mağara seferini başka hiçbir oyuncu olmadan, yalnızca sen ve yoldaşınla temizle.',
  },
  dlv_tumbler_premium: {
    name: 'Çilingirin Yolu, Ustalıkla',
    desc: 'Korumalı bir emanetlik sandığını en yüksek bahiste, tek denemende hiç hata yapmadan aç.',
  },
  dlv_rite_flawless: {
    name: 'Harfi Harfine',
    desc: "Boğulmuş Emanetlik Ayini'ni tek bir hata bile yapmadan tamamla.",
  },
  dlv_varric_ringers: {
    name: 'Çanlar Susar',
    desc: "Diyakoz Vandric'i, dirilttiği her Cenaze Çancısı çoktan öldürülmüşken yen.",
  },
  dlv_nhalia_bells: {
    name: 'Çan Susturan',
    desc: "Boğulmuş İlahi Rahibe Nhalia'yı, hiçbir grup üyesine Çalan Çan çarpmadan yen.",
    title: 'Çan Susturan',
  },
  chr_vale_chapter_i: {
    name: 'Vadi Vakayinamesi, I. Bölüm',
    desc: "Saul'un vakayinamesinin ilk bölümünü bitir: Doğudere'nin ilk ayak işlerini gör, Vadi'nin yolunu yordamını öğren ve zanaatlarının ilk tadına bak.",
  },
  chr_vale_chapter_ii: {
    name: 'Vadi Vakayinamesi, II. Bölüm',
  },
  chr_vale_chapter_iii: {
    name: "Vadi'nin Vakayinamesi",
    desc: "Vadi'nin hikâyesini sonuna dek götür: Mezarçağıran'ın maskesini düşür, Oyuk Mezar'ı arındır ve Vadi'nin adı bilinen her dehşetini yere ser.",
    title: 'Vadili',
  },
  chr_vale_gatherer: {
    name: 'Toprağın Bereketi',
    desc: "Doğudere Vadisi'nde bir cevher damarı, bir kesimlik ağaç ve bir şifalı ot öbeği topla.",
  },
  chr_vale_first_cast: {
    name: "Ayna Gölü'nde Bir Şey Var",
    desc: "Doğudere Vadisi'nin sularından bir balık tut.",
  },
  chr_vale_packbreaker: { name: 'Sürü Kıran', desc: '10 saniye içinde 3 Orman Kurdu öldür.' },
  chr_vale_cup_debut: {
    desc: "Domuz Tarlası'da bir Vale Kupası maçında sahaya çıkıp topa dokun. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.",
    name: 'Bakır Kova Adayı',
  },
  chr_vale_rares: {
    name: "Vadi'nin Dehşetleri",
    desc: "Doğudere Vadisi'nin adı bilinen beş dehşetini öldür: İhtiyar Greyjaw, Mogger, Tünelkral Grix, Kaptan Verlan ve Hayaletbağlayan Maldrec.",
  },
  chr_marsh_chapter_i: {
    name: 'Bataklık Vakayinamesi, I. Bölüm',
    desc: "Osric Fenn'in vakayinamesinin ilk bölümünü bitir: Bataklık Köprüsü'nün seferberlik çağrısına koş, geçit yolunu güvene al ve bataklığın yolunu yordamını öğren.",
  },
  chr_marsh_chapter_ii: {
    name: 'Bataklık Vakayinamesi, II. Bölüm',
    desc: "Osric Fenn'in vakayinamesinin ikinci bölümünü bitir: dulları yuvalarından yakıp çıkar, boğulmuşları huzura erdir, Morina Baba'yı kıyıya çıkar ve Litanya'ya göğüs ger.",
  },
  chr_marsh_chapter_iii: {
    name: "Mirefen'in Vakayinamesi",
    desc: "Bataklığın hikâyesini sonuna dek götür: tarikat kampını dağıt, Fogbinder'ı Batık Kale'de sustur ve sisin adı bilinen her dehşetini yere ser.",
    title: 'Mirefenli',
  },
  chr_marsh_gatherer: {
    name: 'Bataklık Köprüsü Hasadı',
    desc: "Mirefen Bataklığı'nda bir cevher damarı, bir kesimlik ağaç ve bir şifalı ot öbeği topla.",
  },
  chr_marsh_unburst: {
    name: 'Sporların İçinde Durma',
    desc: 'Yakıcı Sporlar patlamasına yakalanmadan 8 Bataklık Şişkini öldür.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Şifayı Sustur',
    desc: "Mezar Çağıran Kampı'nda, bir Mezarçağıran Şifacısı'nı baktığı tarikatçıların herhangi birinden önce öldür.",
  },
  chr_marsh_rares: {
    name: 'Sisin Namlıları',
    desc: "Mirefen Bataklığı'nın adı bilinen üç dehşetini öldür: Doymak Bilmez Mirejaw, Boğulmuş Sloomtooth ve Rahibe Nhalia.",
  },
  chr_peaks_chapter_i: {
    name: 'Tepeler Vakayinamesi, I. Bölüm',
    desc: "Zenzie'nin vakayinamesinin ilk bölümünü bitir: sırt yolunu temizle, oyukları boşalt ve Yüksek Gözcü'nün koruduğu her patikayı öğren.",
  },
  chr_peaks_chapter_ii: {
    name: 'Tepeler Vakayinamesi, II. Bölüm',
    desc: "Zenzie'nin vakayinamesinin ikinci bölümünü bitir: Drogmar'ın Savaş Kampı'nı dağıt, uyanan fırtınayı oku ve Işıltıgöl'ün parıldadığı yerde dur.",
  },
  chr_peaks_chapter_iii: {
    name: "Dikenzirve'nin Vakayinamesi",
    title: 'Dikenzirveli',

    desc: 'Dağın tüm hikâyesini gör: Broodsworn’u kır, Mabedi sustur, Uyanan Zirve’yi devir ve kayalıkların adı geçen her dehşetini yere ser.',
  },
  chr_peaks_sparring: {
    name: 'Sur Talimi',
    desc: 'Bir antrenman kuklasına toplam 1.000 hasar ver.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Soğuk Su, Daha Soğuk Işık',
    desc: "Işıltıgöl'den bir balık tut.",
  },
  chr_peaks_moongate: { name: 'Soğuk Geçitten', desc: 'Işıltıgöl kıyısındaki ay geçidinden geç.' },
  chr_peaks_waking_witness: {
    name: 'Yürüyen Dağ',
    desc: "Thunzharr, Uyanan Zirve'yi dağı arşınlarken kendi gözlerinle gör.",
  },
  chr_peaks_rares: {
    name: 'Kayaya Kazınan Adlar',
    desc: "Dikenzirve Tepeleri'nin adı bilinen dört dehşetini öldür: Demirdamar Ustabaşı, Brutok Kafataşıezen, Korkanat Voskar ve İlikbeyi Varkas.",
  },
  col_discovery_25: {
    name: 'İstifçi',
    desc: '25 farklı eşya keşfet (bir eşya, eline ilk geçtiği anda sayılır).',
  },
  col_discovery_75: { name: 'Saksağan', desc: '75 farklı eşya keşfet.' },
  col_discovery_150: { name: 'Nadire Kabinesi', desc: '150 farklı eşya keşfet.', title: 'Küratör' },
  col_discovery_250: { name: 'Büyük Katalog', desc: '250 farklı eşya keşfet.' },
  col_first_rare: { name: 'Mavi Boncuk', desc: 'Nadir kalitede ilk eşyanı edin.' },
  col_first_epic: { name: 'Mor Doğan', desc: 'Destansı kalitede ilk eşyanı edin.' },
  col_first_legendary: {
    name: 'Turnayı Turuncusundan',
    desc: 'Efsanevi kalitede ilk eşyanı edin.',
  },
  col_set_vale_arcanist: {
    name: 'Vadi Ezoteristinin Kisvesi',
    desc: "Vadi Ezoteristinin Kisvesi'nin her parçasını keşfet.",
  },
  col_set_boundstone_vanguard: {
    name: 'Bağlıtaş Öncüsü',
    desc: "Bağlıtaş Öncüsü'nün her parçasını keşfet.",
  },
  col_set_greyjaw_stalker: {
    name: 'Greyjaw Avcısı Takımı',
    desc: "Greyjaw Avcısı Takımı'nın her parçasını keşfet.",
  },
  col_set_deathlord: {
    name: 'Barrowlord Savaş Teçhizatı',
    desc: "Barrowlord Savaş Teçhizatı'nın her parçasını keşfet.",
  },
  col_set_wyrmshadow: {
    name: 'Nightfang Urbaları',
    desc: "Nightfang Urbaları'nın her parçasını keşfet.",
  },
  col_set_necromancers: {
    name: 'Mournweave Kıyafeti',
    desc: "Mournweave Kıyafeti'nin her parçasını keşfet.",
  },
  col_set_crownforged: {
    name: 'Bonewrought Kisvesi',
    desc: "Bonewrought Kisvesi'nin her parçasını keşfet.",
  },
  col_set_nighttalon: { name: 'Direfang Postu', desc: "Direfang Postu'nun her parçasını keşfet." },
  col_set_soulflame: {
    name: 'Wraithfire Kisvesi',
    desc: "Wraithfire Kisvesi'nin her parçasını keşfet.",
  },
  col_set_stormcallers: {
    name: 'Galecall Urbaları',
    desc: "Galecall Urbaları'nın her parçasını keşfet.",
  },
  col_seven_regalia: {
    name: 'Yedi Kat Gardırop',
    desc: 'Yedi destansı zırh ailesinin tamamının her parçasını keşfet.',
    title: 'İhtişamlı',
  },
  col_true_colors: {
    name: 'Asıl Rengini Göster',
    desc: 'Sınıfının varsayılan görünümü dışında herhangi bir görünümle sahaya çık.',
  },
  col_all_slots: {
    name: 'On Bir Dirhem Bir Çekirdek',
    desc: 'Aynı anda on bir ekipman yuvasının tamamında birer eşya kuşanmış ol.',
  },
  col_quartermaster_buyout: {
    name: 'Gedikli Müşteri',
    desc: "Kahramanca Levazımcısı'nın tezgâhındaki on teçhizat parçasının tamamını keşfet.",
  },
  col_glimmerfin: {
    name: 'Umut Pırıltısı',
    desc: 'Bir Günışıltısı Sazan tut.',
  },
  col_full_creel: {
    name: 'Dolu Sepet',
    desc: "Vadi'nin, Bataklık'ın ve Tepeler'in sularındaki altı yaygın avın tümünü keşfet.",
  },
  col_junk_drawer: { name: 'Ivır Zıvır Çekmecesi', desc: 'Kötü kalitede 10 farklı eşya keşfet.' },
  pvp_arena_first_match: {
    name: 'Çizmelerindeki Kum',
    desc: "Kül Kolezyumu'nda, iki ligden herhangi birinde dereceli bir maça çık.",
  },
  pvp_arena_first_win: {
    name: 'Tribünler Kükrüyor',
    desc: 'İki ligden herhangi birinde dereceli bir arena maçı kazan.',
  },
  pvp_arena_1v1_1600: { name: 'Kolezyum Namzedi', desc: '1v1 arena liginde 1600 puana ulaş.' },
  pvp_arena_1v1_1750: { name: 'Kolezyum Hasmı', desc: '1v1 arena liginde 1750 puana ulaş.' },
  pvp_arena_1v1_1900: {
    name: 'Gladyatör',
    desc: '1v1 arena liginde 1900 puana ulaş.',
    title: 'Gladyatör',
  },
  pvp_arena_2v2_1600: { name: 'İki Kişilik Ordu', desc: '2v2 arena liginde 1600 puana ulaş.' },
  pvp_arena_2v2_1750: { name: 'Korkunç İkili', desc: '2v2 arena liginde 1750 puana ulaş.' },
  pvp_arena_2v2_1900: { name: 'Kusursuz Ortaklık', desc: '2v2 arena liginde 1900 puana ulaş.' },
  pvp_duel_first_win: { name: 'Bunu Dışarıda Halledelim', desc: 'Bir düello kazan.' },
  pvp_duel_grace: {
    name: 'Tevazu Dersi',
    desc: 'Onurunu büyük ölçüde koruyarak bir düello kaybet.',
  },
  pvp_vcup_first_match: {
    desc: "Domuz Tarlası'da bir Vale Kupası maçını kazanarak ya da kaybederek baştan sona tamamla. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.",
    name: 'Sahaya İlk Adım',
  },
  pvp_vcup_first_win: {
    name: 'İlk Kupa',
    desc: 'Dereceli bir Vale Kupası maçı kazan. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.',
  },
  pvp_vcup_wins_10: {
    desc: '10 dereceli Vale Kupası maçı kazan. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.',
    name: 'Domuztopunun Eski Kurdu',
  },
  pvp_vcup_wins_25: {
    desc: '25 dereceli Vale Kupası maçı kazan. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.',
    name: 'Domuztopu Efsanesi',
    title: 'Domuztopu Efsanesi',
  },
  pvp_vcup_first_goal: {
    name: 'Siftah',
    desc: 'Dereceli bir Vale Kupası maçında gol at. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.',
  },
  pvp_vcup_hat_trick: {
    desc: "3'e 3 veya daha büyük kategorideki dereceli bir Vale Kupası maçında tek maçta üç gol at. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.",
    name: 'Hat-Trick Kahramanı',
  },
  pvp_vcup_golden_goal: {
    desc: 'Dereceli bir Vale Kupası maçını karara bağlayan altın golü at. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.',
    name: 'Altın An',
  },
  pvp_vcup_first_save: {
    desc: "3'e 3 veya daha büyük kategorideki dereceli bir Vale Kupası maçında kaleci olarak kurtarış yap. Yalnızca tutuşunu sınayacak kadar hızlı bir şut sayılır; yumuşak bir yakalama sayılmaz. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.",
    name: 'Güvenli Eller',
  },
  pvp_vcup_clean_sheet: {
    desc: "3'e 3 veya daha büyük kategorideki dereceli bir Vale Kupası maçını kaleci olarak gol yemeden kazan. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.",
    name: 'Bu Kaleden Geçilmez',
  },
  pvp_vcup_guild_win: {
    desc: 'Loncanın sancağı altında girilen dereceli bir Vale Kupası maçı kazan. Vale Kupası maçları artık oynanamadığından bu başarı artık kazanılamaz.',
    name: 'Sancak İçin',
  },
  pvp_fiesta_first_bout: {
    desc: "Kazansan da kaybetsen de eksiksiz bir 2'ye 2 Fiesta karşılaşmasına katıl. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.",
    name: 'Davetsiz Misafir',
  },
  pvp_fiesta_first_win: {
    name: "Fiesta'nın Neşesi",
    desc: "Bir 2'ye 2 Fiesta karşılaşması kazan. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.",
  },
  pvp_fiesta_double: {
    desc: 'Dört saniye içinde iki Fiesta rakibini yere ser. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.',
    name: 'Çifte Bela',
  },
  pvp_fiesta_shutdown: {
    desc: 'Üç veya daha uzun galibiyet serisi olan bir Fiesta rakibini yere ser. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.',
    name: 'Oyunbozan',
  },
  pvp_fiesta_full_build: {
    desc: 'Üç dalganın her birinden sabitlenmiş bir güçlendirmeyle bir Fiesta karşılaşması kazan. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.',
    name: 'Tepeden Tırnağa Hazır',
  },
  pvp_fiesta_powerups: {
    desc: 'Dört çember güçlendirmesinin her birini en az bir kez al: Hız Şeytanı, Dev, Ay Çizmeleri ve Berserker. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.',
    name: 'Her Şeyden Bir Tane',
  },
  pvp_fiesta_five_kills: {
    desc: 'Tek bir Fiesta karşılaşmasında beş rakibi yere ser. Fiesta karşılaşmaları artık Arena sırasından sunulmadığından bu başarı artık kazanılamaz.',
    name: 'Partiyi Sırtlayan',
  },
  soc_first_party: {
    name: 'Birlikten Kuvvet Doğar',
    desc: 'Başka bir oyuncuyla aynı gruba katıl.',
  },
  soc_full_house: { name: 'Tam Kadro', desc: 'Beş kişilik tam bir grupla bir zindanı temizle.' },
  soc_guild_joined: { name: 'Tek Sancak Altında', desc: 'Bir loncaya üye ol.' },
  soc_guild_founded: { name: 'Kurucunun Tüy Kalemi', desc: 'Kendi loncanı kur.' },
  soc_first_trade: { name: 'Adil Bir Takas', desc: 'Başka bir oyuncuyla bir takası tamamla.' },
  soc_first_sale: {
    name: 'Dükkân Açıldı',
    desc: 'İlk Dünya Pazarı satışından kazandığın parayı tahsil et.',
  },
  soc_steady_custom: {
    name: 'Gedikli Müşteriler',
    desc: 'Dünya Pazarı satışlarından ömür boyu toplam 10 altın tahsil et.',
  },
  soc_market_magnate: {
    name: 'Pazar Kodamanı',
    desc: 'Dünya Pazarı satışlarından ömür boyu toplam 100 altın tahsil et.',
    title: 'Kodaman',
  },
  soc_by_ravens_wing: {
    name: 'Kuzgun Kanadıyla',
    desc: 'Para ya da paket taşıyan bir Kuzgun Postası mektubu gönder.',
  },
  soc_room_for_more: { name: 'Daha Fazlasına Yer Var', desc: 'İlk banka genişletmeni satın al.' },
  soc_gilded_strongbox: {
    name: 'Yaldızlı Kasa',
    desc: 'Veznedarların sana satacağı her banka genişletmesini satın al.',
  },
  soc_meet_bursar: {
    name: "Fernando'ya Emanet",
    desc: "Doğudere'de Yaldızlı Kasa'nın bekçisi Veznedar Fernando'ya saygılarını sun.",
  },
  soc_pocket_money: {
    name: 'Cep Harçlığı',
    desc: 'Ömür boyu toplamda 1 altın değerinde para yağmala.',
  },
  soc_heavy_purse: {
    name: 'Ağır Kese',
    desc: 'Ömür boyu toplamda 10 altın değerinde para yağmala.',
  },
  soc_wyrms_hoard: {
    name: 'Ejder İstifi',
    desc: 'Ömür boyu toplamda 100 altın değerinde para yağmala.',
  },
  soc_civic_duty: { name: 'Vatandaşlık Görevi', desc: 'İlk kasaba odak puanını ata.' },
  exp_long_road_north: {
    name: 'Kuzeye Giden Uzun Yol',
    desc: 'Üç merkez yerleşimin hepsini ziyaret et: Doğudere, Bataklık Köprüsü ve Yüksek Gözcü.',
  },
  exp_vale_wayfarer: {
    name: 'Vadinin Seyyahı',
    desc: "Doğudere Vadisi'nin adı bilinen on bir yerinin tamamını ziyaret et.",
  },
  exp_marsh_wayfarer: {
    name: 'Bataklığın Seyyahı',
    desc: "Mirefen Bataklığı'nın adı bilinen sekiz yerinin tamamını ziyaret et.",
  },
  exp_peaks_wayfarer: {
    name: 'Tepelerin Seyyahı',
    desc: "Dikenzirve Tepeleri'nin adı bilinen on yerinin tamamını ziyaret et.",
  },
  exp_world_traveler: {
    name: 'Cihan Seyyahı',
    desc: 'Üç bölgenin de seyyah yiğitliğini kazan.',
    title: 'Seyyah',
  },
  exp_something_shiny: { name: 'Parlak Bir Şey', desc: 'Işıldayan bir nesneyi yerden al.' },
  exp_first_ore: {
    name: 'Kazma Taşa Değdi',
    desc: 'İlk cevher kaynağını topla.',
  },
  exp_first_timber: { name: 'Ağaç Devriliyor!', desc: 'İlk odun kaynağını topla.' },
  exp_first_herb: { name: 'Bereketli Eller', desc: 'İlk şifalı ot kaynağını topla.' },
  feat_era_cap: {
    name: 'Birinci Çağın Evladı',
    desc: 'Birinci Çağ hüküm sürerken 20. seviyeye ulaştın.',
  },
  feat_book_complete: {
    name: 'Kitabın Tamamı',
    desc: "Yiğitlikler Kitabı'ndaki her yiğitliği kazan.",
  },
  feat_brightwood_relic: {
    name: "Parlakorman'ın Anısına",
    desc: "Eski Parlakorman'dan kalma bir yadigârı sakla: Dikenpost Cepken ya da Hükümdar'ın Tacı.",
  },
  hid_saul_footnote: {
    name: 'Tarihe Düşülen Dipnot',
    desc: "Vakanüvis Saul'u ara vermeden dokuz kez rahatsız ettin.",
    title: 'Dipnot',
  },
  hid_gilded_tour: {
    name: 'Yaldızlı Tur',
    desc: "Yaldızlı Kasa'nın üç şubesinin üçüyle de iş yaptın.",
  },
  hid_fall_death: {
    name: 'Yerçekimi Hep Kazanır',
    desc: 'Yerle girdiğin uzun bir sohbetin sonunda öldün.',
  },
  hid_keepers_toll_twice: {
    name: 'Bekçi İki Kez Tahsil Eder',
    desc: "Bekçi'nin Bedeli hâlâ üzerindeyken öldün.",
  },
  hid_roll_hundred: {
    name: 'Doğal Yüzlük',
    desc: 'Sıradan bir /roll atışında kusursuz bir 100 tutturdun.',
  },
  hid_yumi_cheer: {
    name: "Yumi'nin Bir Numaralı Hayranı",
    desc: "Müsabakanın tam ortasında, Yumi'nin seni duyabileceği bir yerde ona tezahürat yaptın.",
  },
  hid_bountiful_coffer: {
    name: 'Mor Sandık',
    desc: "Bir Bereket Sandığı'nı sıkışmasına fırsat vermeden kırıp açtın.",
  },
  hid_companion_save: {
    name: 'Onun Nöbetinde Asla',
    desc: 'Mağara seferi yoldaşın, yere serilen bir grup arkadaşını ayağa kaldırdı.',
  },
  hid_codfather: {
    name: 'Aileye Katıldın',
    desc: "Morina Baba'yı Derinbataklık Sığlıkları'ndan çekip çıkardın.",
  },
  prog_crown_below: {
    name: 'Aşağıdaki Taç',
    desc: "Huzursuz kemik tarlalarından Kral Nythraxis'in kabrine dek tacın izini sür ve Belanın Sonu görevini tamamla.",
  },
  prog_mere_at_rest: {
    name: 'Durulan Göl',
    desc: "Ondrel Vane'in nöbetini sonuna dek götür: koroyu sustur, Solgunkıvrım'ı öldür ve Boğulmuş Ay'ı huzura erdir.",
  },
  prog_callused_hands: {
    name: 'Nasırlı Eller',
    desc: "Her Ele Bir Zanaat görevini tamamla ve Doğudere'nin zanaatlarında ilk nasırını kazan.",
  },
  prog_tools_of_the_trade: {
    name: 'Alet İşler, El Övünür',
    desc: 'Bir zanaat istasyonunda bir üretimi tamamla.',
  },
  dgn_nythraxis_crypt: {
    name: 'Mahzenin Sakladığı',
    desc: "Terk Edilmiş Mahzen'e meydan oku ve muhafızlarından kilit taşının iki yarısı ile Kadim Günlük'ü geri al.",
  },
  chr_marsh_first_cast: {
    name: 'Sazlıktaki Yılanbalıkları',
    desc: "Mirefen Bataklığı'nın sularından bir balık tut.",
  },
  prog_guildsworn: {
    name: 'Zanaat Yeminlisi',
    desc: 'Bir arketip çiftine bağlan ve mesleklerini ciddiyetle üstlen.',
    title: 'Zanaat Yeminlisi',
  },
  prog_masterwright: {
    name: 'Şaheser Ustası',
    desc: 'İlk şaheserini yap; o denli ince ki tüm bölge duyar bunu.',
    title: 'Şaheser Ustası',
  },
  prog_fishing_100: {
    name: 'Eski Denizci',
    desc: 'Balık Tutmada 100 yetkinliğe ulaş.',
  },
  prog_master_angler: {
    name: 'Usta Olta Ustası',
    desc: 'Balık Tutmada 200 yetkinliğe ulaş; olta sanatının en zirvesi.',
    title: 'Usta Olta Ustası',
  },
  prog_engineering_50: {
    name: 'Dişliler ve Makaralar',
    desc: 'Mühendislikte 50 beceriye ulaş.',
  },
  prog_alchemy_50: {
    name: 'Tuhaf Karışımlar',
    desc: 'Simyada 50 beceriye ulaş.',
  },
  prog_cooking_50: {
    name: 'Deneyimli Şef',
    desc: 'Yemek Pişirmede 50 beceriye ulaş.',
  },
  prog_leatherworking_50: {
    name: 'Tabakçı Ticaret',
    desc: 'Deri İşlemede 50 beceriye ulaş.',
  },
  prog_tailoring_50: {
    name: 'İnce Dikiş',
    desc: 'Terzilikte 50 beceriye ulaş.',
  },
  prog_enchanting_50: {
    name: 'Arkanın Kıvılcımı',
    desc: 'Büyülemede 50 beceriye ulaş.',
  },
  prog_weaponcrafting_50: {
    name: 'Kenar ve Sunum',
    desc: 'Silah Yapımında 50 beceriye ulaş.',
  },
  prog_armorcrafting_50: {
    name: 'Çekiç ve Levha',
    desc: 'Zırh Yapımında 50 beceriye ulaş.',
  },
  prog_grandmaster_engineering: {
    name: 'Büyük Usta Mühendislik',
    desc: 'Mühendislikte 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Mühendislik',
  },
  prog_grandmaster_alchemy: {
    name: 'Büyük Usta Simya',
    desc: 'Simyada 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Simya',
  },
  prog_grandmaster_cooking: {
    name: 'Büyük Usta Aşçılık',
    desc: 'Yemek Pişirmede 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Aşçılık',
  },
  prog_grandmaster_leatherworking: {
    name: 'Büyük Usta Deri İşleme',
    desc: 'Deri İşlemede 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Deri İşleme',
  },
  prog_grandmaster_tailoring: {
    name: 'Büyük Usta Terzilik',
    desc: 'Terzilikte 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Terzilik',
  },
  prog_grandmaster_enchanting: {
    name: 'Büyük Usta Büyüleme',
    desc: 'Büyülemede 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Büyüleme',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Büyük Usta Silah Yapımı',
    desc: 'Silah Yapımında 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Silah Yapımı',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Büyük Usta Zırh Yapımı',
    desc: 'Zırh Yapımında 125 beceriye ulaş; zanaatın en zirvesi.',
    title: 'Büyük Usta Zırh Yapımı',
  },
  col_pristine_vein: {
    name: 'Bozulmamış Damar',
    desc: 'Bozulmamış bir damarı kır; duyulsun tüm bölgede.',
  },
  col_ancient_heartwood: {
    name: 'Kadim Kalp Ağacı',
    desc: 'Devrilmiş bir ağaçtan kadim bir kalp ağacı parçası çıkar.',
  },
  col_moonlit_bloom: {
    name: 'Ay Işığı Çiçeği',
    desc: 'Tam açtığı anda bir ay ışığı çiçeği topla.',
  },
  col_perfect_specimen: {
    name: 'Mükemmel Numune',
    desc: 'Hasat edilmiş bir yaratıktan tek çizik ya da leke olmaksızın mükemmel bir numune al.',
  },
  soc_first_salvage: {
    name: 'İsrafı Önle',
    desc: 'Bir teçhizat parçasını ham maddelere dönüştürmek için hurda işlemine sok.',
  },
  soc_salvage_50: {
    name: 'Hurda Bahçesi',
    desc: 'Elli teçhizat parçasını hurda işlemine sokarak ham maddelere dönüştür.',
  },
  dgn_wildheart_basin: {
    name: 'Çukurun İntikamı',
    desc: "Yaban Yürek Çukuru'nda Zulgar, Çukurun Sesi'ni alt et.",
  },
  dgn_wildheart_basin_heroic: {
    name: 'Kahramanca: Yaban Yürek Çukuru',
    desc: "Yaban Yürek Çukuru'nda Zulgar, Çukurun Sesi'ni Kahramanca zorlukta alt et.",
  },
  chr_peaks_gatherer: {
    name: 'Yükseklerin Hasadı',
    desc: "Dikenzirve Tepeleri'nde bir cevher damarı, bir kesimlik ağaç ve bir şifalı ot öbeği topla.",
  },
  chr_marsh_rares_ii: {
    name: 'Obur, Hesaba Katıldı',
    desc: "Mirefen Bataklığı'nın ilk sayımda atlanan dördüncü namlı dehşeti Obur Grubjaw'ı öldür.",
  },
  chr_peaks_rares_ii: {
    name: 'Kayaya Kazınan Yeni Adlar',
    desc: "Dikenzirve Tepeleri'nin ilk sayımda atlanan iki namlı dehşetini daha öldür: Yaşlı Cragmaw ve Kıymıkbeyi Kazzix.",
  },
  chr_gleamstag: {
    name: 'Önce Vurmayan Efsane',
    desc: "Ancak köşeye sıkıştırılınca saldıran ender ve çekingen elit Parıltı Geyiği'ni öldür.",
  },
  chr_hollow_rares: {
    name: 'Sürü Unutmaz',
    desc: "Örtülü Vadi'nin iki gezgin ender patronunu öldür: Yaşlı Marrowshell ve Sürünün İlki Aurelhorn.",
  },
  chr_willowfen_gatherer: {
    name: 'Söğütlük Bereketi',
    desc: "Söğüt Bataklığı'nda bir cevher damarı, bir kesimlik ağaç ve bir şifalı ot öbeği topla.",
  },
  chr_willowfen_first_cast: {
    name: "Zambak Bozkırları'nda Su Halkaları",
    desc: "Söğüt Bataklığı'nın sularından bir balık tut.",
  },
  chr_galecrest_gatherer: {
    name: 'Yamaç Başında Hasat',
    desc: "Fırtına Sırtı'nda bir cevher damarı, bir kesimlik ağaç ve bir şifalı ot öbeği topla.",
  },
  chr_galecrest_first_cast: {
    name: "Ayna Gölü'nde Bir Misina",
    desc: "Fırtına Sırtı'nın sularından bir balık tut.",
  },
  chr_farshore_gatherer: {
    name: 'Ada Erzağı',
    desc: "Uzak Kıyı'da bir cevher damarı, bir kesimlik ağaç ve bir şifalı ot öbeği topla.",
  },
  chr_farshore_first_cast: {
    name: 'Martıların Bildiği',
    desc: "Uzak Kıyı'nın sularından bir balık tut.",
  },
  prog_engineering_rare: {
    name: 'Hassas Mühendislik',
    desc: 'Mühendislikte ilk ender eşyanı işle.',
  },
  prog_alchemy_rare: {
    name: 'Ender Bir Yıllık',
    desc: 'Simyada ilk ender eşyanı işle.',
  },
  prog_cooking_rare: {
    name: 'Unutulmaz Bir Yemek',
    desc: 'Yemek Pişirmede ilk ender eşyanı işle.',
  },
  prog_leatherworking_rare: {
    name: 'İnce Tabaklama',
    desc: 'Deri İşlemede ilk ender eşyanı işle.',
  },
  prog_tailoring_rare: {
    name: 'Bir Usta Dikişi',
    desc: 'Terzilikte ilk ender eşyanı işle.',
  },
  prog_weaponcrafting_rare: {
    name: 'Parlayana Kadar Tavlandı',
    desc: 'Silah Yapımında ilk ender eşyanı işle.',
  },
  prog_armorcrafting_rare: {
    name: 'Kusursuza Kaplandı',
    desc: 'Zırh Yapımında ilk ender eşyanı işle.',
  },
  col_reliquary_rank_2: {
    name: 'Ganimet Bekçisi',
    desc: "Yadigârlık'ta Küratör derecesi 2'ye ulaş (10 benzersiz kataloglanmış yadigâr).",
    title: 'Ganimet Bekçisi',
  },
  col_reliquary_rank_3: {
    name: 'Kataloglayan',
    desc: "Yadigârlık'ta Küratör derecesi 3'e ulaş (25 benzersiz kataloglanmış yadigâr).",
    title: 'Kataloglayan',
  },
  col_reliquary_rank_4: {
    name: 'Baş Küratör',
    desc: "Yadigârlık'ta Küratör derecesi 4'e ulaş (50 benzersiz kataloglanmış yadigâr).",
    title: 'Baş Küratör',
  },
  col_reliquary_rank_5: {
    name: 'Ebedi Ganimet',
    desc: "Yadigârlık'ta Küratör derecesi 5'e ulaş (100 benzersiz kataloglanmış yadigâr).",
  },
  col_reliquary_complete: {
    name: 'Ulu Yadigârlık',
    desc: "Yadigârlık'ta bir karakterin saklayabileceği her yadigârı kataloğa geçir. Kataloğun sonradan büyümesi bunu senden asla geri almaz.",
    title: 'Hazine Küratörü',
  },
  col_reliquary_conquerors: {
    name: 'Fatihler Rafı',
    desc: "Yadigârlık'ın Fatihler rafındaki her yadigârı kataloğa geçir. Kataloğun sonradan büyümesi bunu senden asla geri almaz.",
    title: 'Hazine Kıran',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis Tezhiplendi',
    desc: "Yadigârlık'ın Kahramanca: Nythraxis Baskını sayfasını tezhiple.",
    title: 'Nythraxis Işığı',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr Tezhiplendi',
    desc: "Yadigârlık'ın Thunzharr, Uyanan Zirve sayfasını tezhiple.",
    title: 'Thunzharr Işığı',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Mabet Tezhiplendi',
    desc: "Yadigârlık'ın Kahramanca: Mezarejderi Mabedi sayfasını tezhiple.",
    title: 'Mabedin Işığı',
  },
  soc_strongbox_outfitter: {
    name: 'Kasa Donanımcısı',
    desc: 'İlk banka çanta yuvanı aç.',
  },
  soc_four_bags_deep: {
    name: 'Dört Çanta Tam Kapasite',
    desc: 'Bankadaki dört çanta yuvasının tamamını aç.',
  },
  dgn_ignivar: {
    name: 'Haberci Düştü',
    desc: 'Son Pınar Potası’nda Ignivar, Son Alevin Habercisi’ni alt et.',
  },
  dgn_ignivar_heroic: {
    name: 'Kahramanca: Haberci Düştü',
    desc: 'Kahramanca zorlukta Ignivar, Son Alevin Habercisi’ni alt et.',
  },
  dgn_varkhul: {
    name: 'Ocak Soğuyor',
    desc: 'İç Pota’da Varkhul, Son Alevin Demirhane Babası’nı alt et.',
  },
  dgn_varkhul_heroic: {
    name: 'Kahramanca: Ocak Soğuyor',
    desc: 'Kahramanca zorlukta Varkhul, Son Alevin Demirhane Babası’nı alt et.',
  },
  dgn_varkhul_flawless: {
    name: 'Tek Bir Kor Bile Sönmedi',
    desc: 'Tek bir akıncı bile ölmeden Varkhul, Son Alevin Demirhane Babası’nı Kahramanca zorlukta alt et.',
    title: 'Yanmaz',
  },
  col_set_bramblehide: {
    name: "Roots'un Dikenli Postu",
    desc: "Roots'un Dikenli Postu'nun her parçasını keşfet.",
  },
  prog_jewelcrafting_rare: {
    desc: 'Kuyumculukta ilk nadir kademe eşyayı üret.',
    name: 'Parlaklığa Parlatılmış',
  },
  prog_jewelcrafting_50: { desc: 'Kuyumculukta 50 beceriye ulaş.', name: 'Faset ve Telkari' },
  prog_grandmaster_jewelcrafting: {
    desc: 'Zanaatın en üstü olan Kuyumculukta 125 beceriye ulaş.',
    name: 'Büyük Usta Mücevher İşleme',
    title: 'Büyük Usta Mücevher İşleme',
  },
  prog_inscription_rare: {
    desc: 'Tılsımcılıkta ilk nadir kademe eşyayı üret.',
    name: 'İnce Mürekkeple Yazılmış',
  },
  prog_inscription_50: { desc: 'Tılsımcılıkta 50 beceriye ulaş.', name: 'Kalem ve Pigment' },
  prog_grandmaster_inscription: {
    desc: 'Zanaatın en üstü olan Tılsımcılıkta 125 beceriye ulaş.',
    name: 'Büyük Usta Tılsımcılık',
    title: 'Büyük Usta Tılsımcılık',
  },
  col_deepest_cast: {
    desc: 'En derin avlara ulaşabilen tek olta olan Saat Çarkı Olta edin.',
    name: 'En Derin Atış',
  },
  prog_first_planting: { desc: 'Bir bahçe yatağına ilk ekinini dik.', name: 'Ekim Böyle Başlar' },
  chr_vale_first_harvest: {
    desc: 'Eastbrook Vale içindeki bir bahçe yatağından ilk sağlıklı ekinini hasat et.',

    name: 'Vadinin İlk Meyveleri',
  },
  chr_marsh_first_harvest: {
    desc: 'Mirefen Bataklığı içindeki bir bahçe yatağından ilk sağlıklı ekinini hasat et.',

    name: 'Torf İçindeki Filizler',
  },
  chr_peaks_first_harvest: {
    desc: 'Thornpeak Heights içindeki bir bahçe yatağından ilk sağlıklı ekinini hasat et.',

    name: 'Kayalıklar Arasında Bir Ekin',
  },
  chr_evergarden_first_harvest: {
    desc: 'Evergarden içindeki bir bahçe yatağından ilk sağlıklı ekinini hasat et.',

    name: 'Cennette Bir Parsel',
  },
  col_golden_harvest: {
    desc: 'Altın bir hasat yap ve tüm bölgenin bunu duymasını sağla.',
    name: 'Altın Hasat',
  },
  prog_farming_100: {
    desc: 'Tarımda 100 yetkinliğe ulaş.',
    name: 'Hasat Ustası',
    title: 'Hasat Ustası',
  },
  col_farm_roster: {
    desc: 'Dört bahçenin yetiştirdiği her ekini hasat et.',
    name: 'Her Karık Dolu',
  },
  prog_field_to_feast: {
    desc: 'Tüm akının yiyebileceği bir zirve şöleni pişir.',
    name: 'Tarladan Şölene',
  },
  prog_legendmaker: {
    desc: 'Bir Üretim Senedi ile Kusursuzlaştırılmış bir işi efsaneye yükselt ve ona kendine özgü bir ad ver.',

    name: 'Efsane Yaratan',
  },
  hid_forgebreaker: {
    desc: "Dövme Kıran'ı kendi ellerinle şekillendir ve bitmiş çekiçle Maelin'e dön.",

    name: 'Zincirlerinden Kurtulmuş Bir Kaynak',
  },
  exp_arcane_calligraphy: {
    name: 'İstikrarlı El',
    desc: "Eastbrook Vale'de Arcane Calligraphy'i tamamla.",
  },
  exp_arcane_calligraphy_gold: {
    name: 'Yıldız Işığında Yazılı',
    desc: "Arcane Calligraphy'de Altın derecelendir.",
    title: 'Rün Çağırıcısı',
  },
  exp_forge_helper: {
    name: 'Yardımcı Çekiç',
    desc: "Smith Mara'nın Wyrmwatch'de bir kalkanı tamamlamasına yardım et.",
  },
  exp_last_barricade: {
    name: 'Son Barikat',
    desc: 'Orman geçidini ölü ordusunun saldırısından tut.',
  },
  exp_borrowed_face: {
    name: 'Ödünç Alınmış Yüz',
    desc: 'Fenbridge nöbetinin arasındaki casus ortaya çıkar ve yenildir.',
  },
  exp_windrider_slalom: {
    name: 'Rüzgar Binici Slalom',
    desc: 'Mekanik planör iniş Galecrest boğazından tamamla.',
  },
  exp_duskweave_dispatches: {
    name: 'Alacakaranlık Dokuma Komutları',
    desc: "Valerie'nin büyülenmiş pelerini giyen halde eşkiya komutlarını kurtar.",
  },
  exp_wisp_maze: {
    name: 'Labirentte Bir Işık',
    desc: 'Çalınan para keselerini kurtar ve Evergarden labirentinden kaç.',
  },
  prog_rift_watch_trusted: {
    name: 'Rift Watch tarafından Güvenilir',
    desc: 'Rift Watch ile Güvenilir derecesine ulaş.',
  },
  prog_church_order_trusted: {
    name: 'Church Order tarafından Güvenilir',
    desc: 'Church Order ile Güvenilir derecesine ulaş.',
  },
  prog_automatons_trusted: {
    name: 'Otomatlar tarafından Güvenilir',
    desc: 'Otomatlar ile Güvenilir derecesine ulaş.',
  },
  prog_rift_watch_champion: {
    name: 'Rift Watch Şampiyonu',
    desc: 'Rift Watch ile Şampiyon derecesine ulaş.',
    title: 'Yarık Bekçi',
  },
  prog_church_order_champion: {
    name: 'Church Order Şampiyonu',
    desc: 'Church Order ile Şampiyon derecesine ulaş.',
    title: 'Şafak Bekçi',
  },
  prog_automatons_champion: {
    name: 'Otomatlar Şampiyonu',
    desc: 'Otomatlar ile Şampiyon derecesine ulaş.',
    title: 'Dövme Üstası',
  },
  prog_faction_champion_all: {
    name: 'Her Bayrak Şampiyonu',
    desc: 'Rift Watch, Church Order ve Otomatlar ile Şampiyon derecesine ulaş.',
  },
  exp_clue_first_casket: {
    name: 'Hazine Bulundu',
    desc: 'İpucu tomarı avının sonunda kazılan bir Hazine Sandığını aç.',
  },
  exp_clue_ten_caskets: {
    name: 'Hazine Avçısı',
    desc: 'İpucu tomarı avının sonunda kazılan 10 Hazine Sandığını aç.',
    title: 'Hazine Avçısı',
  },
  exp_harbor_to_harbor: {
    name: "Liman'dan Limana",
    desc: "Her iki feribotu geri ve ileri sür: Eastbrook'tan Moonrest'e ve Wickharbor'dan Wyrmwatch'e.",
  },
  cmb_coinsack_caught: {
    name: 'Suçüstü Yakalandı',
    desc: 'Bir Para Kesesi Fasulyesini Gömülü Hazineden kaçmadan önce yakala.',
  },
  exp_wisp_maze_hard: {
    name: 'Golgelerden Daha Parlak',
    desc: 'Calinan para keselerini geri al ve Evergarden labirentinden Hard zorlugunda kac.',
  },
  prog_titan: { name: 'Dev', desc: 'Ömür boyu toplam 10.000.000 deneyim kazan.', title: 'Dev' },
  pvp_flag_1h: {
    name: 'Cesur',
    desc: "Açık dünyada veya bir PvP karşılaşmasında hayattayken Dünya PvP'sini 1 saat oyun süresi boyunca açık tut. Sığınaklar, PvE örnekleri, ölüm ve çıkış ilerlemeyi duraklatır; kapatmak sıfırlar. Kazanılan unvanlar kalıcıdır.",
    title: 'Cesur',
  },
  pvp_flag_3h: {
    name: 'Meydan Okuyan',
    desc: "Açık dünyada veya bir PvP karşılaşmasında hayattayken Dünya PvP'sini 3 saat oyun süresi boyunca açık tut. Sığınaklar, PvE örnekleri, ölüm ve çıkış ilerlemeyi duraklatır; kapatmak sıfırlar. Kazanılan unvanlar kalıcıdır.",
    title: 'Meydan Okuyan',
  },
  pvp_flag_6h: {
    name: 'Korkusuz',
    desc: "Açık dünyada veya bir PvP karşılaşmasında hayattayken Dünya PvP'sini 6 saat oyun süresi boyunca açık tut. Sığınaklar, PvE örnekleri, ölüm ve çıkış ilerlemeyi duraklatır; kapatmak sıfırlar. Kazanılan unvanlar kalıcıdır.",
    title: 'Korkusuz',
  },
  pvp_flag_24h: {
    name: 'Boyun Eğmez',
    desc: "Açık dünyada veya bir PvP karşılaşmasında hayattayken Dünya PvP'sini 24 saat oyun süresi boyunca açık tut. Sığınaklar, PvE örnekleri, ölüm ve çıkış ilerlemeyi duraklatır; kapatmak sıfırlar. Kazanılan unvanlar kalıcıdır.",
    title: 'Boyun Eğmez',
  },
  pvp_flag_168h: {
    name: 'Yılmaz',
    desc: "Açık dünyada veya bir PvP karşılaşmasında hayattayken Dünya PvP'sini 7 gün oyun süresi boyunca açık tut. Sığınaklar, PvE örnekleri, ölüm ve çıkış ilerlemeyi duraklatır; kapatmak sıfırlar. Kazanılan unvanlar kalıcıdır.",
    title: 'Yılmaz',
  },
  cmb_balgath: {
    name: 'Artık Ustabaşı Değil',
    desc: 'Gömülü Ustabaşını mezarına geri gönder.',
  },
  cmb_balgath_ten: {
    name: 'Höyük Hiçbir Şeyi Tutamaz',
    desc: 'Gömülü Ustabaşını on kez alt et.',
  },
  cmb_point_taken: {
    name: 'Mesaj Alındı',
    desc: 'Toplanma talim alanında Saman Ustabaşının fenerini söndür ve tahtalarına darbelerini hissettir.',
  },
  dgn_olen_buttress: {
    name: 'Duvarı Tut',
    desc: "Şövalye Komutanı Olen'i, Seken Siperinin ikinci bir oyuncuya vurmasına hiç izin vermeden yen.",
  },
  dgn_ossick_moored: {
    name: 'Güvenli Liman',
    desc: "Zindancı Ossick'i, kimse Boğulma Çukuruna sürüklenmeden yen.",
  },
  dgn_vael_beacon: {
    name: 'İşaret Işığında',
    desc: "Fogbinder Vael'i, tek bir Sis Gölgesini bile patlatmadan yen.",
  },
  dgn_turretback: {
    name: 'Tahliye Bildirimi',
    desc: 'Batık Gemi Kaptanını, kimse Hayalet Borda Ateşinden isabet almadan yen.',
  },
  dgn_selthe_pitch: {
    name: 'Her Ses Uyum İçinde',
    desc: "Koroana Selthe'yi, her Koro iki veya daha fazla kişi arasında paylaşılırken ve hiçbir Tekli Ezgi başkasına değmeden yen.",
  },
  dgn_colossus_mirror: {
    name: 'Camı Kır',
    desc: 'Gelgit Camı Devini, her Yansıma ortaya çıktıktan sonraki 15 saniye içinde kırılmış olarak yen.',
  },
  dgn_ysolei_high_and_dry: {
    name: 'Kupkuru',
    desc: "Boğulmuş Ay'ın Avatarı Ysolei'yi, kimse onun Gelgit Çarpışından isabet almadan yen.",
  },
  dgn_mere_hydra: {
    name: 'Tüm Başlar Yerde',
    desc: 'Göl Hidrasının üç başını da birbirinden en fazla 10 saniye arayla öldür.',
  },
  dgn_crypt_knellwyrm: {
    name: 'Tek Tüy Bile Yanmadı',
    desc: 'Ölüm Çanı Ejderini, kimse Rov Alevi Geçişiyle yanmadan yen.',
  },
  dgn_turnkey_cage: {
    name: 'Hiçbir Kafes Bizi Tutamaz',
    desc: 'Zindan Anahtarcısını, kimse Demir Kafeste ezilmeden yen.',
  },
  dgn_beastmaster_apart: {
    name: 'Uzak Tutuldu',
    desc: 'Diş Lordu Canavar Efendisini ve Büyük Jaguarını, Sürü Bağı toplamda 10 saniyeden az etkin kalacak şekilde yen.',
  },
  dgn_gorgebloom_clean: {
    name: 'Yabani Ot Temizliği',
    desc: 'Obur Çiçeği, tek bir Diken Filizi bile büyümeden yen.',
  },
  dgn_zulgar_uncaught: {
    name: 'Hiç Yakalanmadı',
    desc: "Çukurun Sesi Zulgar'ı, kimse Parçalanmış etkisine uğramadan yen.",
  },
  dgn_great_saurian: {
    name: 'Devrilen Titan',
    desc: 'Büyük Sürüngeni ve Platform Lanet Çağırıcısını birbirinden en fazla 20 saniye arayla yen.',
  },
  dgn_korgath_all_chains: {
    name: 'Daha Merhametli Bir Son',
    desc: "Bağlı Korgath'ı dört zincirinin tümü kırılmış olarak yen.",
  },
  dgn_korgath_still_bound: {
    name: 'Kilit Dayanıyor',
    desc: "Bağlı Korgath'ı Kahramanca zorlukta, en az iki zinciri hiç kırılmamış olarak yen.",
  },
  dgn_velkhar_cold: {
    name: 'Soğuk Teselli',
    desc: "Büyük Nekromansır Velkhar'ı, tek bir Diriltilmiş Kemik Gezer bile ikinci kez dirilmeden yen.",
  },
  dgn_korzul_thin_ice: {
    name: 'İnce Buz',
    desc: "Mezar Ejderi Korzul'u, göldeki on dokuz levhanın en az on ikisi kırılmamış olarak yen.",
  },
  dgn_sledge_tusker: {
    name: 'Soğuk Yük',
    desc: 'Kızak Fildişlisini, kimse onun Çiğnemesinden isabet almadan yen.',
  },
  dgn_drowned_temple_cantor: {
    name: 'Son Kıta',
    desc: "Boğulmuş Ay'ın Avatarı Ysolei'yi, Solgun Koronun Son Kantoru yanındayken yen.",
    title: 'Koronun Tanığı',
  },
  dgn_marrow_tidy: {
    name: 'Düzenli Bir Mezarlık',
    desc: "Zangoç Marrow'u, her Açık Mezar Çan Avlusunun kenarına yerleştirilmiş olarak yen.",
  },
  dgn_lady_nobody_hanging: {
    name: 'Kimse Asılı Kalmadı',
    desc: 'Kemik Donduran Leydiyi, Donmuş Kucaklamasından hiç kimseyi düşürmeden yen.',
  },
  dgn_ilvane_hush: {
    name: 'Artık Sus',
    desc: "Kantor Ilvane'yi, Boşluğun Ağıdı kimseye hiç isabet etmeden yen.",
  },
  dgn_morthen_candlelight: {
    name: 'Her Mum Yanıyor',
    desc: "Mezarçağıran Morthen'i, Huzursuz Koruması yükseldikten sonraki 20 saniye içinde dört Anma Mumunun tümünü yeniden yaktıktan sonra yen.",
  },
  dgn_guild_first_contract: {
    name: 'Belge İmzalandı',
    desc: 'Fener Salonunun haftalık zindan sözleşmelerinden birini tamamla.',
  },
  dgn_guild_ten_contracts: {
    name: 'Panonun Müdavimi',
    desc: 'Fener Salonunun haftalık zindan sözleşmelerinden 10 tanesini tamamla.',
  },
  dgn_guild_fifty_contracts: {
    name: 'Sözleşme Gazisi',
    desc: 'Fener Salonunun haftalık zindan sözleşmelerinden 50 tanesini tamamla.',
  },
  feat_guild_writ_runner: {
    name: 'Belge Ulağı',
    desc: "Fener Salonu levazım subayı Garrick Holt'tan 6 Fener Mührü karşılığında satın alındı.",
    title: 'Belge Ulağı',
  },
  feat_guild_hallsworn: {
    name: 'Salon Yeminlisi',
    desc: "Fener Salonu levazım subayı Garrick Holt'tan 14 Fener Mührü karşılığında satın alındı.",
    title: 'Salon Yeminlisi',
  },
  feat_guild_of_lantern_hall: {
    name: 'Fener Salonundan',
    desc: "Fener Salonu levazım subayı Garrick Holt'tan 24 Fener Mührü karşılığında satın alındı.",
    title: 'Fener Salonundan',
  },
  feat_gourdlight_guise: {
    name: 'Kabak Işığı Görünümü',
    desc: "Kabak Işığı Gecesi sürerken, Yaban Domuzu Çayırı'nın ötesindeki tarlasında Yaşlı Sırıtan Saman'dan alınan bir Oyulmuş Kabak Başlığı'na sahip ol.",
  },
  feat_old_thatchgrin: {
    name: 'Anız ve Kül',
    desc: "Kabak Işığı Gecesi sürerken, Yaban Domuzu Çayırı'nın ötesindeki kabak tarlasında Yaşlı Sırıtan Saman'ı devirmeye yardım et.",
  },
  feat_title_gourdlit: {
    name: 'Kabak Işıklı',
    desc: "Kabak Işığı Gecesi sürerken Hester Kabakfitil'den Kabak Işığı Şekerleri karşılığında alınan Kabak Işıklı'nın Fermanı'nı oku.",
    title: 'Kabak Işıklı',
  },
  feat_title_trickster: {
    name: 'Şakacı',
    desc: "Kabak Işığı Gecesi sürerken Hester Kabakfitil'den Kabak Işığı Şekerleri karşılığında alınan Şakacı Fermanı'nı oku.",
    title: 'Şakacı',
  },
  feat_title_hollow_grinned: {
    name: 'Boş Sırıtan',
    desc: "Kabak Işığı Gecesi sürerken Hester Kabakfitil'den Kabak Işığı Şekerleri karşılığında alınan Boş Sırıtış Fermanı'nı oku.",
    title: 'Boş Sırıtan',
  },
  feat_pumpkin_hunter: {
    name: 'Kabak Avcısı',
    desc: 'Kabak Işığı Gecesi boyunca dünyaya gizlenmiş tüm Perili Kabakları bul.',
    title: 'İçi Boş',
  },
  feat_gourdlight_doorsteps: {
    name: 'Her Kapının Eşiği',
    desc: "Kabak Işığı Gecesi boyunca Doğudere, Bataklık Köprüsü ve Yüksek Gözcü'de kapısını açan tüm kasabalılardan şeker ya da şaka iste.",
  },
  feat_gourdlight_errands: {
    name: "Hester'ın Her Emrine Hazır",
    desc: "Hester Kabakfitil'in dönüşümlü Kabak Işığı Gecesi işlerinin her birini en az bir kez tamamla.",
  },
  feat_gourdlight_frights: {
    name: 'Üç Kasaba Ürktü',
    desc: "Hester'ın Böö! işinde Doğudere, Bataklık Köprüsü ve Yüksek Gözcü'nün her birinde bir kasabalıyı korkut.",
  },
  feat_gourdlight_eve_complete: {
    name: 'Baştan Sona Kabak Işığı',
    desc: "Kabak Işığı Gecesi'nin tamamını yap: Yaşlı Sırıtan Saman'ı devir, tüm Perili Kabakları bul, Hester'ın tüm işlerini bitir, her kapıyı çal ve üç kasabanın her birinde bir kasabalıyı korkut.",
    title: 'Kabağa Yeminli',
  },
  dgn_helper_helper: {
    name: 'Yardımcı',
    desc: 'O koşunun ganimet kilidine zaten sahipken bir grubun bir akının ya da Kahramanca zorluktaki bir zindanın son patronunu yenmesine 10 kez yardım et.',
    title: 'Yardımsever',
  },
  dgn_helper_assistant: {
    name: 'Yardımcı Eller',
    desc: 'O koşunun ganimet kilidine zaten sahipken bir grubun bir akının ya da Kahramanca zorluktaki bir zindanın son patronunu yenmesine 25 kez yardım et.',
    title: 'Yardımcı',
  },
  dgn_helper_oathkeeper: {
    name: 'Yeminli',
    desc: 'O koşunun ganimet kilidine zaten sahipken bir grubun bir akının ya da Kahramanca zorluktaki bir zindanın son patronunu yenmesine 50 kez yardım et.',
    title: 'Yemin Bekçisi',
  },
  dgn_helper_lightbearer: {
    name: 'Işıktaşıyan',
    desc: 'O koşunun ganimet kilidine zaten sahipken bir grubun bir akının ya da Kahramanca zorluktaki bir zindanın son patronunu yenmesine 100 kez yardım et.',
    title: 'Işıktaşıyan',
  },
  dgn_helper_selfless: {
    name: 'Özverili',
    desc: 'O koşunun ganimet kilidine zaten sahipken bir grubun bir akının ya da Kahramanca zorluktaki bir zindanın son patronunu yenmesine 250 kez yardım et.',
    title: 'Özverili',
  },
  dgn_riftforged: {
    name: 'Yarıkta Dövülmüş',
    desc: 'İlk Yarıkta Dövülmüş Halkanı döv.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Ötesine Bağlı',
    desc: "Yarıkta Dövülmüş Halkanı efsanevi Aşkınlık Yüzüğü'ne yükselt.",
  },
  dgn_flawless_resonance: {
    name: 'Kusursuz Rezonans',
    desc: "Aşkınlık Yüzüğü'nün dört yuvasının hepsini SS ya da daha yüksek dereceli mücevherlerle doldur.",
  },
  dgn_transcendence: {
    name: 'Aşkınlık',
    desc: "Aşkınlık Yüzüğü'nün dört yuvasının hepsini SSS dereceli mücevherlerle doldur.",
  },
  dgn_master_of_the_rift: {
    name: 'Yarığın Efendisi',
    desc: 'Yarıkta Dövülmüş, Ötesine Bağlı, Kusursuz Rezonans ve Aşkınlık yiğitliklerini kazan.',
    title: 'Yarığın Efendisi',
  },
};
