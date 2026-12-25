// v373: what to read so a cloned voice has heard every sound of a language. Own sentences, written for this: each one packs sounds
// that voice engines get wrong (Arabic's throat and heavy letters, English th, French nasals, Mandarin tones, Hindi's breathy stops…).
// LANGS373[code] = { n: [English, Arabic, own name], dir?, lines: [[words, "sounds it covers"]], hard: a line the finished voice is tested with }
// Arabic covers its sounds letter by letter (soundsOf); the others by the list beside each line.
export const LANGS373 = {
  ar: { n: ["Arabic", "العربية", "العربية"], lines: [
    ["أَهْلًا وَسَهْلًا بِكُمْ، مَعَكُمْ صَوْتِي الْحَقِيقِيُّ، أَقْرَأُ بِهُدُوءٍ وَوُضُوحٍ.", ""],
    ["ضَرَبَ الْحَارِسُ الظَّالِمُ أَرْضَ الْحَظِيرَةِ، فَضَجَّ الضُّيُوفُ وَغَضِبَ الْقَاضِي.", ""],
    ["خَرَجَ غَسَّانُ مِنَ الْغَابَةِ عِنْدَ الْغُرُوبِ، يَحْمِلُ خُبْزًا وَعَسَلًا وَحَطَبًا.", ""],
    ["قَالَ الْقَائِدُ لِقَلْبِهِ: كُنْ قَوِيًّا، فَالطَّرِيقُ إِلَى الْقِمَّةِ طَوِيلٌ وَشَاقٌّ.", ""],
    ["ثَلَاثَةُ ثَعَالِبَ تَذَوَّقَتِ الذُّرَةَ، ثُمَّ ذَهَبَتْ تَبْحَثُ عَنِ الظِّلِّ.", ""],
    ["صَاحَ الصَّيَّادُ بِالصَّقْرِ، فَسَقَطَ السَّمَكُ بَيْنَ الصُّخُورِ وَزَالَ الزَّبَدُ.", ""],
    ["جَلَسَ الشَّيْخُ يَشْرَبُ شَايًا سَاخِنًا، وَالْجَدَّةُ تَجْمَعُ الْيَاسَمِينَ فِي الْبُسْتَانِ.", ""],
    ["اللّٰهُ أَكْبَرُ! مَا أَجْمَلَ مَاءَ السَّمَاءِ حِينَ يُطْفِئُ ظَمَأَ الصَّحْرَاءِ.", ""],
    ["عَاشَ عُمَرُ وَعَائِشَةُ أَعْوَامًا فِي حَيٍّ هَادِئٍ، يُحِبَّانِ الْهَوَاءَ وَالْحِكَايَاتِ.", ""],
    ["اقْتَرَبَ الْقِطَارُ، وَاهْتَزَّتِ الْأَبْوَابُ، وَاجْتَمَعَ النَّاسُ عَلَى الرَّصِيفِ الْأَزْرَقِ.", ""],
    ["هَلْ سَمِعْتَ الْخَبَرَ؟ مُؤْتَمَرٌ مُهِمٌّ، سُؤَالٌ صَعْبٌ، وَمَسْؤُولِيَّةٌ كَبِيرَةٌ!", ""],
    ["فِي الْخَامِسَةِ وَالنِّصْفِ صَبَاحًا، دَفَعْتُ مِئَةً وَخَمْسَةً وَسَبْعِينَ رِيَالًا.", ""]],
    hard: "ضَحِكَ الْقَاضِي حِينَ ظَهَرَ الْغُلَامُ خَلْفَ الصَّخْرَةِ، وَعَطَسَ الْحِصَانُ ثَلَاثًا." },
  "ar-najdi": { n: ["Arabic · Najdi", "العربية · نجدي", "نجدي"], base: "ar", lines: [
    ["وش السالفة؟ توّي جاي من الرياض، والجو اليوم يجنّن مرّه.", "وش ڨ مرّه"],
    ["قلت له: تقهوى معنا، القهوة على النار والهيل زين.", "ڨ هـ"],
    ["أبي أقول لكم شي، ترى الشغل صعب لكن ما هو مستحيل.", "أبي ترى"],
    ["يا جماعة الخير، من قدّام البيت لين آخر الشارع كله ضيوف!", "ڨ ضيوف"]], hard: "والله العظيم إن القهوة زينة، قم تقهوى معنا الحين وخلّ عنك الشغل." },
  "ar-egy": { n: ["Arabic · Egyptian", "العربية · مصري", "مصري"], base: "ar", lines: [
    ["إزيك عامل إيه؟ الجو النهارده جميل قوي، تعالى نتمشى شوية.", "ج‑جيم إزيك"],
    ["أنا عايز أقول لك حاجة، بس استنى دقيقة واحدة.", "همزة القاف"],
    ["الراجل ده بيضحك على كل حاجة، حتى وهو تعبان.", "بيـ ده"]], hard: "قال لي جمال: الجو حر قوي النهارده، تعالى نشرب عصير قصب." },
  "ar-lev": { n: ["Arabic · Levantine", "العربية · شامي", "شامي"], base: "ar", lines: [
    ["كيفك اليوم؟ شو رأيك نروح نتغدى سوا بهالمطعم الجديد؟", "ك‑تشـ شو"],
    ["هلق وصلت، والله الطريق كان كتير طويل بس حلو.", "هلق همزة"],
    ["بدي خبرك قصة صارت معي مبارح بالسوق.", "بدّي"]], hard: "هلق قلت لجارتنا: القهوة جاهزة، تفضلي اشربي معنا." },
  en: { n: ["English", "الإنجليزية", "English"], lines: [
    ["Hello, this is my real voice, relaxed and clear, the way I talk every day.", "ð v l r ɪə"],
    ["Three brothers thought this weather was worth nothing, though they breathed the smooth northern air.", "θ ð ʌ ɔː uː"],
    ["Usually, the judge measures pleasure with a casual, rich and cheerful charm.", "ʒ dʒ tʃ ʃ æ"],
    ["The rural squirrel twirled around the world's largest, whirling, purple barrel.", "r ɜː w l skw"],
    ["Singing and longing, the young king brought eleven glasses of sparkling spring water.", "ŋ ŋk ɪ gl spr"],
    ["Six thick strengths, twelfths and texts: she asks, then clasps the crisp lists.", "ks ŋθs lfθ sps sts"],
    ["Oh, how joyfully the boy pointed out the pure, ripe pear by the boat!", "əʊ aʊ ɔɪ aɪ ɛə eɪ"],
    ["Wait, really? You did what, on Wednesday the thirtieth, for two hundred and fifty dollars?", "? 123 w h"]],
    hard: "Though the rural weather was rough, three thirsty squirrels measured the sixth strength of the river." },
  fr: { n: ["French", "الفرنسية", "Français"], lines: [
    ["Bonjour, voici ma vraie voix, calme et claire, comme je parle tous les jours.", "ʁ ʒ wa ɛ"],
    ["Un bon vin blanc, un grand pain brun et cinq melons : enfin, le printemps commence.", "ɑ̃ ɔ̃ ɛ̃ œ̃"],
    ["La lune brille sur la rue mouillée ; tu as bu une infusion de mûre.", "y ɥ j u"],
    ["Deux jeunes sœurs cueillent des fleurs bleues près du vieux feu.", "ø œ œj"],
    ["La montagne et la campagne ignorent l'agneau qui grogne au soleil.", "ɲ ɔ gʁ ɛj"],
    ["Trente-trois gros rats gris grattent la grille en ronronnant.", "ʁ tʁ gʁ"],
    ["Vraiment ? Quatre-vingt-dix-sept euros pour ce chat ? C'est inouï !", "? 123 ʃ w‑i"]],
    hard: "Un chasseur sachant chasser sans son chien cueille une feuille de houx sous la pluie de juin." },
  es: { n: ["Spanish", "الإسبانية", "Español"], lines: [
    ["Hola, esta es mi voz de verdad, tranquila y clara, como hablo cada día.", "b‑β d‑ð θ/s"],
    ["El perro de Ramón corre por la carretera, pero ahora prefiere parar.", "r ɾ pɾ"],
    ["El niño pequeño soñaba con una montaña de piñas en otoño.", "ɲ eɲo"],
    ["La lluvia llegó ayer a la calle, y yo llevé las llaves amarillas.", "ʎ ʝ"],
    ["Jorge y Gema trabajan juntos en un viejo garaje lejos de la ciudad.", "x g ɣ"],
    ["¿Quién rompió el jarrón azul? ¡Cuarenta y cinco euros, qué horror!", "? 123 rr au ie"]],
    hard: "El guitarrista de Zaragoza recogió las llaves de la vieja iglesia bajo la lluvia de otoño." },
  de: { n: ["German", "الألمانية", "Deutsch"], lines: [
    ["Guten Tag, das ist meine echte Stimme, ruhig und deutlich, so wie ich jeden Tag spreche.", "ç ʁ ʃt ʃp"],
    ["Ich möchte euch nicht nur Bücher, sondern auch Kuchen und Milch bringen.", "ç x ʏ øː ʊ"],
    ["Fünf süße Mädchen hören über Nacht schöne Töne in der Höhe.", "yː øː ɛ ʏ"],
    ["Zwei Pferde ziehen den Pflug zum Pfarrhaus, trotz Blitz und Schmutz.", "pf ts tʃ"],
    ["Der Junge singt lange, dann klingelt es, und alle springen lachend auf.", "ŋ ŋk ŋl x"],
    ["Wirklich? Siebenundzwanzig Euro für einen einzigen Schmetterling? Unglaublich!", "? 123 ʃm aɪ ɔʏ"]],
    hard: "Zwischen zwei Zwetschgenzweigen zwitschern zwölf fröhliche Schwalben über den Kirchturm." },
  it: { n: ["Italian", "الإيطالية", "Italiano"], lines: [
    ["Buongiorno, questa è la mia vera voce, calma e chiara, come parlo ogni giorno.", "dʒ ɲ kw r"],
    ["Gli sbagli del figlio di Guglielmo svegliarono la famiglia a luglio.", "ʎ zb zv"],
    ["Ogni gnomo sogna una montagna di lasagne e castagne.", "ɲ gn"],
    ["La pazza ragazza mangia la pizza nella piazza di mezzanotte.", "tts ddz dʒ nn"],
    ["Cento ciliegie rosse, una sciarpa leggera e un cucchiaio di zucchero.", "tʃ ʃ ddʒ kkj rr"],
    ["Davvero? Quarantasette euro per tre bicchieri? Che meraviglia!", "? 123 vv ʎ"]],
    hard: "Lo sciatore scelse gli scogli lisci e assaggiò le acciughe della figlia di Gigi." },
  pt: { n: ["Portuguese", "البرتغالية", "Português"], lines: [
    ["Olá, esta é a minha voz verdadeira, calma e clara, como falo todos os dias.", "ɲ ʎ ɛ v"],
    ["João e a irmã comeram pão com limão na manhã de São João.", "ɐ̃w̃ ɐ̃ õ ĩ"],
    ["O carro vermelho do Ramiro parou à porta da rua do rio.", "ʁ ɾ ʎ"],
    ["As crianças chegaram à escola com chapéus roxos e janelas abertas.", "ʃ ʒ s‑ʃ ɛw"],
    ["Os corações dos alemães têm mil razões e muitas canções.", "õj̃ ɐ̃j̃ ũj̃"],
    ["Sério? Cinquenta e oito euros por um colchão? Não acredito!", "? 123 ɔ ʃ"]],
    hard: "A velhinha pôs o chapéu vermelho e levou os pães quentes aos irmãos do João." },
  tr: { n: ["Turkish", "التركية", "Türkçe"], lines: [
    ["Merhaba, bu benim gerçek sesim; sakin ve net, her gün konuştuğum gibi.", "ɾ h ʃ ğ"],
    ["Ilık ışıkta kırmızı balık, sığ kıyıda sıkıntıyla sıçradı.", "ɯ ʃ ğ"],
    ["Üzgün gözlü öğretmen, küçük köprünün önünde büyük bir gül gördü.", "y ø ğ c"],
    ["Dağın ardındaki soğuk ağaç, yağmurda ağır ağır eğildi.", "ğ aː"],
    ["Çocuk, caddede cam çiçekler ve sıcak çorba satan amcayı gördü.", "tʃ dʒ"],
    ["Gerçekten mi? Kırk yedi lira mı? Şaka yapıyorsun!", "? 123 k j"]],
    hard: "Şu köşe yaz köşesi, şu köşe kış köşesi; öğretmen ağır ağır yürüyüp gülümsedi." },
  ru: { n: ["Russian", "الروسية", "Русский"], lines: [
    ["Здравствуйте, это мой настоящий голос, спокойный и ясный, как каждый день.", "r zdr j ы"],
    ["Мы были рыбаками, и сыновья мыли лодку у тихой быстрой воды.", "ы bʲ tʲ"],
    ["Щенок ищет щётку, а щедрый борщ ещё горячий.", "ɕː tɕ"],
    ["Жёлтый шмель жужжал над широким жасмином и шиповником.", "ʐ ʂ ʐː"],
    ["Царь хотел хлеба, хороших яиц и цветов цикория.", "ts x xl"],
    ["Правда? Сорок семь рублей за эту крошечную пуговицу? Вот это да!", "? 123 tɕ v"]],
    hard: "Съешь ещё этих мягких французских булок, да выпей чаю, а щенок пусть ждёт у жёлтого крыльца." },
  uk: { n: ["Ukrainian", "الأوكرانية", "Українська"], lines: [
    ["Добрий день, це мій справжній голос, спокійний і чіткий, як щодня.", "ɦ dʒ j ʃtʃ"],
    ["Гарна ґава сіла на ґанок і голосно гукала до гостей.", "ɦ g"],
    ["Бджоли й джмелі дзижчать над жовтим дзвоником.", "dʒ dz ʒ"],
    ["Їжак їхав до Києва і з'їв ще щось цікаве.", "ji ʃtʃ ts"],
    ["Невже? Сорок сім гривень за цю крихітну ґудзикову коробку?", "? 123 x r"]],
    hard: "Щука в річці щебетала, а бджілка в саду дзижчала й гуділа над ґанком." },
  pl: { n: ["Polish", "البولندية", "Polski"], lines: [
    ["Dzień dobry, to jest mój prawdziwy głos, spokojny i wyraźny, jak na co dzień.", "dʑ w ʑ ɨ"],
    ["Chrząszcz brzmi w trzcinie, a szczygieł świszcze przy szczelinie.", "xʂ ʂtʂ tʂ bʐ"],
    ["Gęś i wąż będą się śmiać, że ciężko im znaleźć łąkę.", "ɛ̃ ɔ̃ ɕ tɕ"],
    ["Źle, że dżdżownica żyje w ziemi, gdzie zimno i ciemno.", "ʑ ʐ dʐ dʑ"],
    ["Naprawdę? Czterdzieści siedem złotych za tę maleńką łyżeczkę?", "? 123 w ɲ"]],
    hard: "W Szczebrzeszynie chrząszcz brzmi w trzcinie, a źdźbło trawy drży na wietrze." },
  nl: { n: ["Dutch", "الهولندية", "Nederlands"], lines: [
    ["Goedendag, dit is mijn echte stem, rustig en duidelijk, zoals ik elke dag praat.", "ɣ x œy ɛi"],
    ["Achtentachtig prachtige grachten liggen in het groene, gezellige Gouda.", "x ɣ xt ʌu"],
    ["De vrouw kijkt uit het huis naar de grijze muizen in de tuin.", "œy ɛi ʌu"],
    ["De deur van de oude schuur ging schurend en zeurend open.", "øː yː sx"],
    ["Echt waar? Zevenenveertig euro voor één klein stoeltje? Ongelooflijk!", "? 123 eː tj"]],
    hard: "De schipper schreeuwde schor toen zijn grijze schuit tegen de Scheveningse pier schuurde." },
  ro: { n: ["Romanian", "الرومانية", "Română"], lines: [
    ["Bună ziua, aceasta este vocea mea adevărată, calmă și clară, ca în fiecare zi.", "ə tʃ ʃ"],
    ["În câmp, un mânz bătrân coboară încet spre pârâu.", "ɨ mb"],
    ["Țăranul a întors ghețarii și a gustat ceașca de ceai ghimbirat.", "ts tʃ gʲ"],
    ["Serios? Patruzeci și șapte de lei pentru un singur fluture?", "? 123 ʃ"]],
    hard: "Șase sași în șase saci cară cânepă pe câmpul înghețat." },
  el: { n: ["Greek", "اليونانية", "Ελληνικά"], lines: [
    ["Γεια σας, αυτή είναι η αληθινή μου φωνή, ήρεμη και καθαρή, όπως κάθε μέρα.", "ʝ θ f ð"],
    ["Ο θείος Θανάσης διάβαζε δίπλα στη θάλασσα δεκαέξι βιβλία.", "θ ð v ks"],
    ["Η γάτα γύρισε χθες το βράδυ, γλιστρώντας χαρούμενη στο χιόνι.", "ɣ ʝ x ç xθ"],
    ["Αλήθεια; Σαράντα επτά ευρώ για ένα μικρό τζάμι; Απίστευτο!", "? 123 dz ps"]],
    hard: "Ο παχύς ξάδερφος έψαχνε χθες το βράδυ δυο γκρίζα γατάκια μέσα στο χιόνι." },
  cs: { n: ["Czech", "التشيكية", "Čeština"], lines: [
    ["Dobrý den, toto je můj skutečný hlas, klidný a jasný, jako každý den.", "ɦ uː ʒ"],
    ["Třista třicet tři stříbrných stříkaček stříkalo přes třista třicet tři střech.", "r̝ tr̝ str̝"],
    ["Příšerně žluťoučký kůň úpěl ďábelské ódy.", "ʒ c ɟ uː"],
    ["Opravdu? Čtyřicet sedm korun za čerstvou zmrzlinu?", "? 123 tʃ zmr̩"]],
    hard: "Řehoř řekl, že čtyři hřiby u břehu řeky opravdu rostly přes noc." },
  sv: { n: ["Swedish", "السويدية", "Svenska"], lines: [
    ["Hej, det här är min riktiga röst, lugn och tydlig, som jag pratar varje dag.", "ɧ ɕ œ ʉː"],
    ["Sju sjösjuka sjömän sköttes av sju sköna sjuksköterskor.", "ɧ øː ʉː"],
    ["Kjell köper kex och tjugo kyliga körsbär i kiosken.", "ɕ yː"],
    ["Verkligen? Fyrtiosju kronor för en liten kaka? Otroligt!", "? 123 tɕ ʂ"]],
    hard: "Sjuttiosju sjuka sjömän köpte kyckling och kärleksfulla kort i Skellefteå." },
  da: { n: ["Danish", "الدنماركية", "Dansk"], lines: [
    ["Goddag, det her er min rigtige stemme, rolig og tydelig, som jeg taler hver dag.", "ð ʁ ø ʔ"],
    ["Rødgrød med fløde smager bedst på en blød, solrig eftermiddag.", "ʁ ð øː"],
    ["Pigen gik over broen og hørte en hund gø ad den gamle båd.", "ŋ ʔ ɔ"],
    ["Virkelig? Syvogfyrre kroner for et lille stykke brød?", "? 123 y"]],
    hard: "Rødgrød med fløde stod på bordet, mens regnen trommede blødt på ruden." },
  no: { n: ["Norwegian", "النرويجية", "Norsk"], lines: [
    ["Hei, dette er min ekte stemme, rolig og tydelig, slik jeg snakker hver dag.", "ʂ æi øy"],
    ["Kjære Kjell kjørte sju kjoler til kirken i kveld.", "ç ʃ yː"],
    ["Bjørn hørte øret suse da vinden blåste over fjorden.", "øː oː rn"],
    ["Virkelig? Førtisju kroner for en bitte liten kake?", "? 123 ʈ"]],
    hard: "Sju skjeve skjærer satt og skravlet mens kjøkkenet lå øde ved fjorden." },
  fi: { n: ["Finnish", "الفنلندية", "Suomi"], lines: [
    ["Hei, tämä on oikea ääneni, rauhallinen ja selkeä, niin kuin puhun joka päivä.", "æ aː uo"],
    ["Yö työntyy hyytävän hyvin yli hämärän syysjärven.", "y yø æ"],
    ["Kissa kiipesi puuhun, ja tuuli tuuditti tuoretta tuppea.", "ss uː pp tt"],
    ["Ihanko totta? Neljäkymmentäseitsemän euroa yhdestä kupista?", "? 123 ŋk"]],
    hard: "Vesihiisi sihisi hississä, ja hyvä yö työnsi hämärän järven ylle." },
  hu: { n: ["Hungarian", "المجرية", "Magyar"], lines: [
    ["Jó napot, ez az igazi hangom, nyugodt és tiszta, ahogy minden nap beszélek.", "ɟ ɲ yː ɒ"],
    ["Öt török öt görögöt dögönyöz örökös örömök között.", "ø øː"],
    ["A gyönyörű gyümölcsöt a nagymama tyúkjai és lyukas zsákja őrizte.", "ɟ c ʒ ɲ"],
    ["Tényleg? Negyvenhét forint ezért a kis csészéért?", "? 123 tʃ eː"]],
    hard: "A gyönyörű tyúk zsúfolt udvaron őrzi a hűvös gyümölcsöt és a csillogó csészét." },
  sk: { n: ["Slovak", "السلوفاكية", "Slovenčina"], lines: [
    ["Dobrý deň, toto je môj skutočný hlas, pokojný a jasný, ako každý deň.", "ɦ ʊo ɲ"],
    ["Päť ľudí niesol vŕbový kôš cez dlhý hrboľatý most.", "ʎ r̩ː l̩ ʊo"],
    ["Naozaj? Štyridsaťsedem eur za džbán čerstvej šťavy?", "? 123 dʒ ʃc"]],
    hard: "Šťastný jazvec vŕtal hlbokú dieru pod vŕbou, kým ľudia niesli džbán." },
  hr: { n: ["Croatian", "الكرواتية", "Hrvatski"], lines: [
    ["Dobar dan, ovo je moj pravi glas, miran i jasan, kako govorim svaki dan.", "r j v"],
    ["Đak je čuo kako djed žvače žućkasti džem i ljuti čili.", "dʑ tɕ tʃ dʒ ʎ"],
    ["Stvarno? Četrdeset sedam eura za njihov crni čvrsti kruh?", "? 123 ɲ r̩ ts"]],
    hard: "Na vrh brda vrba mrda, a ljuti ježić žvače džem iz njihova vrta." },
  bg: { n: ["Bulgarian", "البلغارية", "Български"], lines: [
    ["Добър ден, това е истинският ми глас, спокоен и ясен, както говоря всеки ден.", "ɤ r j"],
    ["Щастливата жаба шляпа из джунглата, а чичо чака чай.", "ʃt ʒ dʒ tʃ"],
    ["Наистина ли? Четиридесет и седем лева за една ябълка?", "? 123 ja"]],
    hard: "Жълтата дюля беше щастлива, че пухът, който цъфна, замръзна като гьон." },
  he: { n: ["Hebrew", "العبرية", "עברית"], dir: "rtl", lines: [
    ["שלום, זה הקול האמיתי שלי, רגוע וברור, כמו שאני מדבר כל יום.", "ʃ x ʁ"],
    ["חתול שחור צעד בחצר וחיפש צל תחת עץ הזית.", "x ts ʁ"],
    ["באמת? ארבעים ושבעה שקלים בשביל כוס קפה קטנה?", "? 123 ʔ v"]],
    hard: "הצפרדע הצהובה קפצה מעל החומה וצחקה כשהגשם ירד על הציפורים." },
  fa: { n: ["Persian", "الفارسية", "فارسی"], dir: "rtl", lines: [
    ["سلام، این صدای واقعی من است؛ آرام و روشن، همان‌طور که هر روز حرف می‌زنم.", "ɒː v ʃ"],
    ["پدر چای داغ را روی قالی گذاشت و ژاکت گرمش را پوشید.", "p tʃ ʒ ɢ g"],
    ["خواهر خوش‌حال خندید و غذای خوشمزه پخت.", "x ɢ z"],
    ["واقعاً؟ چهل و هفت تومان برای یک پنجرهٔ کوچک؟", "? 123 dʒ"]],
    hard: "قاضی چاق ژاکت پشمی پوشید و زیر باران، قوری چای را به خواهرش داد." },
  ur: { n: ["Urdu", "الأوردية", "اردو"], dir: "rtl", lines: [
    ["السلام علیکم، یہ میری اصلی آواز ہے، پرسکون اور صاف، جیسے میں روز بولتا ہوں۔", "ɦ ɛː ʋ"],
    ["ٹھنڈی ہوا میں لڑکا گھوڑے پر چڑھ کر پہاڑ کی طرف بڑھا۔", "ʈʰ ɽ gʱ tʃʰ"],
    ["بھائی نے دھوپ میں جھنڈا اٹھایا اور کھیر کھائی۔", "bʱ dʱ dʒʱ kʰ"],
    ["واقعی؟ اس چھوٹے سے پنکھے کے سینتالیس روپے؟", "? 123 ŋkʰ"]],
    hard: "ٹھیلے والے بوڑھے نے چھتری کھولی، گھوڑا ہنہنایا اور لڑکے دوڑ پڑے۔" },
  hi: { n: ["Hindi", "الهندية", "हिन्दी"], lines: [
    ["नमस्ते, यह मेरी असली आवाज़ है, शांत और साफ़, जैसे मैं रोज़ बोलता हूँ।", "ɦ z ʃ ũː"],
    ["ठंडी हवा में लड़का घोड़े पर चढ़कर पहाड़ की ओर बढ़ा।", "ʈʰ ɽ gʱ tʃʰ ɽʱ"],
    ["भाई ने धूप में झंडा उठाया और मीठी खीर खाई।", "bʱ dʱ dʒʱ kʰ ʈʰ"],
    ["गणेश ने वर्षा में कृष्ण का चित्र और फूल रखा।", "ɳ ʂ r̩ pʰ tr"],
    ["सच में? इस छोटे से पंखे के सैंतालीस रुपये?", "? 123 ŋkʰ"]],
    hard: "ठेले वाले बूढ़े ने छतरी खोली, घोड़ा हिनहिनाया और झरने के पास लड़के दौड़ पड़े।" },
  bn: { n: ["Bengali", "البنغالية", "বাংলা"], lines: [
    ["নমস্কার, এটা আমার আসল কণ্ঠ, শান্ত আর পরিষ্কার, যেমন আমি রোজ কথা বলি।", "ʃ ɔ ʈ"],
    ["ঠান্ডা হাওয়ায় ছোট ছেলেটি ঘোড়ায় চড়ে পাহাড়ে গেল।", "ʈʰ tʃʰ gʱ ɽ"],
    ["সত্যি? এই ছোট্ট ঝুড়ির দাম সাতচল্লিশ টাকা?", "? 123 dʒʱ"]],
    hard: "বৃদ্ধ ঠাকুরদা ছাতা খুলে ঝড়ের মধ্যে ঘোড়ার গাড়ি থামালেন।" },
  ta: { n: ["Tamil", "التاميلية", "தமிழ்"], lines: [
    ["வணக்கம், இது என் உண்மையான குரல், அமைதியாகவும் தெளிவாகவும் பேசுகிறேன்.", "ɳ ɻ ʋ"],
    ["மழையில் வாழைப்பழம் விழுந்தது; கிளி பள்ளத்தில் பறந்தது.", "ɻ ɭ r"],
    ["உண்மையாகவா? இந்தச் சின்னப் பெட்டிக்கு நாற்பத்தேழு ரூபாயா?", "? 123 ʈʈ"]],
    hard: "ஏழைக் கிழவன் வாழைப்பழத்தில் வழுக்கி விழுந்து பள்ளத்தில் உருண்டான்." },
  zh: { n: ["Chinese", "الصينية", "中文"], lines: [
    ["大家好，这是我真实的声音，平静而清楚，就像我每天说话一样。", "zh sh q x ˥˧˥˩"],
    ["四是四，十是十，十四是十四，四十是四十。", "s sh ˥˩ ˧˥"],
    ["妈妈骑马，马慢，妈妈骂马。", "˥ ˧˥ ˨˩˦ ˥˩ q"],
    ["绿色的旅店里，女儿轻轻地吃着新鲜的橘子。", "ü nü lü j q x"],
    ["知道吗？春天的山村很安静，风从长长的窗户吹进来。", "zh ch sh r n‑ng"],
    ["真的吗？这把小雨伞要四十七块钱？太贵了吧！", "? 123 轻声 儿"]],
    hard: "知识分子石先生吃了十四个新鲜的橘子，女儿却轻轻地去了旅店。" },
  yue: { n: ["Cantonese", "الكانتونية", "粵語"], lines: [
    ["大家好，呢把係我真正嘅聲，平靜又清楚，好似我每日講嘢咁。", "ng gw ˥˧˩"],
    ["牛奶同外婆我哋都鍾意，危險嘅石頭唔好掂。", "ng m̩ ts"],
    ["真係㗎？呢把細遮要四十七蚊？", "? 123 ‑p ‑t ‑k"]],
    hard: "我外公入咗屋企，食咗十隻雞翼，然後喺窗口望住落雨。" },
  ja: { n: ["Japanese", "اليابانية", "日本語"], lines: [
    ["こんにちは、これが私の本当の声です。毎日話すように、落ち着いてはっきり読みます。", "ɕ tɕ ɾ N"],
    ["東京特許許可局の局長が、急に旅客機の写真を撮った。", "kʲ ɾʲ Q oː"],
    ["ふっくらした布団で、ふたりは不思議な冬の夢を見た。", "ɸ Q ts"],
    ["雑誌の漢字を、図書館で全部ノートに写しました。", "dz dʑ N aː"],
    ["本当ですか？この小さな箱が四千七百円？信じられない！", "? 123 ɕi"]],
    hard: "隣の客は竜の絵を見て、ふっと笑い、旅行の切符を失くしてしまった。" },
  ko: { n: ["Korean", "الكورية", "한국어"], lines: [
    ["안녕하세요, 이것이 제 진짜 목소리입니다. 매일 말하듯이 차분하고 또렷하게 읽습니다.", "tɕ͈ s͈ ɾ"],
    ["빵집 앞에서 바쁜 아빠가 뜨거운 떡볶이를 땄다.", "p͈ t͈ k͈"],
    ["풀밭 위 토끼가 커다란 콩을 차고 쾅 넘어졌다.", "pʰ tʰ kʰ tɕʰ"],
    ["의사는 의자에 앉아 외국의 왕과 귀여운 여우 이야기를 했다.", "ɰi wɛ wi ɯ ʌ"],
    ["정말요? 이 작은 상자가 사만 칠천 원이라고요?", "? 123 ŋ"]],
    hard: "간장 공장 공장장은 깜짝 놀라 뜨거운 떡볶이 접시를 꽉 쥐었다." },
  id: { n: ["Indonesian", "الإندونيسية", "Bahasa Indonesia"], lines: [
    ["Halo, ini suara asli saya, tenang dan jelas, seperti saya berbicara setiap hari.", "ə r dʒ"],
    ["Nyonya menyanyi dengan senang di tengah angin yang dingin.", "ɲ ŋ ŋg"],
    ["Kucing kecil itu mencuri kue cokelat, lalu khawatir dan syok.", "tʃ x ʃ"],
    ["Sungguh? Empat puluh tujuh ribu rupiah untuk gelas kecil ini?", "? 123 p‑h"]],
    hard: "Kuku kaki kakek kakakku kaku, lalu nyonya tetangga menyanyi dengan riang." },
  ms: { n: ["Malay", "الملايوية", "Bahasa Melayu"], lines: [
    ["Helo, ini suara sebenar saya, tenang dan jelas, seperti saya bercakap setiap hari.", "ə ʔ dʒ"],
    ["Nyonya menyanyi dengan senang di tengah angin yang nyaman.", "ɲ ŋ"],
    ["Betulkah? Empat puluh tujuh ringgit untuk cawan kecil ini?", "? 123 tʃ"]],
    hard: "Encik Ghani khuatir apabila burung unggas itu terbang rendah di atas syiling syarikat." },
  fil: { n: ["Filipino", "الفلبينية", "Filipino"], lines: [
    ["Kumusta, ito ang tunay kong boses, kalmado at malinaw, gaya ng araw-araw kong pagsasalita.", "ŋ ʔ ts"],
    ["Ngumiti ang nanay habang nginunguya ng sanggol ang niyog.", "ŋ ŋg ɲ"],
    ["Talaga? Apatnapu't pitong piso para sa maliit na basong ito?", "? 123 ʔ"]],
    hard: "Pinaputi ni Tepiterio ang pitong puting patong-patong na pantalon habang ngumunguya." },
  vi: { n: ["Vietnamese", "الفيتنامية", "Tiếng Việt"], lines: [
    ["Xin chào, đây là giọng thật của tôi, bình tĩnh và rõ ràng, như tôi nói mỗi ngày.", "ɗ ʈ ˧ ˨˩ ˧ˀ˥"],
    ["Ma, má, mà, mả, mã, mạ: sáu thanh điệu khác nhau.", "˧ ˧˥ ˨˩ ˧˩˧ ˧ˀ˥ ˨˩ˀ"],
    ["Người nghèo nghe tiếng nghé ngoài ngõ, nghĩ ngợi rồi nghỉ ngơi.", "ŋ ɨə əː"],
    ["Thật à? Bốn mươi bảy nghìn cho chiếc ghế nhỏ này sao?", "? 123 tʰ ɣ"]],
    hard: "Buổi trưa, bà ngoại nghe con nghé kêu ngoài ngõ, rồi dắt cháu trở về nhà." },
  th: { n: ["Thai", "التايلاندية", "ไทย"], lines: [
    ["สวัสดี นี่คือเสียงจริงของฉัน สงบและชัดเจน เหมือนที่ฉันพูดทุกวัน", "ʔ ɯː tɕ ˥˩"],
    ["ไม้ใหม่ไม่ไหม้ ใช่ไหม", "˧ ˨˩ ˥˩ ˥ ˩˩˦"],
    ["งูเงี้ยวเลื้อยข้างเรือ แล้วเงียบหายไปในป่า", "ŋ ɯa ɛː"],
    ["จริงหรือ แก้วเล็กใบนี้สี่สิบเจ็ดบาทเลยหรือ", "? 123 kʰ k"]],
    hard: "ยายกินลำไย น้ำลายยายไหลย้อย แล้วงูเงี้ยวก็เลื้อยข้างเรือ" },
  sw: { n: ["Swahili", "السواحلية", "Kiswahili"], lines: [
    ["Habari, hii ni sauti yangu halisi, tulivu na wazi, kama ninavyozungumza kila siku.", "ŋ dʒ θ"],
    ["Ng'ombe mweupe alinguruma karibu na mbuyu mkubwa wa jirani.", "ŋ mb mw ndʒ"],
    ["Kweli? Shilingi arobaini na saba kwa dhahabu ndogo hii?", "? 123 ð"]],
    hard: "Wale watu wa Liwale hula wali wa liwali, na ng'ombe wao hulala mbali." },
  ca: { n: ["Catalan", "الكتالونية", "Català"], lines: [
    ["Bon dia, aquesta és la meva veu de debò, tranquil·la i clara, com parlo cada dia.", "ə ll ɲ"],
    ["Setze jutges d'un jutjat mengen fetge d'un penjat.", "dʒ ʒ tʃ"],
    ["De veritat? Quaranta-set euros per aquest llibre vell?", "? 123 ʎ"]],
    hard: "El fillol gran de Lluís menja fetge amb all i oli sota la pluja de juny." },
};
// every engine the site speaks with says these; the others are marked on the page (ElevenLabs v3 only)
export const MINIMAX373 = "ar en zh yue fr es de pt ru tr it ja ko hi id vi th nl pl uk ro el cs fi bg da he ms fa sk sv hr fil hu no sl ca nn ta af".split(" ");
// how the voice moves, not only how it sounds: the same three for every language, said in the reader's own words
export const FEEL373 = [
  { id: "warm", en: "Warm and slow, as if telling a friend a story", ar: "دافئ وهادئ، كأنك تحكي قصة لصديق" },
  { id: "excited", en: "Excited, as if announcing good news", ar: "متحمّس، كأنك تعلن خبراً سعيداً" },
  { id: "serious", en: "Serious and firm, like the news", ar: "جادّ وواثق، مثل نشرة الأخبار" },
];
const AR_POINTS = { throat: "ءهعحغخ", back: "قك", middle: "جشي", side: "ضل", tip: "نرطدت", between: "ظذث", teeth: "صسز", lips: "فبمو" };
export const POINTS373 = { throat: ["Throat", "الحلق"], back: ["Back of the tongue", "أقصى اللسان"], middle: ["Middle of the tongue", "وسط اللسان"], side: ["Side of the tongue", "حافة اللسان"], tip: ["Tip of the tongue", "طرف اللسان"], between: ["Between the teeth", "بين الأسنان"], teeth: ["Behind the teeth", "الصفير"], lips: ["Lips", "الشفتان"], signs: ["Lengths and endings", "المدّ والشدّة والتنوين"] };
const HAMZA = /[أإآؤئ]/g;
/** the sounds one line covers: [[group, sound], …] */
export function soundsOf(lang, line) {
  const L = LANGS373[lang]; if (!L) return []; const [text, list] = line;
  if (lang !== "ar") return String(list || "").split(/\s+/).filter(Boolean).map((s) => ["", s]);
  const t = text.normalize("NFC").replace(HAMZA, "ء").replace(/ى/g, "ا").replace(/ة/g, "ت"), out = [];
  for (const [g, ls] of Object.entries(AR_POINTS)) for (const c of ls) if (t.includes(c)) out.push([g, c]);
  if (/[\u0621-\u064a]\u064e?ا/.test(t)) out.push(["signs", "ـَا"]); if (/\u0650ي(?![\u064b-\u0652])/.test(t)) out.push(["signs", "ـِي"]); if (/\u064fو(?![\u064b-\u0652])/.test(t)) out.push(["signs", "ـُو"]);
  if (/\u0651/.test(t)) out.push(["signs", "ـّ"]); if (/[\u064b-\u064d]/.test(t)) out.push(["signs", "ـًـٌـٍ"]); if (/[قطبجد]\u0652/.test(t)) out.push(["signs", "قلقلة"]); if (/اللّ?[\u0670]?ٰ?ه|اللّٰه/.test(t)) out.push(["signs", "اللّٰه"]);
  return out;
}
/** everything a language's script covers, once each, in order */
export function allSounds(lang) { const s = new Map(); for (const l of LANGS373[lang]?.lines || []) for (const [g, x] of soundsOf(lang, l)) s.set(x, g); return [...s].map(([x, g]) => [g, x]); }
/** which of them these lines (by number) cover → {have, all, pct} */
export function coverage(lang, done) { const all = allSounds(lang), have = new Set(); for (const i of done) { const l = LANGS373[lang]?.lines[i]; if (l) for (const [, x] of soundsOf(lang, l)) have.add(x); } return { have, all, pct: all.length ? Math.round((100 * have.size) / all.length) : 0 }; }
/** the fewest lines that cover everything, best first — "quick" reads the first ones */
export function bestOrder(lang) { const ls = LANGS373[lang]?.lines || [], left = new Set(allSounds(lang).map((x) => x[1])), rest = ls.map((_, i) => i), out = [];
  while (rest.length) { let b = 0, bn = -1; rest.forEach((i, k) => { const n = soundsOf(lang, ls[i]).filter(([, x]) => left.has(x)).length; if (n > bn) { bn = n; b = k; } }); const [i] = rest.splice(b, 1); out.push(i); for (const [, x] of soundsOf(lang, ls[i])) left.delete(x); } return out; }

// ---- was the line really said? letters compared without marks, case or spelling variants, word by word
const FOLD = { أ: "ا", إ: "ا", آ: "ا", ٱ: "ا", ى: "ي", ة: "ه", ؤ: "و", ئ: "ي", ی: "ي", ک: "ك", ё: "е" };
export const fold373 = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u0640\u0591-\u05c7]/g, "").normalize("NFC").replace(/./gu, (c) => FOLD[c] || c).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const NOSPACE = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/;
const units = (s) => { const t = fold373(s); return NOSPACE.test(t) ? [...t.replace(/\s+/g, "")] : t.split(" ").filter(Boolean); };
function dist(a, b) { const n = b.length; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
export const like373 = (a, b) => { const m = Math.max(a.length, b.length); return m ? 1 - dist([...a], [...b]) / m : 1; };
/** what was asked against what was heard → {score 0–100, missed: [the words that didn't come through]} */
export function match373(asked, heard) {
  const A = units(asked), B = units(heard), n = A.length, m = B.length; if (!n) return { score: 0, missed: [] }; if (!m) return { score: 0, missed: String(asked).split(/\s+/).filter((w) => fold373(w)).slice(0, 12) };
  const D = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)); for (let i = 1; i <= n; i++) D[i][0] = i; for (let j = 1; j <= m; j++) D[0][j] = j;
  const S = (i, j) => 1 - like373(A[i], B[j]); for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 0.6, D[i - 1][j - 1] + S(i - 1, j - 1));
  const got = new Array(n).fill(0); for (let i = n, j = m; i > 0 && j > 0;) { const d = D[i][j]; if (Math.abs(d - (D[i - 1][j - 1] + S(i - 1, j - 1))) < 1e-4) { got[i - 1] = 1 - S(i - 1, j - 1); i--; j--; } else if (Math.abs(d - (D[i][j - 1] + 0.6)) < 1e-4) j--; else i--; }
  const raw = NOSPACE.test(fold373(asked)) ? A : String(asked).split(/\s+/).filter((w) => fold373(w)), ok = raw.length === n;
  // two words heard as one ("على البيت" → "علىالبيت") don't count against the voice: letters over the whole line, too
  const whole = like373(A.join(""), B.join("")) * 100, words = (got.reduce((s, x) => s + x, 0) / n) * 100;
  return { score: Math.round(Math.max(0, Math.max(whole, words))), missed: got.map((g, i) => (g < 0.6 ? (ok ? raw[i] : A[i]) : null)).filter(Boolean).slice(0, 12), weak: got.map((g, i) => (g >= 0.6 && g < 0.85 ? (ok ? raw[i] : A[i]) : null)).filter(Boolean).slice(0, 12) };
}
/** the customer's own way of saying words: {word: how to say it} put into a text (whole words, any Arabic marks or prefixes kept) */
export function sayAs373(text, dict) {
  const E = Object.entries(dict || {}).filter(([w, s]) => fold373(w) && String(s || "").trim()); if (!E.length) return String(text || "");
  const map = new Map(E.map(([w, s]) => [fold373(w), String(s).trim()])), many = E.filter(([w]) => /\s/.test(w.trim())).sort((a, b) => b[0].length - a[0].length); let t = String(text || "");
  for (const [w, s] of many) t = t.split(w).join(s);
  return t.replace(/[\p{L}\p{M}\p{N}'’\u200c]+/gu, (w) => { const k = fold373(w), s = map.get(k); if (s) return s; if (/^[\u0600-\u06ff]/.test(k)) for (const pre of [k.slice(0, 1), k.slice(0, 2)]) if (/^[وفبلك]{1,2}$/.test(pre)) { const s2 = map.get(k.slice(pre.length)); if (s2 && k.length - pre.length > 2) return pre + s2; }   /* و ف ب ل ك written onto the word */ return w; });
}
