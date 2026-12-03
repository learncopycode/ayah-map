// Seerah data: the Prophet's ﷺ life in eras ("islands"), the events in each,
// the ayahs linked to them and their sources. Shared with the Seerah Journey game.
//
// Era placement of surahs follows the traditional (Egyptian / al-Azhar) order of
// revelation, the same `order` the app reads from chapters.json. It is an
// estimate: individual ayahs inside a surah may have come down at another time.

export interface HadithRef { t: string; u: string; search?: boolean }
export interface SeerahEvent {
  id: string;
  title: string;
  when: string;
  summary: string;
  /** Occasion of revelation (shan-e-nuzul), when one is reported. */
  nuzul?: string;
  /** Extra note about the sources. */
  hnote?: string;
  /** Ayah references: "96:1-5" or "2:144". */
  ayahs: string[];
  hadith: HadithRef[];
}
export interface QuizQ { q: string; o: string[]; a: number; e: string }
export interface Era {
  id: string;
  name: string;
  years: string;
  age: string;
  /** Inclusive range of revelation order (1–114), or null before the revelation. */
  range: [number, number] | null;
  intro: string;
  stories: SeerahEvent[];
  quiz: QuizQ[];
}

const BOOK: Record<string, string> = {
  bukhari: 'Sahih al-Bukhari', muslim: 'Sahih Muslim', tirmidhi: 'Jami at-Tirmidhi', abudawud: 'Sunan Abi Dawud', ibnmajah: 'Sunan Ibn Majah',
};
/** A hadith with a known number on sunnah.com. */
const H = (book: string, n: number): HadithRef => ({ t: `${BOOK[book]} ${n}`, u: `https://sunnah.com/${book}:${n}` });
/** A sunnah.com search, used where the exact number was not certain. */
const S = (label: string, q: string): HadithRef => ({ t: label.replace('Sunnah.com search: ', ''), u: `https://sunnah.com/search?q=${encodeURIComponent(q)}`, search: true });

export const ERAS: Era[] = [
{ id:'prelude', name:'Before the Revelation', years:'570–610 CE', age:'Birth to 40', range:null,
  intro:'Muhammad ﷺ was born in Mecca into the clan of Hashim of Quraysh. He lost his father before birth, his mother at six and his grandfather at eight, and grew up under his uncle Abu Talib. Known as al-Amin, the trustworthy, he married Khadijah at about twenty-five. Near forty he began retreating to the cave of Hira to worship alone.',
  stories:[
   {id:'elephant',title:'The Year of the Elephant',when:'c. 570 CE',
    summary:'Abraha, the Abyssinian ruler of Yemen, marched on Mecca with elephants to destroy the Ka\'bah. Allah sent flocks of birds that pelted the army with stones of baked clay. The Arabs dated events from that year, and the sirah sources place the Prophet\'s ﷺ birth in it.',
    nuzul:'Surah Al-Fil, revealed decades later in Mecca, reminded Quraysh of an event many of them had witnessed.',
    ayahs:['105:1-5'], hadith:[H('muslim',1162)], hnote:'The Prophet ﷺ said of Monday: "That is the day I was born, and the day revelation came to me."'},
   {id:'orphan',title:'An orphan, sheltered',when:'576–595 CE',
    summary:'Orphaned young, he was raised by his grandfather Abdul-Muttalib and then by Abu Talib. He shepherded, travelled with the trade caravans and earned a name for honesty. Khadijah, a respected merchant, employed him and then proposed marriage.',
    nuzul:'Allah later recalled this childhood to comfort him: "Did He not find you an orphan and give you refuge?"',
    ayahs:['93:6-8'], hadith:[S('Sunnah.com search: shepherd sheep for Quraysh','shepherd sheep Quraysh qirat')]},
   {id:'hira',title:'Solitude in Hira',when:'c. 605–610 CE',
    summary:'Seclusion became beloved to him. He would take provisions and spend nights in the cave of Hira on Jabal an-Nur, then return to Khadijah. His dreams came true like the breaking of dawn.',
    ayahs:[], hadith:[H('bukhari',3)]}
  ],
  quiz:[
   {q:'Which surah recalls the army that came to destroy the Ka\'bah?',o:['Al-Fil','Quraysh','Al-Kawthar'],a:0,e:'Surah Al-Fil (105) describes the birds and the stones of baked clay.'},
   {q:'Which day did the Prophet ﷺ say he was born on?',o:['Friday','Monday','Thursday'],a:1,e:'Sahih Muslim 1162: Monday, the day he was born and the day revelation came.'}
  ]},

{ id:'revelation', name:'Revelation Begins', years:'610 CE', age:'40', range:[1,5],
  intro:'In Ramadan, in the cave of Hira, the angel Jibril came with the first words of the Quran. The Prophet ﷺ returned trembling to Khadijah, who comforted him and took him to her cousin Waraqah ibn Nawfal. After a pause, revelation resumed and continued for twenty-three years.',
  stories:[
   {id:'iqra',title:'"Read!"',when:'Ramadan, 610 CE',
    summary:'Jibril pressed him and said "Read!" three times. Then came the first ayahs of Al-\'Alaq. He hurried home saying "Cover me!" Khadijah reassured him: "Allah will never disgrace you. You keep ties of kinship, carry the burdens of the weak and help the deserving."',
    nuzul:'Aisha (may Allah be pleased with her) reports that the first five ayahs of Al-\'Alaq were the first of the Quran to be revealed.',
    ayahs:['96:1-5'], hadith:[H('bukhari',3)]},
   {id:'muddathir',title:'"O you who are covered"',when:'610 CE',
    summary:'After a pause in revelation, the Prophet ﷺ saw the same angel seated between sky and earth. Shaken, he went home and asked to be wrapped up. The command to arise and warn followed. From then on revelation came regularly.',
    nuzul:'Jabir ibn Abdullah narrates that the opening of Al-Muddathir came at this moment, after the pause.',
    ayahs:['74:1-5'], hadith:[H('bukhari',4)]},
   {id:'night',title:'Standing in the night',when:'Early Meccan years',
    summary:'Al-Muzzammil instructed the Prophet ﷺ to stand much of the night in prayer and recite the Quran slowly, as preparation for "a heavy word". Later in the surah the burden was lightened.',
    nuzul:'Aisha explained that night prayer was made obligatory at the start of this surah and the Companions kept it for a year, until Allah revealed the relief at its end.',
    ayahs:['73:1-5','73:20'], hadith:[H('muslim',746)]}
  ],
  quiz:[
   {q:'What were the first ayahs revealed?',o:['Al-Fatihah 1–7','Al-\'Alaq 1–5','Al-Muddathir 1–5'],a:1,e:'Al-\'Alaq 1–5, in the cave of Hira (Bukhari 3).'},
   {q:'Who comforted the Prophet ﷺ after the first revelation?',o:['Abu Bakr','Abu Talib','Khadijah'],a:2,e:'Khadijah reassured him, then took him to Waraqah ibn Nawfal.'}
  ]},

{ id:'call', name:'The Call Goes Public', years:'610–615 CE', age:'40–45', range:[6,30],
  intro:'For about three years the message spread quietly: Khadijah, Ali, Zayd ibn Harithah and Abu Bakr were among the first. Then came the command to warn openly. The short, powerful surahs of this period speak of Allah\'s oneness, the Day of Judgment and care for the poor.',
  stories:[
   {id:'safa',title:'From the hill of Safa',when:'c. 613 CE',
    summary:'Commanded to warn his nearest kin, the Prophet ﷺ climbed Safa and called the clans of Quraysh. "If I told you cavalry were behind this hill, would you believe me?" They said they had only known him to be truthful. When he warned of a severe punishment, his uncle Abu Lahab cursed him.',
    nuzul:'Ibn Abbas reports that 26:214 led to the gathering at Safa, and that Surah Al-Masad was revealed in reply to Abu Lahab\'s words.',
    ayahs:['26:214','111:1-5'], hadith:[H('bukhari',4770)]},
   {id:'duha',title:'"Your Lord has not forsaken you"',when:'Early Mecca',
    summary:'The Prophet ﷺ fell ill and did not rise for night prayer for two or three nights. A woman taunted that his companion had abandoned him. Allah answered with Surah Ad-Duha: the Hereafter is better for you than the first life, and your Lord will give you until you are satisfied.',
    nuzul:'Jundub ibn Sufyan narrates this as the occasion of Ad-Duha.',
    ayahs:['93:1-5'], hadith:[H('bukhari',4950)]},
   {id:'abasa',title:'The blind man who came seeking',when:'Mecca',
    summary:'While the Prophet ﷺ was trying to win over leaders of Quraysh, the blind Companion Abdullah ibn Umm Maktum came asking to be taught. The Prophet ﷺ frowned and turned away. Allah revealed Surah \'Abasa, teaching that the sincere seeker comes first. The Prophet ﷺ honoured him afterward.',
    nuzul:'Aisha reports that \'Abasa was revealed about Ibn Umm Maktum.',
    ayahs:['80:1-10'], hadith:[H('tirmidhi',3331)]},
   {id:'abujahl',title:'"Have you seen the one who forbids?"',when:'Mecca',
    summary:'Abu Jahl swore that if he saw Muhammad ﷺ prostrating at the Ka\'bah he would trample his neck. When he approached, he recoiled in terror. The final ayahs of Al-\'Alaq end with the command "Prostrate and draw near."',
    nuzul:'Abu Hurayrah narrates the incident and the revelation of 96:6-19 about it.',
    ayahs:['96:9-19'], hadith:[H('muslim',2797)]},
   {id:'kawthar',title:'Al-Kawthar',when:'Mecca',
    summary:'Anas reports the Prophet ﷺ raised his head smiling and said a surah had just been revealed to him, then recited Al-Kawthar and described the river in Paradise. The shortest surah answered those who mocked him as "cut off" after his sons died.',
    nuzul:'The occasion involving al-\'As ibn Wa\'il calling him "abtar" is reported in sirah and tafsir works. Its chains are discussed by scholars.',
    ayahs:['108:1-3'], hadith:[H('muslim',400)]}
  ],
  quiz:[
   {q:'Surah Al-Masad was revealed about which person?',o:['Abu Jahl','Abu Lahab','Al-Walid ibn al-Mughirah'],a:1,e:'Abu Lahab cursed the Prophet ﷺ at Safa (Bukhari 4770).'},
   {q:'Surah \'Abasa teaches a lesson about which Companion?',o:['Bilal','Abdullah ibn Umm Maktum','Ammar ibn Yasir'],a:1,e:'The blind Companion Ibn Umm Maktum (Tirmidhi 3331).'}
  ]},

{ id:'persecution', name:'Persecution & Abyssinia', years:'615–619 CE', age:'45–49', range:[31,48],
  intro:'Quraysh turned from mockery to torture, especially of the weak and the enslaved. Some believers migrated to Abyssinia, where a just Christian king gave them protection. Then Banu Hashim were boycotted and confined to a valley for about three years. The surahs of this time tell the stories of earlier prophets who also persevered.',
  stories:[
   {id:'yasir',title:'The family of Yasir',when:'c. 615 CE',
    summary:'Yasir, his wife Sumayyah and their son Ammar were tortured in the heat of Mecca. Sumayyah was killed, the first martyr of Islam. Bilal, under a rock on the burning sand, kept repeating "Ahad, Ahad": One, One.',
    nuzul:'Commentators connect 16:106, which excuses one forced to utter disbelief while the heart rests in faith, with Ammar. The report is in tafsir works and al-Hakim.',
    ayahs:['16:106'], hadith:[S('Sunnah.com search: patience family of Yasir','family of Yasir patience')]},
   {id:'habasha',title:'Refuge with the Negus',when:'615–616 CE',
    summary:'Two groups of believers crossed the Red Sea to Abyssinia. Quraysh sent envoys to demand them back. Ja\'far ibn Abi Talib stood before the Negus, described what Islam had taught them and recited the opening of Surah Maryam. The king wept and refused to hand them over.',
    nuzul:'Surah Maryam, revealed before this migration, became the believers\' introduction to the Christian court.',
    ayahs:['19:16-21'], hadith:[S('Sunnah.com search: Negus (Najashi)','Najashi')]},
   {id:'moon',title:'The moon split',when:'Mecca, before the Hijrah',
    summary:'The people of Mecca asked for a sign, and the moon was seen split into two parts with the mountain between them. Many still called it magic.',
    nuzul:'Ibn Mas\'ud and Anas narrate the event to which Surah Al-Qamar opens.',
    ayahs:['54:1-2'], hadith:[S('Sunnah.com search: moon split','moon split two parts')]},
   {id:'boycott',title:'The boycott in the valley',when:'c. 616–619 CE',
    summary:'Quraysh hung a pact in the Ka\'bah: no trade or marriage with Banu Hashim and Banu al-Muttalib until they gave up Muhammad ﷺ. The clan lived in the valley of Abu Talib for about three years. Hunger was so severe children\'s cries could be heard. The pact finally collapsed through the efforts of a few Meccans.',
    nuzul:'This event is recorded in the sirah (Ibn Ishaq). No specific ayah is linked to it in sound reports.',
    ayahs:[], hadith:[]}
  ],
  quiz:[
   {q:'Who was the first martyr in Islam?',o:['Sumayyah bint Khayyat','Khadijah','Hamzah'],a:0,e:'Sumayyah, mother of Ammar, was killed for her faith in Mecca.'},
   {q:'Which surah did Ja\'far recite before the Negus?',o:['Yusuf','Maryam','Al-Kahf'],a:1,e:'He recited from Surah Maryam; the king wept.'}
  ]},

{ id:'sorrow', name:'Year of Sorrow & the Night Journey', years:'619–621 CE', age:'49–51', range:[49,70],
  intro:'Within a short time the Prophet ﷺ lost Abu Talib, his protector, and Khadijah, his wife of twenty-five years. Seeking support, he went to Ta\'if and was driven out with stones. Then Allah honoured him with the Night Journey to Jerusalem and the ascent through the heavens, where the five daily prayers were given.',
  stories:[
   {id:'abutalib',title:'Abu Talib\'s last moments',when:'c. 619 CE',
    summary:'At his uncle\'s deathbed the Prophet ﷺ urged him to say "La ilaha illa Allah" so he could plead for him. Abu Jahl and another Qurayshi leader pressed him to hold to his fathers\' religion, and he died upon it. The Prophet ﷺ grieved deeply.',
    nuzul:'In Sahih reports, "You cannot guide whom you love, but Allah guides whom He wills" was revealed concerning Abu Talib.',
    ayahs:['28:56'], hadith:[H('bukhari',3884)]},
   {id:'khadijah',title:'Farewell to Khadijah',when:'c. 619 CE',
    summary:'Khadijah, the first to believe and his greatest support, died in Mecca. Years later the Prophet ﷺ still spoke of her with love. Jibril once brought her greetings of peace from her Lord and the glad tidings of a house in Paradise.',
    ayahs:[], hadith:[H('bukhari',3820)]},
   {id:'taif',title:'The hardest day: Ta\'if',when:'c. 619 CE',
    summary:'The leaders of Ta\'if mocked him and set their youths on him, who stoned him until his feet bled. Jibril came with the angel of the mountains, ready to crush the town. The Prophet ﷺ said: "I hope Allah will bring from their descendants people who worship Allah alone."',
    nuzul:'Aisha asked if any day was harder than Uhud; he told her of this day.',
    ayahs:['46:29-31'], hadith:[H('bukhari',3231)], hnote:'Surah Al-Ahqaf mentions jinn listening to the Quran. Some sirah reports link this to the return from Ta\'if; Ibn Abbas\'s narration in Bukhari places a jinn encounter on a journey to Suq Ukaz.'},
   {id:'isra',title:'The Night Journey',when:'c. 620–621 CE',
    summary:'In one night the Prophet ﷺ was taken from Masjid al-Haram to Masjid al-Aqsa, where he led the prophets in prayer, then raised through the seven heavens. He met Adam, Isa, Yahya, Yusuf, Idris, Harun, Musa and Ibrahim (peace be upon them). Fifty prayers were reduced, at Musa\'s urging, to five.',
    nuzul:'The opening ayah of Surah Al-Isra refers to this journey.',
    ayahs:['17:1'], hadith:[H('bukhari',3887)]}
  ],
  quiz:[
   {q:'How many daily prayers were finally prescribed on the Mi\'raj?',o:['Three','Five','Fifty'],a:1,e:'Fifty were reduced to five, which carry the reward of fifty (Bukhari 3887).'},
   {q:'At Ta\'if, what did the Prophet ﷺ ask for the people who stoned him?',o:['Punishment','That their descendants would worship Allah','That the town be crushed'],a:1,e:'He declined the angel\'s offer and hoped for their descendants (Bukhari 3231).'}
  ]},

{ id:'aqabah', name:'Pledges of Aqabah & the Hijrah', years:'621–622 CE', age:'51–53', range:[71,86],
  intro:'At the pilgrimage season, men from Yathrib accepted Islam and pledged themselves to the Prophet ﷺ at Aqabah, twice. Companions began slipping away to Yathrib. Quraysh plotted to kill him, and he left at night with Abu Bakr, hiding three days in the cave of Thawr before reaching the city that would be called al-Madinah.',
  stories:[
   {id:'pledge',title:'The pledge at Aqabah',when:'621–622 CE',
    summary:'Twelve men of the Ansar pledged not to associate anything with Allah, not to steal, commit adultery, kill their children or slander, and not to disobey in what is good. The next year more than seventy came and pledged to protect him as they protected their own families.',
    nuzul:'Ubadah ibn as-Samit, who was present, narrates the terms. The same terms later appear in 60:12.',
    ayahs:['60:12'], hadith:[H('bukhari',18)]},
   {id:'plot',title:'The plot and the escape',when:'Rabi\' al-Awwal, 1 AH / 622 CE',
    summary:'Quraysh agreed that a young man from each clan would strike together. Ali slept in the Prophet\'s ﷺ bed while he left with Abu Bakr. Aisha narrates the whole journey: the provisions Asma tied with her girdle, the guide, and the cave.',
    nuzul:'8:30 recalls that night: "They plan, and Allah plans, and Allah is the best of planners."',
    ayahs:['8:30'], hadith:[H('bukhari',3905)]},
   {id:'thawr',title:'"Allah is with us"',when:'622 CE',
    summary:'In the cave of Thawr the trackers stood at the entrance. Abu Bakr whispered that if one looked down at his feet he would see them. The Prophet ﷺ replied: "What do you think of two, whose third is Allah?"',
    nuzul:'9:40 describes the "second of two" in the cave and the words "Do not grieve; Allah is with us."',
    ayahs:['9:40'], hadith:[H('bukhari',3653)]}
  ],
  quiz:[
   {q:'Where did the Prophet ﷺ and Abu Bakr hide during the Hijrah?',o:['Cave of Hira','Cave of Thawr','Valley of Abu Talib'],a:1,e:'The cave of Thawr, south of Mecca (9:40; Bukhari 3653).'},
   {q:'Who slept in the Prophet\'s ﷺ bed on the night of the Hijrah?',o:['Ali ibn Abi Talib','Zayd ibn Harithah','Abu Bakr'],a:0,e:'Ali stayed behind, then returned the trusts people had left with the Prophet ﷺ.'}
  ]},

{ id:'madinah', name:'Madinah & the Battle of Badr', years:'1–2 AH / 622–624 CE', age:'53–55', range:[87,88],
  intro:'In Madinah the Prophet ﷺ built his mosque, joined the Muhajirun and Ansar in brotherhood and set up the first Muslim community. Al-Baqarah, the longest surah, began to come down: laws of fasting, the qiblah, family and trade. In Ramadan of 2 AH, 313 believers met an army three times their size at Badr.',
  stories:[
   {id:'qiblah',title:'Turning to the Ka\'bah',when:'2 AH',
    summary:'For sixteen or seventeen months the Muslims prayed toward Jerusalem, and the Prophet ﷺ longed to face the Ka\'bah. Then the command came. Al-Bara narrates that a man who had prayed with him passed a mosque mid-prayer and told them; they turned around while still bowing.',
    nuzul:'2:144: "We have certainly seen the turning of your face toward the heaven..."',
    ayahs:['2:142-144'], hadith:[H('bukhari',40)]},
   {id:'fasting',title:'Fasting is prescribed',when:'Sha\'ban 2 AH',
    summary:'The fast of Ramadan was made obligatory. At first, eating was forbidden after one slept. Qays ibn Sirmah, an Ansari, worked all day, fell asleep before eating, and fainted the next noon. Allah eased the rule.',
    nuzul:'Al-Bara narrates that 2:187 ("eat and drink until the white thread of dawn...") was revealed for this.',
    ayahs:['2:183','2:187'], hadith:[H('bukhari',1915)]},
   {id:'badr',title:'The Day of Criterion: Badr',when:'17 Ramadan, 2 AH',
    summary:'Out to intercept a Qurayshi caravan, the Muslims instead met its armed escort. The Prophet ﷺ prayed through the night. Allah sent help with angels and the believers won. Seventy Meccan leaders, Abu Jahl among them, fell.',
    nuzul:'Surah Al-Anfal was revealed about Badr. Umar narrates the Prophet\'s ﷺ prayer, the help of angels (8:9) and the ayahs about the prisoners (8:67-69).',
    ayahs:['8:9','8:67-69'], hadith:[H('muslim',1763)]}
  ],
  quiz:[
   {q:'Toward which city did Muslims pray before the qiblah changed?',o:['Mecca','Jerusalem','Ta\'if'],a:1,e:'Toward Bayt al-Maqdis for 16–17 months (Bukhari 40).'},
   {q:'Which surah was revealed mainly about Badr?',o:['Al-Anfal','Al-Ahzab','Al-Fath'],a:0,e:'Al-Anfal (8), "The Spoils of War".'}
  ]},

{ id:'trials', name:'Uhud & the Trench', years:'3–5 AH / 625–627 CE', age:'55–58', range:[89,92],
  intro:'Quraysh returned for revenge. At Uhud the archers left their post and the Muslims suffered heavy losses, including Hamzah. Banu an-Nadir broke their treaty and were exiled. Then a coalition of ten thousand besieged Madinah, and the believers dug a trench. Al Imran, Al-Ahzab, An-Nisa and Al-Hashr carry the lessons.',
  stories:[
   {id:'uhud',title:'The archers on the hill',when:'Shawwal, 3 AH',
    summary:'The Prophet ﷺ posted fifty archers on a hill and told them not to move whatever happened. When the Meccans fled, most of them left to collect spoils. Khalid ibn al-Walid\'s cavalry swept round the hill. The Prophet ﷺ was wounded and Hamzah was martyred.',
    nuzul:'Al Imran 3:121-175 reflects on Uhud. Jabir said 3:122, about two groups who nearly lost heart, was revealed about his people, Banu Salimah, and Banu Harithah.',
    ayahs:['3:121-122','3:152'], hadith:[S('Sunnah.com search: Banu Salimah and Banu Harithah','Bani Salima Bani Haritha')]},
   {id:'martyrs',title:'"Do not think of them as dead"',when:'After Uhud',
    summary:'Asked about the ayah on those killed in Allah\'s way, the Prophet ﷺ explained that their souls live in green birds in Paradise.',
    nuzul:'3:169: "Do not think of those killed in the way of Allah as dead. Rather, they are alive with their Lord."',
    ayahs:['3:169-171'], hadith:[H('muslim',1887)]},
   {id:'wine',title:'Wine poured into the streets',when:'c. 3–4 AH',
    summary:'Alcohol was forbidden in stages: first a caution (2:219), then no prayer while intoxicated (4:43), then a final prohibition. Anas was pouring drinks at a gathering when the announcer called out; they emptied the jars so the lanes of Madinah ran with it.',
    nuzul:'5:90-91 was the final word on intoxicants.',
    ayahs:['2:219','4:43','5:90-91'], hadith:[S('Sunnah.com search: Anas, wine flowed in the streets of Madinah','wine flowed streets Medina Anas')]},
   {id:'trench',title:'The Trench',when:'Shawwal, 5 AH',
    summary:'Following Salman al-Farisi\'s suggestion, the Muslims dug a trench across the open northern side of Madinah in bitter cold and hunger. The siege lasted weeks. Then a fierce wind tore the coalition\'s camp apart and they left.',
    nuzul:'Al-Ahzab 33:9-27 describes the siege: "when they came at you from above you and from below you, and eyes shifted and hearts reached the throats."',
    ayahs:['33:9-11'], hadith:[S('Sunnah.com search: digging the trench','dig trench Khandaq')]}
  ],
  quiz:[
   {q:'Why did the tide turn against the Muslims at Uhud?',o:['They ran out of water','Most archers left their post','They were outnumbered at the start'],a:1,e:'Most archers left to collect spoils, opening the flank (3:152).'},
   {q:'Whose idea was the trench?',o:['Salman al-Farisi','Umar ibn al-Khattab','Sa\'d ibn Mu\'adh'],a:0,e:'Salman al-Farisi suggested a Persian defence.'}
  ]},

{ id:'community', name:'A Community Takes Shape', years:'5–6 AH / 626–628 CE', age:'58–59', range:[93,110],
  intro:'Madinah\'s society was being built ayah by ayah: manners, marriage and divorce, rules of evidence, the hypocrites exposed, and the household of the Prophet ﷺ. Many short Madinan surahs and An-Nur, Al-Mujadilah and Al-Hujurat belong to these years.',
  stories:[
   {id:'ifk',title:'The slander against Aisha',when:'c. 5–6 AH',
    summary:'Returning from an expedition, Aisha was left behind while searching for a lost necklace and was brought back by the Companion Safwan. Hypocrites spread a lie. For a month the Prophet ﷺ received no revelation on it and Aisha wept until she thought her heart would break. Then Allah declared her innocence.',
    nuzul:'Aisha narrates in detail how An-Nur 24:11-20 was revealed in her defence.',
    ayahs:['24:11-20'], hadith:[H('bukhari',4750)]},
   {id:'khawlah',title:'The woman who pleaded',when:'Madinah',
    summary:'Khawlah bint Tha\'labah\'s husband had divorced her with an old pagan formula ("You are to me like my mother\'s back"). She came to the Prophet ﷺ and argued her case, complaining to Allah. Aisha, in the same room, could not hear all she said, yet Allah heard her from above the seven heavens.',
    nuzul:'Al-Mujadilah ("She Who Disputes") opens with her case and abolishes that form of divorce.',
    ayahs:['58:1-4'], hadith:[S('Sunnah.com search: Allah hears all voices (Aisha)','hearing encompasses all voices')]},
   {id:'hijab',title:'Manners in the Prophet\'s ﷺ house',when:'5 AH',
    summary:'At the wedding meal for Zaynab bint Jahsh, some guests stayed long after eating while the Prophet ﷺ waited for them to leave. Allah revealed how to enter his house and speak to his wives.',
    nuzul:'Anas, who was serving that day, narrates that 33:53 was revealed then.',
    ayahs:['33:53'], hadith:[S('Sunnah.com search: Anas, verse of hijab, Zaynab','verse of Hijab Zainab Anas')]}
  ],
  quiz:[
   {q:'Which surah declares Aisha\'s innocence?',o:['An-Nur','Al-Ahzab','Al-Hujurat'],a:0,e:'An-Nur 24:11-20 (Bukhari 4750).'},
   {q:'Surah Al-Mujadilah opens with whom?',o:['A woman pleading her case','A delegation from Yemen','A hypocrite\'s plot'],a:0,e:'Khawlah bint Tha\'labah, whose complaint Allah heard.'}
  ]},

{ id:'victory', name:'Hudaybiyyah to the Conquest', years:'6–8 AH / 628–630 CE', age:'59–61', range:[111,111],
  intro:'The Prophet ﷺ set out for Umrah with 1,400 Companions and was stopped at Hudaybiyyah. The treaty seemed a setback, yet Allah called it a clear victory. Letters went to emperors, Khaybar was taken, and in 8 AH Mecca opened almost without bloodshed.',
  stories:[
   {id:'hudaybiyyah',title:'"A clear victory"',when:'Dhul-Qa\'dah, 6 AH',
    summary:'The terms looked harsh: return this year, give back Meccans who came to Madinah. Umar was troubled. On the road home the Prophet ﷺ said: "Tonight a surah was revealed to me that is dearer to me than all the sun rises over," and recited Al-Fath.',
    nuzul:'Umar narrates that Al-Fath came on the return from Hudaybiyyah. 48:18 honours the pledge under the tree (Bay\'at ar-Ridwan).',
    ayahs:['48:1-3','48:18'], hadith:[H('bukhari',4177)]},
   {id:'letters',title:'Letters to Heraclius',when:'7 AH',
    summary:'The Prophet ﷺ wrote to rulers inviting them to Islam. In Syria, Heraclius questioned Abu Sufyan, then still an enemy, about the Prophet ﷺ and concluded he must be a true prophet. The letter quoted an ayah of Al Imran.',
    nuzul:'The letter cites 3:64: "Come to a word that is equitable between us and you..."',
    ayahs:['3:64'], hadith:[H('bukhari',7)]},
   {id:'conquest',title:'"Truth has come"',when:'Ramadan, 8 AH',
    summary:'After Quraysh\'s allies broke the treaty, ten thousand marched on Mecca. The city surrendered. The Prophet ﷺ entered with his head bowed, knocked down the 360 idols around the Ka\'bah with a stick and forgave his former enemies.',
    nuzul:'Ibn Mas\'ud narrates he recited 17:81 as the idols fell: "Truth has come and falsehood has vanished."',
    ayahs:['17:81'], hadith:[S('Sunnah.com search: Truth has come, idols around the Ka\'bah','idols around the Kaba truth has come')]}
  ],
  quiz:[
   {q:'What did Allah call the Treaty of Hudaybiyyah?',o:['A clear victory','A trial','A delay'],a:0,e:'"Indeed, We have given you a clear victory" (48:1; Bukhari 4177).'},
   {q:'Which ayah did the Prophet ﷺ recite while breaking the idols?',o:['17:81','110:1','2:255'],a:0,e:'"Truth has come and falsehood has vanished" (17:81).'}
  ]},

{ id:'farewell', name:'Tabuk, the Farewell Hajj & Return to Allah', years:'9–11 AH / 630–632 CE', age:'61–63', range:[112,114],
  intro:'Delegations came from across Arabia. The Prophet ﷺ led a hard expedition to Tabuk in summer heat. In 10 AH he performed his only Hajj and gave his farewell sermon. Months later, in Rabi\' al-Awwal 11 AH, he passed away in Aisha\'s room, aged sixty-three. Al-Ma\'idah, At-Tawbah and An-Nasr are among the last revealed.',
  stories:[
   {id:'tabuk',title:'The three who stayed behind',when:'Rajab, 9 AH',
    summary:'Ka\'b ibn Malik had every means to join the march to Tabuk but kept delaying until the army had gone. He would not lie when the Prophet ﷺ returned. For fifty days no one spoke to him, until the earth felt narrow despite its vastness. Then Allah accepted the repentance of the three.',
    nuzul:'Ka\'b narrates the whole story himself. 9:117-118 was revealed about him and his two companions.',
    ayahs:['9:117-119'], hadith:[H('bukhari',4418)]},
   {id:'voices',title:'"Do not raise your voices"',when:'9 AH',
    summary:'When the delegation of Banu Tamim came, Abu Bakr and Umar disagreed in front of the Prophet ﷺ over who should lead them and their voices rose. Allah revealed the opening of Al-Hujurat. Afterwards Umar spoke so softly the Prophet ﷺ had to ask him to repeat himself.',
    nuzul:'Ibn Abi Mulaykah narrates that 49:2 came down about this.',
    ayahs:['49:1-2'], hadith:[H('bukhari',4845)]},
   {id:'arafah',title:'"Today I have perfected your religion"',when:'9 Dhul-Hijjah, 10 AH',
    summary:'On the Day of Arafah of the Farewell Hajj, a Friday, the Prophet ﷺ addressed the believers. A Jewish man later told Umar that had such an ayah come to them, they would have taken its day as a festival. Umar named the day and place it was revealed.',
    nuzul:'5:3 was revealed at Arafah, the Friday of the Farewell Hajj.',
    ayahs:['5:3'], hadith:[H('bukhari',45)]},
   {id:'nasr',title:'When the help of Allah comes',when:'10–11 AH',
    summary:'Umar asked the senior Companions about Surah An-Nasr; most said it commanded praise after victory. Young Ibn Abbas said it was a sign that the Prophet\'s ﷺ time was near, and Umar agreed. In Rabi\' al-Awwal 11 AH he passed away. Abu Bakr steadied the people: "Whoever worshipped Muhammad, Muhammad has died; whoever worships Allah, Allah is Ever-Living," and recited 3:144.',
    ayahs:['110:1-3','3:144'], hadith:[S('Sunnah.com search: Ibn Abbas, Surat an-Nasr, Umar','Ibn Abbas Umar idha jaa nasrullah'),S('Sunnah.com search: Abu Bakr, whoever worshipped Muhammad','whoever worshipped Muhammad')]}
  ],
  quiz:[
   {q:'Where was "Today I have perfected for you your religion" revealed?',o:['Madinah','Arafah','Tabuk'],a:1,e:'At Arafah, on a Friday, during the Farewell Hajj (Bukhari 45).'},
   {q:'What did Ibn Abbas understand from Surah An-Nasr?',o:['A new battle was coming','The Prophet\'s ﷺ time was near','Mecca would be conquered again'],a:1,e:'Umar agreed with his reading.'}
  ]}
];

