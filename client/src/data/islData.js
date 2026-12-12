// Vocabulary & offline phrase datasets aligned with plan.md & check.md (Appendix 1)

export const SHARED_VOCABULARY = [
  // Greetings and social
  'HELLO', 'HOW ARE YOU', 'THANK YOU', 'GOOD', 'NICE', 'MORNING', 'AFTERNOON', 'EVENING', 'NIGHT',
  // People
  'I', 'YOU', 'WE', 'HE', 'THEY', 'MAN', 'WOMAN', 'BOY', 'GIRL', 'CHILD', 'MOTHER', 'FATHER',
  'DOCTOR', 'TEACHER', 'ACTOR', 'DEAF',
  // Time
  'TIME', 'TODAY', 'TOMORROW', 'YESTERDAY', 'MONDAY', 'TUESDAY', 'THURSDAY', 'FRIDAY', 'SUNDAY',
  // Places
  'OFFICE', 'LIBRARY', 'TEMPLE', 'UNIVERSITY',
  // Things
  'MONEY', 'KEY', 'LOCK', 'BAG', 'BOOK', 'PEN', 'LETTER', 'CHAIR', 'COMPUTER', 'SCREEN',
  'CAR', 'TRUCK', 'TRAIN', 'BOAT', 'BALL', 'SIGN',
  // Descriptions
  'BAD', 'BEAUTIFUL', 'EXPENSIVE', 'NEW', 'OLD', 'LONG', 'SHORT', 'TALL', 'WIDE', 'TIGHT',
  'SLOW', 'SOFT', 'LOUD', 'QUIET', 'SAD', 'UGLY', 'ALIVE', 'DREAM', 'FALL',
  // Colours
  'BLACK', 'BLUE', 'BROWN', 'GREEN', 'GREY', 'ORANGE', 'PINK', 'RED', 'WHITE', 'YELLOW', 'COLOUR',
  // Other
  'SCIENCE', 'BIRD',
  // Demo / Regional / Receptionist extras
  'NAMASKAR', 'KEMITI', 'ACHHANTI', 'WELL', 'SICK', 'MEDICINE', 'PATIENT', 'HOSPITAL',
  'POLICE', 'BANK', 'BILL', 'PRICE', 'BATHROOM', 'TRAIN STATION', 'TRAIN TICKET',
  'WHEN', 'WHAT', 'WHERE', 'PLEASE', 'WAIT', 'COME', 'NAME', 'TWO', 'TEN', 'HERE', 'MINUTE', 'HELP',
  'YES', 'NO', 'PAIN', 'FEVER', 'WATER',
];

export const DEMO_TEST_SIGNS = [
  {
    word: 'NAMASKAR',
    confidence: 0.94,
    top3: [
      { word: 'NAMASKAR', confidence: 0.94 },
      { word: 'HELLO', confidence: 0.04 },
      { word: 'THANK YOU', confidence: 0.02 },
    ],
  },
  {
    word: 'I',
    confidence: 0.91,
    top3: [
      { word: 'I', confidence: 0.91 },
      { word: 'YOU', confidence: 0.06 },
      { word: 'WE', confidence: 0.03 },
    ],
  },
  {
    word: 'SICK',
    confidence: 0.87,
    top3: [
      { word: 'SICK', confidence: 0.87 },
      { word: 'PAIN', confidence: 0.08 },
      { word: 'FEVER', confidence: 0.05 },
    ],
  },
  {
    word: 'YESTERDAY',
    confidence: 0.54, // Intentionally < 0.6 to demonstrate "Did you mean..." UI from check.md
    top3: [
      { word: 'YESTERDAY', confidence: 0.54 },
      { word: 'TODAY', confidence: 0.31 },
      { word: 'TOMORROW', confidence: 0.15 },
    ],
  },
  {
    word: 'DOCTOR',
    confidence: 0.89,
    top3: [
      { word: 'DOCTOR', confidence: 0.89 },
      { word: 'HOSPITAL', confidence: 0.07 },
      { word: 'MEDICINE', confidence: 0.04 },
    ],
  },
  {
    word: 'HELP',
    confidence: 0.93,
    top3: [
      { word: 'HELP', confidence: 0.93 },
      { word: 'PLEASE', confidence: 0.05 },
      { word: 'WAIT', confidence: 0.02 },
    ],
  },
];

export const PHRASE_GROUPS = [
  {
    id: 'hospital',
    label: 'Hospital',
    accent: 'terracotta',
    phrases: [
      { text: 'I need medical help immediately.', glosses: ['I', 'HELP', 'DOCTOR', 'PLEASE'], odia: 'ମୋତେ ତୁରନ୍ତ ଡାକ୍ତରୀ ସାହାଯ୍ୟ ଦରକାର।' },
      { text: 'I have been sick since yesterday.', glosses: ['I', 'SICK', 'YESTERDAY'], odia: 'ମୁଁ ଗତକାଲିଠାରୁ ଅସୁସ୍ଥ ଅଛି।' },
      { text: 'I have fever and body pain.', glosses: ['I', 'FEVER', 'PAIN'], odia: 'ମୋତେ ଜ୍ୱର ଏବଂ ଦେହ ଦରଜ ହେଉଛି।' },
      { text: 'Where is the doctor?', glosses: ['DOCTOR', 'WHERE'], odia: 'ଡାକ୍ତର କେଉଁଠି ଅଛନ୍ତି?' },
      { text: 'I need medicine.', glosses: ['I', 'MEDICINE', 'PLEASE'], odia: 'ମୋତେ ଔଷଧ ଦରକାର।' },
    ],
  },
  {
    id: 'bank',
    label: 'Bank',
    accent: 'teal',
    phrases: [
      { text: 'I want to withdraw money.', glosses: ['I', 'MONEY', 'PLEASE'], odia: 'ମୁଁ ଟଙ୍କା ଉଠାଇବାକୁ ଚାହୁଁଛି।' },
      { text: 'Please help me fill this form.', glosses: ['PLEASE', 'HELP', 'LETTER'], odia: 'ଦୟାକରି ଏହି ଫର୍ମ ପୂରଣ କରିବାରେ ସାହାଯ୍ୟ କରନ୍ତୁ।' },
      { text: 'Where is the counter?', glosses: ['OFFICE', 'WHERE'], odia: 'କାଉଣ୍ଟର କେଉଁଠି ଅଛି?' },
      { text: 'Please write it down.', glosses: ['PLEASE', 'PEN', 'SIGN'], odia: 'ଦୟାକରି ଲେଖି ଦିଅନ୍ତୁ।' },
    ],
  },
  {
    id: 'railway',
    label: 'Railway Station',
    accent: 'ochre',
    phrases: [
      { text: 'Where is the train ticket counter?', glosses: ['TRAIN TICKET', 'WHERE'], odia: 'ଟ୍ରେନ୍ ଟିକେଟ୍ କାଉଣ୍ଟର କେଉଁଠି?' },
      { text: 'When does the train arrive?', glosses: ['TRAIN', 'TIME', 'WHEN'], odia: 'ଟ୍ରେନ୍ କେତେବେଳେ ଆସିବ?' },
      { text: 'Where is the bathroom?', glosses: ['BATHROOM', 'WHERE'], odia: 'ଶୌଚାଳୟ କେଉଁଠି ଅଛି?' },
      { text: 'Please wait two minutes.', glosses: ['PLEASE', 'WAIT', 'TWO', 'MINUTE'], odia: 'ଦୟାକରି ଦୁଇ ମିନିଟ୍ ଅପେକ୍ଷା କରନ୍ତୁ।' },
    ],
  },
  {
    id: 'police',
    label: 'Police Station',
    accent: 'terracotta',
    phrases: [
      { text: 'I need police help.', glosses: ['I', 'POLICE', 'HELP'], odia: 'ମୋତେ ପୋଲିସ୍ ସାହାଯ୍ୟ ଦରକାର।' },
      { text: 'I lost my bag and phone.', glosses: ['I', 'BAG', 'HELP'], odia: 'ମୋର ବ୍ୟାଗ୍ ଏବଂ ଫୋନ୍ ହଜିଯାଇଛି।' },
      { text: 'Please call my family.', glosses: ['PLEASE', 'MOTHER', 'FATHER', 'HELP'], odia: 'ଦୟାକରି ମୋ ପରିବାରକୁ ଫୋନ୍ କରନ୍ତୁ।' },
      { text: 'I am deaf. Please type or write.', glosses: ['I', 'DEAF', 'PLEASE', 'PEN'], odia: 'ମୁଁ ଶୁଣିପାରେ ନାହିଁ। ଦୟାକରି ଟାଇପ୍ କିମ୍ବା ଲେଖନ୍ତୁ।' },
    ],
  },
  {
    id: 'essentials',
    label: 'Quick Essentials',
    accent: 'teal',
    phrases: [
      { text: 'Yes', glosses: ['YES'], odia: 'ହଁ' },
      { text: 'No', glosses: ['NO'], odia: 'ନା' },
      { text: 'Help', glosses: ['HELP'], odia: 'ସାହାଯ୍ୟ' },
      { text: 'Pain', glosses: ['PAIN'], odia: 'ଦରଜ' },
      { text: 'Fever', glosses: ['FEVER'], odia: 'ଜ୍ୱର' },
      { text: 'Water', glosses: ['WATER'], odia: 'ପାଣି' },
      { text: 'Thank you', glosses: ['THANK YOU'], odia: 'ଧନ୍ୟବାଦ' },
      { text: 'Two', glosses: ['TWO'], odia: 'ଦୁଇ' },
      { text: 'Ten', glosses: ['TEN'], odia: 'ଦଶ' },
    ],
  },
];

export const EMERGENCY_PHRASES = [
  { text: 'I need medical help immediately!', glosses: ['I', 'SICK', 'DOCTOR', 'HELP'], label: 'Medical Emergency' },
  { text: 'Please call an ambulance or hospital.', glosses: ['HOSPITAL', 'HELP', 'PLEASE'], label: 'Call Hospital' },
  { text: 'I am deaf. Please read my screen.', glosses: ['I', 'DEAF', 'SCREEN'], label: 'I Am Deaf' },
  { text: 'Please call my emergency contact.', glosses: ['PLEASE', 'HELP', 'MOTHER'], label: 'Call Family' },
];

const STOP_WORDS = new Set([
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'the', 'a', 'an', 'to', 'for',
  'of', 'in', 'on', 'at', 'by', 'and', 'or', 'that', 'this', 'with', 'do', 'does', 'did',
  'have', 'has', 'had', 'will', 'would', 'can', 'could', 'please',
]);

/** Local deterministic fallback for English -> ISL gloss order when backend LLM is offline */
export function localTextToGloss(text) {
  const cleaned = text
    .toUpperCase()
    .replace(/[^\w\s]/g, ' ')
    .trim();
  if (!cleaned) return [];

  // Handle common multi-word phrases first
  const phraseMap = [
    ['HOW ARE YOU', 'HOW ARE YOU'],
    ['THANK YOU', 'THANK YOU'],
    ['TRAIN STATION', 'TRAIN STATION'],
    ['TRAIN TICKET', 'TRAIN TICKET'],
    ['DOING WELL', 'WELL'],
    ['AM WELL', 'WELL'],
    ['FEELING WELL', 'WELL'],
    ['TEN MINUTES', 'TEN MINUTE'],
    ['TWO MINUTES', 'TWO MINUTE'],
  ];

  let working = cleaned;
  for (const [src, dst] of phraseMap) {
    working = working.replace(new RegExp(`\\b${src}\\b`, 'g'), dst);
  }

  const tokens = working.split(/\s+/).filter(Boolean);
  const glosses = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'THANK' && tokens[i + 1] === 'YOU') {
      glosses.push('THANK YOU');
      i++;
      continue;
    }
    if (t === 'HOW' && tokens[i + 1] === 'ARE' && tokens[i + 2] === 'YOU') {
      glosses.push('HOW ARE YOU');
      i += 2;
      continue;
    }
    if (t === 'MINUTES') {
      glosses.push('MINUTE');
      continue;
    }
    if (t === 'MY') {
      glosses.push('I');
      continue;
    }
    if (!STOP_WORDS.has(t.toLowerCase())) {
      glosses.push(t);
    }
  }
  return glosses.length > 0 ? glosses : tokens;
}

/** Local deterministic fallback for ISL glosses -> natural English sentence */
export function localGlossToText(glosses) {
  if (!glosses || glosses.length === 0) return '';
  const joined = glosses.map((g) => g.toUpperCase()).join(' ');

  if (joined === 'NAMASKAR KEMITI ACHHANTI') {
    return 'Namaskar! Kemiti achhanti? (Hello! How are you?)';
  }
  if (joined === 'HELLO I SICK' || joined === 'HELLO I SICK YESTERDAY') {
    return joined.includes('YESTERDAY')
      ? 'Hello, I have been sick since yesterday.'
      : 'Hello, I am sick.';
  }
  if (joined === 'I SICK YESTERDAY') {
    return 'I have been sick since yesterday.';
  }
  if (joined === 'YESTERDAY') {
    return 'Since yesterday.';
  }

  const words = glosses.map((g) => g.toLowerCase());
  const sentence = words.join(' ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.';
}
