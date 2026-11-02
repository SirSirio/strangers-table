(() => {
// Ideas for the word giver when their mind goes blank.
const PROMPTS = [
  "A food that doesn't exist anywhere else",
  "Something your grandma always says",
  "A word with no English translation",
  "A friendly insult",
  "Slang only your friends use",
  "A word for a very specific feeling",
  "Something you'd shout at a football match",
  "A word that sounds funny to foreigners",
  "What you call someone who's always late",
  "Something people say when it's too hot",
  "A word for being a bit drunk",
  "Something you'd say to a crying kid",
  "A word for a lazy day",
  "What your mum shouts when dinner's ready",
];

// Real words for tables where nobody can think of one.
// Kept short and dictionary-like so they blend in with the fakes.
const DECK = [
  { word: "kilig", lang: "Tagalog", meaning: "The giddy rush you feel when your crush notices you" },
  { word: "gigil", lang: "Tagalog", meaning: "The urge to squeeze something unbearably cute" },
  { word: "greng jai", lang: "Thai", meaning: "Not wanting to bother anyone, even when you need help" },
  { word: "jayus", lang: "Indonesian", meaning: "A joke so unfunny that you can't help laughing" },
  { word: "nhậu", lang: "Vietnamese", meaning: "Drinking with friends, always with snacks on the table" },
  { word: "lepak", lang: "Malay", meaning: "Hanging out and doing nothing in particular" },
  { word: "Torschlusspanik", lang: "German", meaning: "The fear that time is running out to do the big things in life" },
  { word: "Backpfeifengesicht", lang: "German", meaning: "A face that's begging to be slapped" },
  { word: "Fernweh", lang: "German", meaning: "An ache to be somewhere far away" },
  { word: "abbiocco", lang: "Italian", meaning: "The drowsiness that hits after a big meal" },
  { word: "sobremesa", lang: "Spanish", meaning: "Staying at the table chatting long after the meal is over" },
  { word: "tsundoku", lang: "Japanese", meaning: "Buying books and letting them pile up unread" },
  { word: "age-otori", lang: "Japanese", meaning: "Looking worse after a haircut" },
  { word: "utepils", lang: "Norwegian", meaning: "A beer enjoyed outside in the sun" },
  { word: "tartle", lang: "Scots", meaning: "Hesitating because you forgot someone's name while introducing them" },
  { word: "pochemuchka", lang: "Russian", meaning: "Someone who asks way too many questions" },
  { word: "shemomedjamo", lang: "Georgian", meaning: "Eating past full because the food is just that good" },
  { word: "hiraeth", lang: "Welsh", meaning: "Homesickness for a home you can't go back to" },
  { word: "gezellig", lang: "Dutch", meaning: "The warm feeling of being somewhere cosy with good people" },
  { word: "nunchi", lang: "Korean", meaning: "The skill of reading the mood in a room" },
];

// The app adds these when a small table would otherwise have too few options.
const DECOYS = [
  "A small knife used only for mangoes",
  "The cousin you only see at weddings",
  "The last bus home after midnight",
  "A grumpy old fisherman",
  "The gap between your two front teeth",
  "A souvenir nobody actually wants",
  "A dog that follows strangers home",
  "The sound of rain on a tin roof",
  "A person who always arrives late",
  "A sweet bread eaten at Easter",
  "Wearing socks with sandals",
  "The first sip of coffee in the morning",
  "An argument about who pays the bill",
  "A boat used for river fishing",
  "A song everyone sings at weddings",
  "The sticky bit at the bottom of a soda can",
];

window.FT_DATA = { PROMPTS, DECK, DECOYS };
})();
