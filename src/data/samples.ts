import type { Difficulty, Recipe } from "../types";
import type { IngredientIndex } from "../lib/ingredients";
import { parseIngredientBlock, parseRecipeText } from "../lib/parser";
import { uid } from "../lib/text";

interface Meta { cuisine: string; course: string; tags: string[]; servings: number; prep: number; cook: number; difficulty: Difficulty }

const S: Array<[string, Meta, string, string]> = [
  ["Spaghetti alla carbonara", { cuisine: "italiana", course: "primo", tags: ["pasta"], servings: 4, prep: 10, cook: 15, difficulty: "media" },
    "320 g spaghetti\n150 g guanciale\n4 tuorli\n1 uovo intero\n60 g pecorino romano\npepe nero q.b.",
    "Tagliare il guanciale a listarelle e rosolarlo in padella a fuoco basso per 8 minuti, finché è dorato.\nLessare gli spaghetti in acqua salata.\nSbattere i tuorli con l'uovo, il pecorino e abbondante pepe.\nScolare la pasta tenendo un po' di acqua di cottura e unirla al guanciale.\nFuori dal fuoco aggiungere la crema di uova, mescolando e allungando con l'acqua di cottura fino a una crema liscia."],
  ["Risotto ai funghi porcini", { cuisine: "italiana", course: "primo", tags: ["riso"], servings: 4, prep: 15, cook: 20, difficulty: "media" },
    "320 g riso carnaroli\n300 g funghi porcini\n1 scalogno\n1 l brodo vegetale\n1/2 bicchiere di vino bianco\n40 g burro\n50 g parmigiano\n1 spicchio d'aglio\nprezzemolo q.b.\nsale q.b.",
    "Rosolare i funghi in padella con l'aglio e un filo d'olio per 5 minuti. Mettere da parte.\nSoffriggere lo scalogno tritato con metà del burro, tostare il riso per 2 minuti e sfumare con il vino.\nCuocere per 16 minuti aggiungendo il brodo caldo poco alla volta.\nA 3 minuti dalla fine unire i funghi.\nMantecare fuori dal fuoco con il burro rimasto e il parmigiano. Servire con prezzemolo."],
  ["Pasta e patate", { cuisine: "italiana", course: "primo", tags: ["pasta", "zuppa"], servings: 4, prep: 15, cook: 30, difficulty: "facile" },
    "320 g pasta mista\n500 g patate\n1 cipolla\n1 carota\n1 costa di sedano\n150 g provola affumicata\n1 cucchiaio di concentrato di pomodoro\nolio extravergine q.b.\nsale q.b.",
    "Fare un soffritto con cipolla, carota e sedano tritati in 3 cucchiai di olio per 5 minuti.\nAggiungere le patate a cubetti e il concentrato, rosolare per 3 minuti.\nCoprire con acqua calda e cuocere 15 minuti.\nUnire la pasta e cuocerla per 10 minuti, aggiungendo acqua se serve.\nFuori dal fuoco unire la provola a cubetti e far fondere."],
  ["Frittata di patate", { cuisine: "italiana", course: "secondo", tags: ["uova", "vegetariana"], servings: 3, prep: 10, cook: 15, difficulty: "facile" },
    "4 uova\n400 g patate\n1 cipolla\n30 g parmigiano\n3 cucchiai di olio extravergine\nsale q.b.\npepe q.b.",
    "Cuocere le patate a fettine e la cipolla in padella con l'olio per 10 minuti, finché sono morbide.\nSbattere le uova con parmigiano, sale e pepe e unire le patate.\nVersare in padella e cuocere a fuoco basso per 5 minuti.\nGirare la frittata con un piatto e cuocere altri 3 minuti."],
  ["Tiramisù", { cuisine: "italiana", course: "dolce", tags: ["dolce al cucchiaio", "senza cottura"], servings: 6, prep: 30, cook: 0, difficulty: "media" },
    "500 g mascarpone\n4 uova\n100 g zucchero\n300 g savoiardi\n300 ml caffè\ncacao amaro q.b.",
    "Montare i tuorli con metà dello zucchero fino a ottenere una crema chiara.\nAggiungere il mascarpone e mescolare.\nMontare gli albumi a neve con lo zucchero rimasto e incorporarli delicatamente.\nBagnare i savoiardi nel caffè freddo e disporli in una teglia.\nAlternare strati di savoiardi e crema. Spolverare con cacao.\nLasciare riposare in frigo per almeno 4 ore."],
  ["Torta di mele", { cuisine: "italiana", course: "dolce", tags: ["torta", "colazione"], servings: 8, prep: 20, cook: 45, difficulty: "facile" },
    "3 mele\n250 g farina 00\n180 g zucchero\n3 uova\n100 ml latte\n100 ml olio di semi\n1 bustina di lievito per dolci\n1 limone",
    "Sbucciare le mele e tagliarle a fettine, irrorarle con il succo di limone.\nMontare le uova con lo zucchero fino a renderle spumose.\nAggiungere olio e latte, poi la farina setacciata con il lievito.\nUnire due terzi delle mele all'impasto e versare in uno stampo da 24 cm.\nDecorare con le mele rimaste e cuocere a 180 gradi per 45 minuti."],
  ["Zuppa di miso", { cuisine: "giapponese", course: "zuppa", tags: ["veloce", "vegana"], servings: 2, prep: 5, cook: 10, difficulty: "facile" },
    "500 ml acqua\n1 cucchiaino di dashi in polvere\n2 cucchiai di miso\n100 g tofu\n1 cipollotto\n1 cucchiaio di alga wakame",
    "Portare a bollore l'acqua con il dashi.\nAggiungere l'alga wakame e il tofu a cubetti, cuocere per 3 minuti.\nSpegnere il fuoco. Sciogliere il miso in un mestolo di brodo e versarlo nella pentola, senza più far bollire.\nServire con il cipollotto a rondelle."],
  ["Onigiri al tonno", { cuisine: "giapponese", course: "snack", tags: ["riso", "veloce"], servings: 4, prep: 20, cook: 20, difficulty: "facile" },
    "300 g riso per sushi\n80 g tonno in scatola\n1 cucchiaio di maionese\n1 cucchiaino di salsa di soia\n2 fogli di alga nori\nsale q.b.",
    "Lavare il riso finché l'acqua è limpida e cuocerlo con 360 ml di acqua per 15 minuti, poi lasciarlo riposare coperto per 5 minuti.\nMescolare il tonno sgocciolato con maionese e salsa di soia.\nCon le mani bagnate di acqua e sale formare delle palline di riso, farcirle al centro con il tonno e dare forma a triangolo.\nAvvolgere ogni onigiri con una striscia di alga nori."],
];

export function makeSamples(index: IngredientIndex): Recipe[] {
  const now = Date.now();
  return S.map(([title, m, ing, steps], i) => {
    const parsed = parseRecipeText(`${title}\nIngredienti\n${ing}\nPreparazione\n${steps.split("\n").map((s, k) => `${k + 1}. ${s}`).join("\n")}`, index);
    return {
      id: uid(), title, servings: m.servings, prepMin: m.prep, cookMin: m.cook, totalMin: m.prep + m.cook,
      difficulty: m.difficulty, cuisine: m.cuisine, course: m.course, tags: m.tags,
      ingredients: parseIngredientBlock(ing, index).length ? parseIngredientBlock(ing, index) : parsed.ingredients,
      steps: parsed.steps, notes: [], createdAt: now - i * 1000, updatedAt: now - i * 1000,
    };
  });
}
