/* Single Select Options Count

0 bits → 1 option
1 bit → 2 options
2 bits → 3–4 options
3 bits → 5–8 options
4 bits → 9–16 options
5 bits → 17–32 options
6 bits → 33–64 options
7 bits → 65–128 options
8 bits → 129–256 options

*/

export type AttributesCategoryType = "single" | "multi";

export interface HashCode2 {
  type: AttributesCategoryType;
  key: string;
  options: string[];
  emojis: string[];
}

export type AttributesSchema = HashCode2[];

export const ATTRIBUTES_SCHEMA: AttributesSchema = [
  {
    // 3 Bits | 8 Options
    type: "single",
    key: "house",
    options: [
      "None",
      "Lyrex",
      "Aerostica",
      "Winnntia",
      "Helltica",
      "Boabi",
      "Rosenvi",
      "Vashenti",
    ],
    emojis: [
      "\u008e", // "None",
      "\u0129", // Lyrex
      "\u012c", // Aerostica
      "\u012a", // Winnntia
      "\u012e", // Helltica
      "\u012b", // Boabi
      "\u012d", // Rosenvi
      "\u0149", // Vashenti
    ],
  },
  {
    // 5 Bits | 22 Options
    type: "single",
    key: "rose",
    options: [
      "Avatch", //Discipline, Ethereal, Equity
      "Biveech", //Discipline, Humanity, Equity
      "Cealtean", //Courage, Ethereal, Wisdom
      "Devauntt", //Discipline, Ethereal, Humanity
      "Ecchale", //Discipline, Ethereal, Wisdom
      "Fyulle", //Discipline, Equity, Wisdom
      "Heubane", //Discipline, Courage, Humanity
      "Ikkleen", //Ethereal, Courage, Equity
      "Kychain", //Humanity, Courage, Equity
      "Meaacub", //Humanity, Courage, Wisdom
      "Ogyann", //Discipline, Courage, Equity
      "Pezzean", //Ethereal, Courage, Humanity
      "Qouvena", //Wisdom, Equity, Humanity
      "Rahhven", //Ethereal, Equity, Wisdom
      "Sciiabe", //Discipline, Courage, Wisdom
      "Taraan", //Discipline, Humanity, Wisdom
      "Uaaten", //Courage, Equity, Wisdom
      "Vaciian", //Discipline, Courage, Ethereal
      "Xertav", //Ethereal, Wisdom, Humanity
      "Yrotcen", //Ethereal, Equity, Humanity
      "None",
    ],
    emojis: [
      "\u0115", // "avatch",
      "\u0116", // "biveech",
      "\u0117", // "cealtean",
      "\u0118", // "devauntt",
      "\u0119", // "ecchale",
      "\u011a", // "fyulle",
      "\u011b", // "heubane",
      "\u011c", // "ikkleen",
      "\u011d", // "kychain",
      "\u011e", // "meaacub",
      "\u011f", // "ogyann",
      "\u0120", // "pezzean",
      "\u0121", // "qouvena",
      "\u0122", // "rahhven",
      "\u0123", // "sciiabe",
      "\u0124", // "taraan",
      "\u0125", // "uaaten",
      "\u0126", // "vaciian",
      "\u0127", // "xertav",
      "\u0128", // "yrotcen",
      "\u008e", // "None",
    ],
  },
  {
    key: "pronouns",
    type: "multi",
    options: ["She/her", "He/him", "They/them", "Other"],
    emojis: [
      "", // "She/her"
      "", // "He/him"
      "", // "They/them"
      "", // "Other"
    ],
  },
  {
    key: "onlineBoundaries",
    type: "multi",
    options: [
      "Respect for Privacy",
      "No Pressure to Reply",
      "Clear Intentions",
      "No Unsolicited Explicit Content",
      "Respectful Disagreement",
      "Consent Before Personal Questions",
    ],
    emojis: [
      "🔒", // Respect for Privacy
      "⏳", // No Pressure to Reply
      "🎯", // Clear Intentions
      "🚫", // No Unsolicited Explicit Content
      "🤝", // Respectful Disagreement
      "🙋", // Consent Before Personal Questions
    ],
  },
  {
    key: "interests",
    type: "multi",
    options: [
      "Writing",
      "Reading",
      "Poetry",
      "Photography",
      "Painting",
      "Music",
      "Film",
      "Gaming",
      "Technology",
      "Science",
      "Philosophy",
      "Psychology",
      "History",
      "Nature",
      "Travel",
      "Cooking",
      "Fitness",
      "Fashion",
      "Design",
      "Theater",
      "Dancing",
      "Gardening",
      "Volunteering",
      "Animals",
      "Outdoor Adventures",
    ],
    emojis: [
      "✍️", // "Writing",
      "📖", // "Reading",
      "📝", // "Poetry",
      "📸", // "Photography",
      "🎨", // "Painting",
      "🎵", // "Music",
      "🎬", // "Film",
      "🎮", // "Gaming",
      "💻", // "Technology",
      "🔬", // "Science",
      "🤔", // "Philosophy",
      "🧠", // "Psychology",
      "🏺", // "History",
      "🌳", // "Nature",
      "✈️", // "Travel",
      "🍳", // "Cooking",
      "🏋️‍♂️", // "Fitness",
      "👗", // "Fashion",
      "🖌", // "Design",
      "🎭", // "Theater",
      "💃", // "Dancing",
      "🌱", // "Gardening",
      "🤝", // "Volunteering",
      "🐾", // "Animals",
      "🏕", // "Outdoor Adventures"
    ],
  },
  {
    key: "conversationInvitations",
    type: "multi",
    options: [
      "Ask About My Projects",
      "Ask About My Hobbies",
      "Ask About My Favorite Places",
      "Ask About My Dreams",
      "Ask About My Music",
      "Ask About My Stories",
      "Ask About My Collections",
      "Ask About My Movies & Shows",
      "Ask About My Ideas",
      "Ask About My Pets",
      "Ask About My Latest Discovery",
      "Ask About My Job",
    ],
    emojis: ["", "", "", "", "", "", "", "", "", ""],
  },
  {
    key: "personalGrowth",
    type: "multi",
    options: [
      "Building Confidence",
      "Emotional Growth",
      "Learning New Skills",
      "Creative Expression",
      "Building Community",
      "Finding Balance",
      "Exploring Identity",
      "Developing Friendships",
      "Improving Communication",
      "Finding Purpose",
      "Trying New Experiences",
      "Building a Meaningful Life",
    ],
    emojis: [
      "💪", // "Building Confidence",
      "🌱", // "Emotional Growth",
      "📚", // "Learning New Skills",
      "🎨", // "Creative Expression",
      "🏘", // "Building Community",
      "⚖", // "Finding Balance",
      "🧩", // "Exploring Identity",
      "🤝", // "Developing Friendships",
      "🗣", // "Improving Communication",
      "🌟", // "Finding Purpose",
      "🎢", // "Trying New Experiences",
      "🏆", // "Building a Meaningful Life"
    ],
  },
  {
    // 4 Bits | 13 Options
    type: "single",
    key: "hair",
    options: [
      "None",
      "Blonde",
      "Dirty Blonde",
      "Brown",
      "Black",
      "Grey/Silver",
      "Auburn",
      "Red",
      "Blue",
      "Pink",
      "Green",
      "Orange",
      "Purple",
    ],
    emojis: [
      "⚪", // "None",
      "👑", // "Blonde",
      "🎩", // "Dirty Blonde",
      "👢", // "Brown",
      "🕶", // "Black",
      "🥽", // "Grey/Silver",
      "🧣", // "Auburn",
      "🪭", // "Red",
      "👖", // "Blue",
      "👘", // "Pink",
      "🧢", // "Green",
      "👒", // "Orange",
      "👛", // "Purple",
    ],
  },
  {
    // 3 Bits | 7 Options
    type: "single",
    key: "grooming",
    options: [
      "None",
      "Shaved Below the Nose",
      "Shaved Below the Chin",
      "Groomed in Pelvic & Face",
      "Shaved Pelvic",
      "Groomed Pelvic",
      "Full Natural, No Shave",
    ],
    emojis: [
      "⚪", // "None",
      "🟰", // "Shaved Below the Nose",
      "➖", // "Shaved Below the Chin",
      "➗", // "Groomed in Pelvic & Face",
      "✖", // "Shaved Pelvic",
      "➕", // "Groomed Pelvic",
      "♾", // "Full Natural, No Shave",
    ],
  },
  {
    // 3 Bits | 7 Options
    type: "single",
    key: "frequency", // Sexual Frequency
    options: [
      "None",
      "Light",
      "Moderate",
      "Average",
      "Often",
      "High",
      "Extreme",
    ],
    emojis: [
      "⚪", // "None",
      "↖", // "Light",
      "↩", // "Moderate",
      "↔", // "Average",
      "↗", // "Often",
      "↕", // "High",
      "⬆", // "Extreme",
    ],
  },
  {
    // 3 Bits | 6 Options
    type: "single",
    key: "kids",
    options: [
      "None",
      "Don't Want",
      "Open to Kids",
      "Want Kids",
      "Have Kids Don't Want More",
      "Have Kids Want More",
    ],
    emojis: [
      "⚪", // "None",
      "🔴", //"Don't Want",
      "🟠", //"Open to Kids",
      "🟡", //"Want Kids",
      "🟣", //"Have Kids Don't Want More",
      "🔵", //"Have Kids Want More"
    ],
  },
  {
    // 3 Bits | 7 Options
    type: "single",
    key: "education",
    options: [
      "None",
      "High School",
      "Trade",
      "Associates",
      "Bachelors",
      "Masters",
      "Doctorate",
    ],
    emojis: ["⚪", "📔", "🧰", "📚", "📗", "📘", "📙"],
  },
  {
    // 3 Bits | 7 Options
    type: "multi",
    key: "bond", // How someone bonds emotionally
    options: [
      "None",
      "Deep Conversations",
      "Emotional Intimacy",
      "Intellectual Connection",
      "Shared Experiences",
      "Playful Connection",
      "Creative Connection",
      "Spiritual Connection",
      "Physical Affection",
      "Companionship",
      "Mutual Growth",
      "Quiet Togetherness",
      "Independent Connection",
    ],
    emojis: [
      "⚪",
      "❤",
      "💜",
      "🧡",
      "💚",
      "💛",
      "🩵",
      "💙",
      "🖤",
      "🤍",
      "💖",
      "🩷",
      "💫",
    ],
  },
  {
    // 4 Bits | 11 Options
    type: "single",
    key: "dietary",
    options: [
      "None",
      "Vegan",
      "Vegetarian",
      "Pescatarian",
      "Kosher",
      "Halal",
      "Carnivore",
      "Omnivore",
      "Paleo",
      "Macro Counter",
      "Other",
    ],
    emojis: [
      "⚪", // "None",
      "🍈", // "Vegan",
      "🍐", // "Vegetarian",
      "🐟", // "Pescatarian",
      "🧂", // "Kosher",
      "🐏", // "Halal",
      "", // "Carnivore",
      "🌶", // "Omnivore",
      "🍎", // "Paleo",
      "🫐", // "Macro Counter",
      "🍋‍🟩", // "Other",
    ],
  },
  {
    key: "socialEnergy",
    type: "single",
    options: [
      "Introverted",
      "Mostly Introverted",
      "Ambivert",
      "Mostly Extroverted",
      "Extroverted",
    ],
    emojis: [
      "🦥", // "Introverted",
      "🧍‍♂️", // "Mostly Introverted",
      "🧍‍♀️", // "Ambivert",
      "🧑‍🤝‍🧑", // "Mostly Extroverted",
      "🤩", // "Extroverted"
    ],
  },
  {
    key: "astrology",
    type: "single",
    options: [
      "Aries",
      "Taurus",
      "Gemini",
      "Cancer",
      "Leo",
      "Virgo",
      "Libra",
      "Scorpio",
      "Sagittarius",
      "Capricorn",
      "Aquarius",
      "Pisces",
    ],
    emojis: [
      "♈", // "Aries",
      "♉", // "Taurus",
      "♊", // "Gemini",
      "♋", // "Cancer",
      "♌", // "Leo",
      "♍", // "Virgo",
      "♎", // "Libra",
      "♏", // "Scorpio",
      "♐", // "Sagittarius",
      "♑", // "Capricorn",
      "♒", // "Aquarius",
      "♓", // "Pisces"
    ],
  },
  {
    // 6 Bits | 54 Options
    type: "single",
    key: "height",
    options: [
      "None", // 1
      "4\' 0\"", // 2
      "4\' 1\"", // 3
      "4\' 2\"", // 4
      "4\' 3\"", // 5
      "4\' 4\"", // 6
      "4\' 5\"", // 7
      "4\' 6\"", // 8
      "4\' 7\"", // 9
      "4\' 8\"", // 10
      "4\' 9\"", // 11
      "4\' 10\"", // 12
      "4\' 11\"", // 13
      "5\' 0\"", // 14
      "5\' 1\"", // 15
      "5\' 2\"", // 16
      "5\' 3\"", // 17
      "5\' 4\"", // 18
      "5\' 5\"", // 19
      "5\' 6\"", // 20
      "5\' 7\"", // 21
      "5\' 8\"", // 22
      "5\' 9\"", // 23
      "5\' 10\"", // 24
      "5\' 11\"", // 25
      "6\' 0\"", // 27
      "6\' 1\"", // 28
      "6\' 2\"", // 29
      "6\' 3\"", // 30
      "6\' 4\"", // 32
      "6\' 5\"", // 33
      "6\' 6\"", // 34
      "6\' 7\"", // 35
      "6\' 8\"", // 36
      "6\' 9\"", // 37
      "6\' 10\"", // 38
      "6\' 11\"", // 39
      "7\' 0\"", // 40
      "7\' 0\"", // 41
      "7\' 0\"", // 42
      "7\' 1\"", // 43
      "7\' 2\"", // 44
      "7\' 3\"", // 45
      "7\' 4\"", // 46
      "7\' 5\"", // 47
      "7\' 6\"", // 48
      "7\' 7\"", // 49
      "7\' 8\"", // 50
      "7\' 9\"", // 51
      "7\' 10\"", // 52
      "7\' 11\"", // 53
      "8\' 0\"", // 53
    ],
    emojis: [
      "⚪", // 1
      "🧑‍⚕️", // 2
      "🧑‍🎓", // 3
      "🧑‍🏫", // 4
      "🧑‍⚖️", // 5
      "🧑‍🌾", // 6
      "🧑‍🍳", // 7
      "🧑‍🔧", // 8
      "🧑‍🏭", // 9
      "🧑‍💼", // 10
      "🧑‍🔬", // 11
      "🧑‍💻", // 12
      "🧑‍🎤", // 13
      "🧑‍🎤", // 14
      "🧑‍✈️", // 15
      "🧑‍🚀", // 16
      "🧑‍🚒", // 17
      "👮", // 18
      "🕵", // 19
      "💂", // 20
      "👷", // 21
      "🫅", // 22
      "🥷", // 23
      "👳", // 24
      "🤵", // 25
      "👰", // 26
      "🎅", // 27
      "🦸", // 28
      "🦹", // 29
      "🧙", // 30
      "🧚", // 32
      "🧛", // 33
      "🧜", // 34
      "🧝", // 35
      "🧞", // 36
      "🧟", // 37
      "🤹", // 38
      "🤽", // 39
      "🤼", // 40
      "🤸", // 41
      "🚴", // 42
      "🏋", // 43
      "🏄", // 44
      "🤺", // 45
      "🏇", // 46
      "⛷", // 47
      "🏂", // 48
      "🚣", // 49
      "🤾", // 51
      "🫂", // 52
      "🧖", // 53
      "💆", // 54
    ],
  },
  {
    // 3 Bits | 5 Options
    type: "multi",
    key: "lovable",
    options: ["None", "Physical", "Presence", "Giving", "Verbal", "Actions"],
    emojis: [
      "⚪", // None
      "🤝", // Physical
      "⏲", // Presence
      "🎁", // Giving
      "💬", // Verbal
      "🎭", // Actions
    ],
  },
  {
    key: "communicationNeeds",
    type: "multi",
    options: [
      "Consistent Contact",
      "Quality Over Quantity",
      "Directness",
      "Gentle Honesty",
      "Reassurance",
      "Personal Space",
      "Thoughtful Replies",
      "Emotional Openness",
      "Spontaneity",
      "Scheduled Check-ins",
    ],
    emojis: [
      "📞", // Consistent Contact
      "⏱", // Quality Over Quantity
      "💬", // Directness
      "🤫", // Gentle Honesty
      "🛡", // Reassurance
      "🚪", // Personal Space
      "✍️", // Thoughtful Replies
      "❤️", // Emotional Openness
      "🎉", // Spontaneity
      "📅", // Scheduled Check-ins
    ],
  },
  {
    // 7 Bits | 101 Options
    type: "single",
    key: "weight",
    options: [
      "95",
      "100",
      "105",
      "110",
      "115",
      "120",
      "125",
      "130",
      "135",
      "140",
      "145",
      "150",
      "155",
      "160",
      "165",
      "170",
      "175",
      "180",
      "185",
      "190",
      "195",
      "200",
      "205",
      "210",
      "215",
      "220",
      "225",
      "230",
      "235",
      "240",
      "245",
      "250",
      "255",
      "260",
      "265",
      "270",
      "275",
      "280",
      "285",
      "290",
      "295",
      "300",
      "305",
      "310",
      "315",
      "320",
      "325",
      "330",
      "335",
      "340",
      "345",
      "350",
      "355",
      "360",
      "365",
      "370",
      "375",
      "380",
      "385",
      "390",
      "395",
      "400",
      "405",
      "410",
      "415",
      "420",
      "425",
      "430",
      "435",
      "440",
      "445",
      "450",
      "455",
      "460",
      "465",
      "470",
      "475",
      "480",
      "485",
      "490",
      "495",
      "500",
      "505",
      "510",
      "515",
      "520",
      "525",
      "530",
      "535",
      "540",
      "545",
      "550",
      "555",
      "560",
      "565",
      "570",
      "575",
      "580",
      "585",
      "590",
      "595",
    ],
    emojis: [],
  },
  {
    key: "lifestyle",
    type: "multi",
    options: [
      "Early Bird",
      "Night Owl",
      "Active Lifestyle",
      "Homebody",
      "Frequent Traveler",
      "Pet Friendly",
      "Family Oriented",
      "Career Focused",
      "Community Oriented",
      "Outdoorsy",
    ],
    emojis: ["", "", "", "", "", "", "", "", "", ""],
  },
  {
    key: "discoveryGoals",
    type: "multi",
    options: [
      "Find New Friends",
      "Find a Partner",
      "Meet Local People",
      "Find Creative Partners",
      "Join Groups",
      "Explore New Hobbies",
      "Find Conversation",
      "Build Community",
    ],
    emojis: ["", "", "", "", "", "", "", ""],
  },
  {
    key: "dealbreakers",
    type: "multi",
    options: [
      "Smoking",
      "Recreational Drug Use",
      "Different Family Goals",
      "Different Relationship Structure",
      "Long Distance",
      "Incompatible Availability",
      "Different Religious Practice",
      "Different Political Values",
      "Different Communication Expectations",
      "Not Ready to Meet",
    ],
    emojis: ["", "", "", "", "", "", "", "", "", ""],
  },
  {
    key: "preferredConnection",
    type: "multi",
    options: [
      "Chat First",
      "Friendship First",
      "Dates First",
      "Shared Interests First",
      "Activity First",
      "Conversation First",
      "Group First",
      "Creative Collaboration First",
      "No Fixed Preference",
    ],
    emojis: ["", "", "", "", "", "", "", "", "", ""],
  },
  {
    key: "affectionStyle",
    type: "multi",
    options: [
      "Verbal Warmth",
      "Thoughtful Gestures",
      "Being Present",
      "Encouragement",
      "Shared Rituals",
      "Practical Help",
      "Celebrating Wins",
      "Checking In",
    ],
    emojis: ["", "", "", "", "", "", "", ""],
  },
  {
    key: "everydayRhythm",
    type: "multi",
    options: [
      "Slow Mornings",
      "Busy Days",
      "Quiet Nights",
      "Spontaneous Plans",
      "Planned Outings",
      "Small Gatherings",
      "Large Gatherings",
      "Solo Recharge",
    ],
    emojis: ["", "", "", "", "", "", "", ""],
  },

  {
    key: "favoriteSetting",
    type: "multi",
    options: [
      "Bookstore",
      "Coffee Shop",
      "Beach",
      "Forest",
      "Museum",
      "City Streets",
      "Mall",
      "Home",
      "Concert",
      "Park",
      "Mountain",
    ],
    emojis: ["", "", "", "", "", "", "", "", "", "", ""],
  },
  {
    key: "conversationApproach",
    type: "multi",
    options: [
      "Ask Questions",
      "Tell Stories",
      "Listen First",
      "Debate Ideas",
      "Exchange Recommendations",
      "Share Memories",
      "Make Jokes",
      "Brainstorm",
    ],
    emojis: ["", "", "", "", "", "", "", ""],
  },
];
