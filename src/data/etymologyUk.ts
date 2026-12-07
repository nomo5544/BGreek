const PHRASE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bof uncertain affinity\b/gi, 'невизначеного походження'],
  [/\bof uncertain derivation\b/gi, 'невизначеного походження'],
  [/\bof Hebrew origin\b/gi, 'єврейського походження'],
  [/\bof Chaldee origin\b/gi, 'арамейського походження'],
  [/\bof Aramaic origin\b/gi, 'арамейського походження'],
  [/\bof foreign origin\b/gi, 'іншомовного походження'],
  [/\bof Latin origin\b/gi, 'латинського походження'],
  [/\bof Egyptian origin\b/gi, 'єгипетського походження'],
  [/\bof Persian origin\b/gi, 'перського походження'],
  [/\bof Syrian origin\b/gi, 'сирійського походження'],
  [/\bapparently a prime word\b/gi, 'очевидно, первинне слово'],
  [/\ba primary word\b/gi, 'первинне слово'],
  [/\ba primary verb\b/gi, 'первинне дієслово'],
  [/\ba primary noun\b/gi, 'первинний іменник'],
  [/\ba primary root\b/gi, 'первинний корінь'],
  [/\bprimary word\b/gi, 'первинне слово'],
  [/\bprimary verb\b/gi, 'первинне дієслово'],
  [/\bprimary root\b/gi, 'первинний корінь'],
  [/\bas a negative particle\b/gi, 'як заперечна частка'],
  [/\bas negative particle\b/gi, 'як заперечна частка'],
  [/\bas a particle of union\b/gi, 'як єднальна частка'],
  [/\bas particle of union\b/gi, 'як єднальна частка'],
  [/\bas a connective particle\b/gi, 'як сполучна частка'],
  [/\bas an intensive particle\b/gi, 'як підсилювальна частка'],
  [/\bas an adverb\b/gi, 'як прислівник'],
  [/\bas adverb\b/gi, 'як прислівник'],
  [/\bfrom a presumed derivative of\b/gi, 'від імовірного похідного від'],
  [/\ba presumed derivative of\b/gi, 'імовірного похідного від'],
  [/\bfrom a derivative of\b/gi, 'від похідного від'],
  [/\bprobably a derivative of\b/gi, 'ймовірно, похідне від'],
  [/\ba derivative of\b/gi, 'похідного від'],
  [/\bfrom a compound of\b/gi, 'від складного слова з'],
  [/\ba compound of\b/gi, 'складного слова з'],
  [/\ba variation of\b/gi, 'варіанта'],
  [/\ba modified form of\b/gi, 'видозміненої форми'],
  [/\ba shortened form of\b/gi, 'скороченої форми'],
  [/\ba prolonged form of\b/gi, 'подовженої форми'],
  [/\ba strengthened form of\b/gi, 'підсиленої форми'],
  [/\bthe reduplicated form of\b/gi, 'редуплікованої форми'],
  [/\ba reduplicated form of\b/gi, 'редуплікованої форми'],
  [/\ban obsolete primary noun\b/gi, 'застарілого первинного іменника'],
  [/\ban obsolete primary verb\b/gi, 'застарілого первинного дієслова'],
  [/\ban obsolete\b/gi, 'застарілого'],
  [/\bfrom the same as\b/gi, 'від того самого, що й'],
  [/\bthe same as\b/gi, 'того самого, що й'],
  [/\bthe base of\b/gi, 'основи'],
  [/\bbase of\b/gi, 'основи'],
  [/\bthrough the idea of\b/gi, 'через поняття'],
  [/\bin the sense of\b/gi, 'у значенні'],
  [/\bin its original sense\b/gi, 'у первісному значенні'],
  [/\bin its primary sense\b/gi, 'у первинному значенні'],
  [/\bin a strengthened form\b/gi, 'у підсиленій формі'],
  [/\bby implication\b/gi, 'за змістом'],
  [/\bincluding its alternate\b/gi, 'включно з варіантом'],
  [/\bincluding the other inflections\b/gi, 'включно з іншими формами відмінювання'],
  [/\bincluding all the forms of declension\b/gi, 'включно з усіма формами відмінювання'],
  [/\bwhich is used only as alternate in certain tenses\b/gi, 'що вживається лише як варіант у певних часах'],
  [/\bwhich occurs only as an alternate in certain tenses\b/gi, 'що трапляється лише як варіант у певних часах'],
  [/\bmiddle voice of\b/gi, 'середній стан від'],
  [/\bmiddle voice\b/gi, 'середній стан'],
  [/\bactive voice\b/gi, 'активний стан'],
  [/\bpassive voice\b/gi, 'пасивний стан'],
  [/\bneuter plural of\b/gi, 'середній рід множини від'],
  [/\bthe neuter of\b/gi, 'середній рід від'],
  [/\bneuter of\b/gi, 'середній рід від'],
  [/\bthe feminine of\b/gi, 'жіночий рід від'],
  [/\bfeminine of\b/gi, 'жіночий рід від'],
  [/\bmasculine of\b/gi, 'чоловічий рід від'],
  [/\bplural of\b/gi, 'множина від'],
  [/\badverb from\b/gi, 'прислівник від'],
  [/\bcomparative of\b/gi, 'вищий ступінь від'],
  [/\bsuperlative of\b/gi, 'найвищий ступінь від'],
  [/\bdiminutive of\b/gi, 'зменшувальна форма від'],
  [/\bimperative of\b/gi, 'наказовий спосіб від'],
  [/\bparticiple of\b/gi, 'дієприкметник від'],
  [/\bgenitive plural from\b/gi, 'родовий відмінок множини від'],
  [/\bgenitive of\b/gi, 'родовий відмінок від'],
  [/\bdative of\b/gi, 'давальний відмінок від'],
  [/\baccusative case of\b/gi, 'знахідний відмінок від'],
  [/\baccusative of\b/gi, 'знахідний відмінок від'],
  [/\bnominative of\b/gi, 'називний відмінок від'],
  [/\breduplicated from\b/gi, 'редупліковане від'],
  [/\bprolonged from\b/gi, 'подовжена форма від'],
  [/\bstrengthened from\b/gi, 'підсилена форма від'],
  [/\bcontracted from\b/gi, 'стягнена форма від'],
  [/\bcontraction of\b/gi, 'стягнення від'],
  [/\bprobably akin to\b/gi, 'ймовірно, споріднене з'],
  [/\bakin to\b/gi, 'споріднене з'],
  [/\bprobably from\b/gi, 'ймовірно, від'],
  [/\bperhaps from\b/gi, 'можливо, від'],
  [/\bapparently from\b/gi, 'очевидно, від'],
  [/\bultimately from\b/gi, 'зрештою від'],
  [/\bderived from\b/gi, 'походить від'],
  [/\bcompare also\b/gi, 'пор. також'],
  [/\bor compare\b/gi, 'або пор.'],
  [/\bcompare\b/gi, 'пор.'],
  [/\bthe alternate of\b/gi, 'варіант від'],
  [/\bused only\b/gi, 'вживається лише'],
  [/\bin the New Testament\b/gi, 'у Новому Завіті'],
  [/\bthe supreme Divinity\b/gi, 'найвище Божество'],
  [/\ban awful thing\b/gi, 'священне благоговіння'],
  [/\bi\.e\./gi, 'тобто'],
];

const WORD_REPLACEMENTS: Record<string, string> = {
  from: 'від',
  and: 'і',
  or: 'або',
  of: 'від',
  as: 'як',
  with: 'з',
  in: 'у',
  to: 'до',
  for: 'для',
  by: 'через',
  but: 'але',
  probably: 'ймовірно',
  perhaps: 'можливо',
  apparently: 'очевидно',
  ultimately: 'зрештою',
  remotely: 'віддалено',
  chiefly: 'переважно',
  especially: 'особливо',
  properly: 'власне',
  literally: 'буквально',
  figuratively: 'переносно',
  meaning: 'що означає',
  denoting: 'що позначає',
  implied: 'мається на увазі',
  presumed: 'імовірний',
  obsolete: 'застаріле',
  defective: 'неповне',
  irregular: 'неправильне',
  intensive: 'підсилювальне',
  alternate: 'варіант',
  variation: 'варіант',
  prolongation: 'подовження',
  prolonged: 'подовжена форма',
  strengthened: 'підсилена форма',
  contracted: 'стягнена форма',
  contraction: 'стягнення',
  reduplicated: 'редупліковане',
  compound: 'складне слово',
  derivative: 'похідне',
  derivation: 'походження',
  origin: 'походження',
  affinity: 'спорідненість',
  cognate: 'споріднене слово',
  kindred: 'споріднене',
  congener: 'споріднене слово',
  word: 'слово',
  verb: 'дієслово',
  noun: 'іменник',
  adjective: 'прикметник',
  adverb: 'прислівник',
  pronoun: 'займенник',
  preposition: 'прийменник',
  conjunction: 'сполучник',
  particle: 'частка',
  article: 'артикль',
  interjection: 'вигук',
  numeral: 'числівник',
  primary: 'первинне',
  prime: 'первинне',
  root: 'корінь',
  base: 'основа',
  form: 'форма',
  forms: 'форми',
  case: 'відмінок',
  cases: 'відмінки',
  nominative: 'називний відмінок',
  genitive: 'родовий відмінок',
  dative: 'давальний відмінок',
  accusative: 'знахідний відмінок',
  neuter: 'середній рід',
  feminine: 'жіночий рід',
  masculine: 'чоловічий рід',
  plural: 'множина',
  singular: 'однина',
  person: 'особа',
  persons: 'особи',
  first: 'перша',
  second: 'друга',
  third: 'третя',
  present: 'теперішній час',
  imperfect: 'імперфект',
  future: 'майбутній час',
  past: 'минулий час',
  perfect: 'перфект',
  tense: 'час',
  tenses: 'часи',
  indicative: 'дійсний спосіб',
  imperative: 'наказовий спосіб',
  subjunctive: 'умовний спосіб',
  optative: 'бажальний спосіб',
  infinitive: 'інфінітив',
  participle: 'дієприкметник',
  active: 'активний',
  passive: 'пасивний',
  middle: 'середній',
  voice: 'стан',
  reflexive: 'зворотний',
  comparative: 'вищий ступінь',
  superlative: 'найвищий ступінь',
  diminutive: 'зменшувальна форма',
  negative: 'заперечна',
  positive: 'ствердна',
  interrogative: 'питальна',
  indefinite: 'неозначена',
  demonstrative: 'вказівна',
  ordinal: 'порядковий',
  multiplicative: 'кратний',
  multiple: 'кратне',
  enclitic: 'енклітика',
  prefix: 'префікс',
  prefixed: 'з префіксом',
  suffix: 'суфікс',
  hebrew: 'єврейського',
  chaldee: 'арамейського',
  chaldean: 'арамейського',
  aramaic: 'арамейського',
  latin: 'латинського',
  greek: 'грецького',
  egyptian: 'єгипетського',
  foreign: 'іншомовного',
  certain: 'певний',
  uncertain: 'невизначеного',
  another: 'інше',
  other: 'інший',
  same: 'той самий',
  sense: 'значення',
  idea: 'поняття',
  notion: 'поняття',
  including: 'включно з',
  respectively: 'відповідно',
  otherwise: 'інакше',
  only: 'лише',
  also: 'також',
  used: 'вживається',
  occurs: 'трапляється',
  etc: 'тощо',
  much: 'багато',
  grief: 'скорбота',
  go: 'йти',
  pour: 'лити',
  stretch: 'тягнути',
  send: 'посилати',
  cut: 'різати',
  slay: 'вбивати',
  kill: 'вбивати',
  sit: 'сидіти',
  eat: 'їсти',
  hate: 'ненавидіти',
  warm: 'гріти',
  clear: 'ясний',
  good: 'добрий',
  evil: 'злий',
  sea: 'море',
  stone: 'камінь',
  place: 'місце',
  time: 'час',
  god: 'бог',
  deity: 'божество',
  divinity: 'божественність',
  supreme: 'найвищий',
  king: 'цар',
  light: 'світло',
  wind: 'вітер',
  dust: 'пил',
  soil: 'земля',
  womb: 'утроба',
  hand: 'рука',
  hands: 'руки',
  head: 'голова',
  face: 'обличчя',
  sun: 'сонце',
  rose: 'троянда',
  goat: 'козел',
  spear: 'спис',
  pail: 'відро',
  bent: 'зігнутий',
  bend: 'вигин',
  gather: 'збирати',
  breathe: 'дихати',
  listen: 'слухати',
  hold: 'тримати',
  break: 'ламати',
  rush: 'кидатися',
  flee: 'тікати',
  shine: 'сяяти',
  wash: 'мити',
  clean: 'чистий',
  new: 'новий',
  old: 'старий',
  name: 'ім’я',
  number: 'число',
  letter: 'літера',
  alphabet: 'алфавіт',
  before: 'перед',
  between: 'між',
  source: 'джерело',
  a: '',
  an: '',
  the: '',
  is: 'є',
  was: 'був',
  be: 'бути',
  which: 'яке',
  that: 'що',
};

function balanceParentheses(input: string): string {
  let depth = 0;
  let result = '';
  for (const ch of input) {
    if (ch === '(') {
      depth += 1;
      result += ch;
    } else if (ch === ')') {
      if (depth > 0) {
        depth -= 1;
        result += ch;
      }
    } else {
      result += ch;
    }
  }
  while (depth > 0) {
    result += ')';
    depth -= 1;
  }
  return result;
}

export function translateEtymologyUk(etym: string): string {
  if (!etym) return '';

  let text = etym.trim().replace(/;+\s*$/, '');
  if (!text) return '';

  // Protect Strong's codes, Greek script, and Hebrew script
  const protectedTokens: string[] = [];
  text = text.replace(
    /([GH]\d{1,5}|[\u0370-\u03FF\u1F00-\u1FFF]+|[\u0590-\u05FF]+)/g,
    (match) => {
      const idx = protectedTokens.length;
      protectedTokens.push(match);
      return `__TOK_${idx}__`;
    },
  );

  // Apply multi-word etymological phrases
  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  // Apply single-word replacements on remaining ASCII words
  text = text.replace(/\b[A-Za-z]+\b/g, (word) => {
    const lower = word.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(WORD_REPLACEMENTS, lower)) {
      return WORD_REPLACEMENTS[lower];
    }
    return word;
  });

  // Restore protected tokens
  text = text.replace(/__TOK_(\d+)__/g, (_, idxStr) => {
    return protectedTokens[Number(idxStr)] ?? '';
  });

  // Clean up spacing, empty parens, and punctuation
  text = text
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/(\()\s+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*,+/g, ',')
    .replace(/;\s*;+/g, ';')
    .trim();

  text = balanceParentheses(text).replace(/^[,;\s]+|[,;\s]+$/g, '');
  if (!text) return '';

  return text.charAt(0).toUpperCase() + text.slice(1);
}
