// scripts/seed.ts-ийн хөгжүүлэлтийн жишээ өгөгдөл. Цэвэр Node ажиллуулдаг тул зөвхөн .ts өргөтгөлтэй харьцангуй import.
// Бараа, зураг, review, захиалга бүгд ЖИШЭЭ: launch-аас өмнө бодит өгөгдлөөр солино.
import { FREE_SHIPPING_MNT } from "../lib/constants.ts";
import type { Color } from "./schema.ts";

export type SeedProduct = {
  slug: string;
  sku: string;
  name: string;
  category: string;
  priceMnt: number;
  compareAtMnt?: number;
  images: string[];
  colors?: (Color & { code: string })[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number;
  isNew?: boolean;
  description: string;
  highlights: string[];
  specs: [string, string][];
};

export const categories = [
  { slug: "living", name: "Тавилга", image: "/images/cat-living.jpg", blurb: "Зөөлөн хэлбэртэй, өдөр бүр амьдрахад зориулсан тавилга." },
  { slug: "lighting", name: "Гэрэлтүүлэг", image: "/images/cat-lighting.jpg", blurb: "Маалинга, чулуу, цаасан дундуур цацрах дулаан гэрэл." },
  { slug: "ceramics", name: "Керамик", image: "/images/cat-ceramics.jpg", blurb: "Ширээ, тавиур дээрх гараар урласан керамик." },
  { slug: "textiles", name: "Нэхмэл эдлэл", image: "/images/cat-textiles.jpg", blurb: "Өрөө бүрийг зөөлрүүлэх ноос, маалинга, даавуу." },
  { slug: "knitwear", name: "Ноосон хувцас", image: "/images/cat-knitwear.jpg", blurb: "Олон жил өмсөхөөр сүлжсэн меринос, ноолуур, ноос." },
  { slug: "accessories", name: "Аксессуар", image: "/images/cat-accessories.jpg", blurb: "Өдөр тутмын чимээгүй, чанартай эдлэл." },
];

const DELIVERY: [string, string] = ["Хүргэлт", `Улаанбаатарт 1–3 ажлын өдөр · ${new Intl.NumberFormat("en-US").format(FREE_SHIPPING_MNT)}₮-өөс дээш үнэгүй`];
const SIZES = ["XS", "S", "M", "L", "XL"];

export const products: SeedProduct[] = [
  {
    slug: "arc-walnut-side-table",
    sku: "AWST",
    name: "Нуман хушга модон жижиг ширээ",
    category: "living",
    priceMnt: 1_190_000,
    compareAtMnt: 1_470_000,
    images: ["/images/p-arc-side-table.jpg", "/images/l-arc-walnut-side-table.jpg"],
    stock: 14,
    description: "Америк хушга модны нэг гулдмайгаас хийсэн, элсэн цаг хэлбэрийн зөөлөн суурьтай ширээ. Буйдан, уншлагын сандлын хажууд дэнлүү, ном, аяга цай багтана.",
    highlights: ["Цул хушга модоор хийсэн", "Гараар тосолж боловсруулсан", "Угсарсан байдлаар хүргэнэ"],
    specs: [["Материал", "Цул хушга мод, байгалийн тосон өнгөлгөө"], ["Хэмжээс", "Ø 45 × Ө 52 см"], ["Жин", "9.5 кг"], ["Арчилгаа", "Зөөлөн хуурай алчуураар арчина. Жилд нэг тосолно."], DELIVERY],
  },
  {
    slug: "pleated-linen-table-lamp",
    sku: "PLTL",
    name: "Нугалаастай маалинган ширээний гэрэл",
    category: "lighting",
    priceMnt: 520_000,
    images: ["/images/p-pleated-lamp.jpg", "/images/l-pleated-linen-table-lamp.jpg"],
    stock: 4,
    description: "Гараар нугалсан зааны ясан өнгийн маалинган бүрхүүл, хавирга хээтэй керамик суурь. Асаахад дулаан шаргал гэрэл тусна, оройн цагт зориулагдсан.",
    highlights: ["Гараар нугалсан маалинган бүрхүүл", "Гараар паалангадсан керамик суурь", "Гэрлийн хүч тохируулагчтай, 2700K чийдэн дагалдана"],
    specs: [["Материал", "Керамик суурь, маалинган бүрхүүл"], ["Хэмжээс", "Ø 36 × Ө 54 см"], ["Чийдэн", "E27, 8W LED, 2700K (дагалдана)"], ["Утас", "2 м, гэрэл тохируулагчтай"], DELIVERY],
  },
  {
    slug: "dune-stoneware-vase",
    sku: "DSV",
    name: "Элсэн манхан керамик ваар",
    category: "ceramics",
    priceMnt: 240_000,
    images: ["/images/p-dune-vase.jpg", "/images/l-dune-stoneware-vase.jpg"],
    stock: 32,
    description: "Цэгэн хээтэй, хуурай элсэн өнгийн паалантай өндөр нарийн ваар. Дангаараа ч, ганц хатаасан цэцэгтэй ч сайхан.",
    highlights: ["Гар вааран дээр эргүүлж хийсэн тул нэг бүр өөр", "Цэгэн хээтэй царцмал паалан", "Дотор тал нь паалантай, ус нэвтрэхгүй"],
    specs: [["Материал", "Чулуун керамик"], ["Хэмжээс", "Ø 9 × Ө 34 см"], ["Арчилгаа", "Гараар угаана"], DELIVERY],
  },
  {
    slug: "merino-crew-sweater",
    sku: "MCS",
    name: "Меринос ноосон цамц",
    category: "knitwear",
    priceMnt: 345_000,
    compareAtMnt: 450_000,
    images: ["/images/p-merino-crew.jpg", "/images/l-merino-crew-sweater.jpg"],
    colors: [
      { code: "OAT", name: "Овъёосон шар", hex: "#d8ccbb", image: "/images/p-merino-crew.jpg" },
      { code: "CHA", name: "Нүүрсэн саарал", hex: "#4a4744", image: "/images/p-merino-crew-charcoal.jpg" },
    ],
    sizes: SIZES,
    soldOutSizes: ["XL"],
    stock: 41,
    description: "Нарийн меринос ноосон өдөр тутмын цамц: давхарлаж өмсөхөд хөнгөн, дангаар нь өмсөхөд дулаан. Сул эсгүүртэй, ханцуй, хормой нь резинтэй.",
    highlights: ["100% нарийн меринос ноос, 17.5 микрон", "Сул эсгүүртэй: биед нягт хүсвэл нэг размер жижгийг аваарай", "Ноосны горимоор угаалгын машинд угаана"],
    specs: [["Материал", "100% меринос ноос"], ["Эсгүүр", "Сул"], ["Арчилгаа", "Хүйтэн усаар, ноосны горимоор. Дэвсэж хатаана."], DELIVERY],
  },
  {
    slug: "cove-boucle-lounge-chair",
    sku: "CBLC",
    name: "Букле бүрээстэй амралтын сандал",
    category: "living",
    priceMnt: 4_500_000,
    images: ["/images/cat-living.jpg", "/images/l-cove-boucle-lounge-chair.jpg"],
    stock: 6,
    isNew: true,
    description: "Цөцгий өнгийн букле бүрээстэй, налуу царс хөлтэй гүн суудалтай сандал. Бөөрөнхий түшлэг нь биеийг тэвэрсэн мэт.",
    highlights: ["Ноосон холимог букле бүрээс", "Цул царс модон хөл", "Хэлбэрээ алддаггүй өндөр нягтралтай хөөсөнцөр"],
    specs: [["Материал", "Ноосон холимог букле, царс мод"], ["Хэмжээс", "Ө 78 × Г 80 × Ө 74 см · суудал 42 см"], ["Арчилгаа", "Тоос сорогчоор зөөлөн цэвэрлэнэ."], ["Хүргэлт", "Захиалгаар, 2–3 долоо хоногт"]],
  },
  {
    slug: "travertine-dome-lamp",
    sku: "TDL",
    name: "Травертин суурьтай бөмбөгөр гэрэл",
    category: "lighting",
    priceMnt: 990_000,
    images: ["/images/cat-lighting.jpg", "/images/l-travertine-dome-lamp.jpg"],
    stock: 9,
    isNew: true,
    description: "Өнгөлсөн травертин багана дээр зөөлөн маалинган бөмбөгөр. Суурь бүрийг нэг чулуунаас зүсдэг тул судал нь давтагдахгүй.",
    highlights: ["Өнгөлсөн травертин суурь", "Маалинган бөмбөгөр бүрхүүл", "Гэрлийн хүч тохируулагчтай, 2700K чийдэн дагалдана"],
    specs: [["Материал", "Травертин, маалинга, гууль"], ["Хэмжээс", "Ø 38 × Ө 48 см"], ["Чийдэн", "E27, 8W LED, 2700K (дагалдана)"], DELIVERY],
  },
  {
    slug: "terra-vase-trio",
    sku: "TVT",
    name: "Шавар өнгийн гурван ваар",
    category: "ceramics",
    priceMnt: 435_000,
    images: ["/images/cat-ceramics.jpg", "/images/l-terra-vase-trio.jpg"],
    stock: 18,
    description: "Цөцгий, элсэн, шавар улбар өнгийн гараар хийсэн гурван ваар. Хамтад нь ч, тавиур дээр тус тусад нь ч зохино.",
    highlights: ["Гурван өөр өндөртэй иж бүрдэл", "Царцмал ба гялбаа паалан", "Ус нэвтрэхгүй"],
    specs: [["Материал", "Чулуун керамик"], ["Хэмжээс", "Өндөр 16, 24, 30 см"], ["Арчилгаа", "Гараар угаана"], DELIVERY],
  },
  {
    slug: "waffle-wool-throw",
    sku: "WWT",
    name: "Вафель нэхээстэй ноосон хөнжил",
    category: "textiles",
    priceMnt: 335_000,
    images: ["/images/cat-textiles.jpg", "/images/l-waffle-wool-throw.jpg"],
    colors: [{ code: "OTM", name: "Овъёос", hex: "#d9cdb9" }],
    stock: 27,
    description: "Гүн вафель нэхээстэй, зөөлөн хурганы ноосон хөнжил. Буйдан дээр хоёр хүн нөмрөхөд хүрэлцэнэ, орны хөлд тавихад хөнгөн.",
    highlights: ["100% хурганы ноос", "130 × 180 см", "Нягт вафель нэхээс"],
    specs: [["Материал", "100% хурганы ноос"], ["Хэмжээс", "130 × 180 см"], ["Арчилгаа", "Хими цэвэрлэгээ эсвэл хүйтэн усаар гараар"], DELIVERY],
  },
  {
    slug: "cable-knit-cardigan",
    sku: "CKC",
    name: "Сүлжмэл хээтэй кардиган",
    category: "knitwear",
    priceMnt: 590_000,
    images: ["/images/cat-knitwear.jpg", "/images/l-cable-knit-cardigan.jpg"],
    colors: [{ code: "CAM", name: "Тэмээн шар", hex: "#a8784b" }],
    sizes: SIZES,
    soldOutSizes: ["XS"],
    stock: 22,
    isNew: true,
    description: "Дулаан тэмээн шар өнгийн бүдүүн сүлжээстэй, эвэр товчтой кардиган. Арай том эсгүүртэй тул юун дээр ч давхарлана.",
    highlights: ["80% ноос, 20% альпака", "Эвэр товч", "Том эсгүүртэй: өөрийн размераа аваарай"],
    specs: [["Материал", "80% ноос, 20% альпака"], ["Эсгүүр", "Сул, том"], ["Арчилгаа", "Хүйтэн усаар гараар. Дэвсэж хатаана."], DELIVERY],
  },
  {
    slug: "everyday-leather-tote",
    sku: "ELT",
    name: "Өдөр тутмын арьсан цүнх",
    category: "accessories",
    priceMnt: 860_000,
    images: ["/images/cat-accessories.jpg", "/images/l-everyday-leather-tote.jpg"],
    colors: [{ code: "TAN", name: "Шаргал бор", hex: "#b07a4a" }],
    stock: 3,
    description: "Ургамлын гаралтай идээгээр боловсруулсан, хэлбэрээ барьдаг арьсан цүнх. Хэрэглэх тусам өнгө нь гүнзгийрч зөөлөрнө. 15 инчийн зөөврийн компьютер багтана.",
    highlights: ["Ургамлын идээгээр боловсруулсан цул арьс", "15 инчийн компьютер багтана", "Дотроо цахилгаантай халаастай"],
    specs: [["Материал", "Цул арьс"], ["Хэмжээс", "Ө 40 × Ө 34 × Г 14 см · бариул 24 см"], ["Арчилгаа", "Хэдэн сар тутамд арьсны тос түрхэнэ"], DELIVERY],
  },
  {
    slug: "speckled-mug-set",
    sku: "SMS",
    name: "Цэгэн хээтэй аяга, 2 ширхэг",
    category: "ceramics",
    priceMnt: 145_000,
    images: ["/images/p-speckled-mug-set.jpg", "/images/l-speckled-mug-set.jpg"],
    stock: 60,
    isNew: true,
    description: "Цэгэн хээтэй цөцгий паалантай, ёроолдоо шавраа ил үлдээсэн хоёр том аяга. Гарт атгахад жинтэй.",
    highlights: ["2 ширхэг, тус бүр 350 мл", "Аяга угаагч, богино долгионы зууханд тохирно", "Паалангүй шавар ёроол"],
    specs: [["Материал", "Чулуун керамик"], ["Багтаамж", "350 мл"], ["Арчилгаа", "Аяга угаагчид угааж болно"], DELIVERY],
  },
  {
    slug: "cashmere-rib-beanie",
    sku: "CRB",
    name: "Ноолууран малгай",
    category: "accessories",
    priceMnt: 205_000,
    images: ["/images/p-cashmere-rib-beanie.jpg", "/images/l-cashmere-rib-beanie.jpg"],
    colors: [{ code: "OTM", name: "Овъёос", hex: "#d6c9b5" }],
    stock: 35,
    description: "Гүн эвхмэлтэй, цэвэр ноолууран зөөлөн малгай. Өвөлжин өмсөх жижиг тансаглал.",
    highlights: ["100% ноолуур", "Гүн эвхмэл", "Нэг размер"],
    specs: [["Материал", "100% ноолуур"], ["Размер", "Нэг размер"], ["Арчилгаа", "Хүйтэн усаар гараар. Дэвсэж хатаана."], DELIVERY],
  },
];

export const reviewTemplates = [
  { title: "Яг зураг шигээ", body: "Хайрцгаа нээмэгцээ чанар нь мэдэгдсэн. Манай зочны өрөөнд зургаас ч илүү сайхан харагдаж байна." },
  { title: "Хүлээсэн нь үнэ цэнэтэй", body: "Хэлсэн хугацаанаас эрт ирлээ. Бат бөх, цэвэрхэн хийцтэй, аль эрт байсан юм шиг зохиж байна." },
  { title: "Гоё, бодсоноос арай жижиг", body: "Их сайхан эдлэл. Хэмжээсийг нь сайн шалгаарай, миний төсөөлснөөс бага зэрэг жижиг байсан ч зайдаа таарсан." },
  { title: "Хоёр дахиа авлаа", body: "Өөртөө авснаас сарын дараа найздаа бас авч өгсөн. Асуултад маань хурдан хариулсан." },
];

export const reviewAuthors = ["Номин Б.", "Тэмүүлэн Г.", "Сараа Д.", "Билгүүн Э.", "Анужин Т.", "Мөнх-Эрдэнэ С.", "Өлзий Ч.", "Энэрэл Ж.", "Үүрээ Н.", "Гэрэл П."];

/** Жишээ захиалагчдын нэр. Утас, имэйл нь зориудаар хүчингүй (0000..., @example.com). */
export const customers = [
  "Болормаа Ганбат", "Тэмүүжин Баяр", "Оюунчимэг Дорж", "Ганзориг Пүрэв", "Сарнай Эрдэнэ", "Билгүүн Отгон", "Номин Цэцэг", "Мөнхбат Сүх",
  "Анударь Жаргал", "Эрхэмбаяр Нямдорж", "Хулан Батсайхан", "Төгөлдөр Чулуун", "Мишээл Даваа", "Амарсайхан Лхагва", "Энхжин Баатар", "Дөлгөөн Ганболд",
];
export const districts = ["Сүхбаатар", "Хан-Уул", "Баянзүрх", "Чингэлтэй", "Баянгол", "Сонгинохайрхан"];
