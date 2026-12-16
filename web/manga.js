// Go Go! Encyclopedia Girls, page 1 © Kasuga. Translated adaptations CC BY-SA 3.0.
export const exampleURL =
  "https://upload.wikimedia.org/wikipedia/commons/5/58/Wikipe-tan_manga_page1.jpg";
export async function isExample(file) {
  if (!crypto.subtle || file.size !== 86078) return false;
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return (
    Array.from(new Uint8Array(hash), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("") ===
    "a2858a02ceabf0ca2fa2255c772e31af7e5d1f93b28a9acc0cb31cb169fbbf2c"
  );
}
const lines = {
  Japanese: [
    "みんな知ってるけど名前は知らないものってよくあるじゃない",
    "港に生えてる鉄のキノコみたいな物体とか",
    "！",
    "係船柱！",
    "あれって船を港に係留する柱みたいなものでしょ？だから係船柱——",
    "——あれ？",
  ],
  English: [
    "We all know things we can’t name, right?",
    "Like those iron mushrooms on docks.",
    "!",
    "Bollards!",
    "You tie ships to those posts at the dock, right? So they’re mooring bollards…",
    "Huh?",
  ],
  Thai: [
    "มีของที่ทุกคนรู้จักแต่ไม่รู้ชื่อเยอะเลยเนอะ",
    "อย่างเห็ดเหล็กตรงท่าเรือไง",
    "!",
    "เสาผูกเรือ!",
    "ก็เสาที่เอาไว้ผูกเรือตรงท่าเรือไง เลยเรียกว่าเสาผูกเรือ…",
    "เอ๊ะ?",
  ],
  Korean: [
    "다들 알지만 이름은 모르는 게 많지?",
    "항구의 철 버섯 같은 거.",
    "!",
    "계선주!",
    "항구에서 배를 매는 기둥이잖아. 그래서 계선주…",
    "어?",
  ],
  Chinese: [
    "有些东西大家都见过，却叫不出名字吧？",
    "比如码头上那些铁蘑菇。",
    "！",
    "系船柱！",
    "就是码头上用来拴船的柱子呀，所以叫系船柱……",
    "咦？",
  ],
  Spanish: [
    "Hay cosas que todos conocemos sin saber su nombre, ¿no?",
    "Como esas setas de hierro del muelle.",
    "¡!",
    "¡Bolardos!",
    "Son postes para amarrar barcos al muelle. Por eso se llaman bolardos…",
    "¿Eh?",
  ],
  French: [
    "On connaît tous des choses sans savoir leur nom, non ?",
    "Comme ces champignons en fer sur les quais.",
    "!",
    "Des bornes !",
    "On y attache les bateaux à quai. Ce sont des bornes d’amarrage…",
    "Hein ?",
  ],
  German: [
    "Manche Dinge kennt jeder, aber keiner weiß, wie sie heißen.",
    "Wie die Eisenpilze am Kai.",
    "!",
    "Poller!",
    "Daran macht man Schiffe am Kai fest. Darum heißen sie Poller…",
    "Hä?",
  ],
  Portuguese: [
    "Há coisas que todos conhecem mas não sabem o nome, né?",
    "Como os cogumelos de ferro do cais.",
    "!",
    "Cabeços!",
    "São postes para amarrar barcos no cais. Por isso se chamam cabeços…",
    "Hã?",
  ],
  Indonesian: [
    "Banyak benda yang kita kenal tapi tak tahu namanya, kan?",
    "Seperti jamur besi di dermaga.",
    "!",
    "Bolder!",
    "Tiang itu untuk menambatkan kapal di dermaga. Jadi namanya bolder…",
    "Eh?",
  ],
  Vietnamese: [
    "Có nhiều thứ ai cũng biết mà chẳng biết tên nhỉ?",
    "Như mấy cây nấm sắt trên bến cảng.",
    "!",
    "Cọc neo!",
    "Đó là cọc để buộc tàu ở bến mà. Nên gọi là cọc neo…",
    "Ơ?",
  ],
  Italian: [
    "Tutti conosciamo cose di cui ignoriamo il nome, no?",
    "Come quei funghi di ferro sul molo.",
    "!",
    "Bitte!",
    "Servono a ormeggiare le navi al molo. Si chiamano bitte…",
    "Eh?",
  ],
};
// Pixel bounds measured on the original 540 × 720 page, in reading order.
const boxes = [
  [440, 165, 489, 261],
  [347, 165, 400, 218],
  [232, 195, 254, 216],
  [61, 179, 89, 242],
  [412, 462, 488, 559],
  [254, 478, 280, 541],
];
// Extra strokes outside the safe typesetting rectangles.
const patches = [
  [],
  [[384, 216, 11, 10]],
  [],
  [
    [66, 174, 17, 7],
    [70, 240, 9, 5],
  ],
  [],
  [[263, 474, 8, 7]],
];
export function mangaRegions(language) {
  return boxes.map(([x, y, r, b], i) => ({
    box: [y / 0.72, x / 0.54, b / 0.72, r / 0.54],
    patches: patches[i],
    original: lines.Japanese[i],
    translation: lines[language][i],
  }));
}
