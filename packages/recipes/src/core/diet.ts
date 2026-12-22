import type { Diet, FoodPreferences } from '@countable/shared';
import type { DetailedFood } from '../types';
import { phrase } from './text';

/**
 * Checks ingredients against allergies and diets by name, plus allergen data and ingredient text
 * when the food record has them. `terms` are certain hits. `maybe` lists foods that often contain
 * the group: for an allergy they block the recipe, unless the food record's own data clears them.
 */
interface Group { terms: string[]; maybe?: string[]; not?: string[] }

/** Claims that clear the food word right after them, as in "gluten-free pasta". */
const CLAIMS: Record<string, string[]> = {
  milk: ['dairy free', 'milk free', 'non dairy', 'nondairy', 'vegan', 'plant based'],
  egg: ['egg free', 'eggless', 'vegan', 'plant based'],
  fish: ['fish free', 'vegan', 'vegetarian', 'plant based'],
  shellfish: ['shellfish free', 'vegan', 'vegetarian', 'plant based'],
  tree_nut: ['nut free'], peanut: ['peanut free', 'nut free'],
  wheat: ['gluten free', 'wheat free'], gluten_grain: ['gluten free'],
  soy: ['soy free', 'soya free'], sesame: ['sesame free'], corn: ['corn free'],
  sulphite: ['sulphite free', 'sulfite free'], alcohol: ['alcohol free', 'non alcoholic'],
  pork: ['vegan', 'vegetarian', 'veggie', 'meatless', 'plant based', 'turkey', 'beef', 'chicken'],
  meat: ['vegan', 'vegetarian', 'veggie', 'meatless', 'meat free', 'plant based'],
  animal_other: ['vegan', 'plant based'], rennet_cheese: ['vegan', 'vegetarian', 'plant based'],
};

const GROUPS: Record<string, Group> = {
  milk: {
    terms: ['milk', 'butter', 'cheese', 'cream', 'yogurt', 'yoghurt', 'whey', 'casein', 'caseinate', 'ghee', 'curd', 'custard', 'kefir', 'lactose', 'half and half', 'buttermilk', 'creme fraiche', 'dulce de leche', 'paneer', 'ricotta', 'mozzarella', 'parmesan', 'parmigiano', 'pecorino', 'cheddar', 'feta', 'gouda', 'brie', 'camembert', 'gruyere', 'mascarpone', 'halloumi', 'provolone', 'manchego', 'emmental', 'gorgonzola', 'roquefort', 'burrata', 'queso', 'cotija', 'quark', 'skyr', 'labneh', 'bechamel', 'alfredo', 'tzatziki', 'raita', 'gelato', 'dairy'],
    maybe: ['pesto', 'ranch', 'caesar', 'chocolate', 'caramel', 'pancake mix', 'cake', 'brioche', 'naan', 'mashed potato', 'pudding', 'biscuit', 'cookie', 'croissant', 'pastry', 'protein powder', 'margarine', 'nutella', 'pizza', 'lasagna', 'fudge', 'waffle', 'pancake', 'bouillon'],
    not: ['almond milk', 'oat milk', 'soy milk', 'soya milk', 'coconut milk', 'rice milk', 'cashew milk', 'hemp milk', 'pea milk', 'oatmilk', 'coconut cream', 'cream of coconut', 'cream of tartar', 'peanut butter', 'almond butter', 'nut butter', 'cashew butter', 'seed butter', 'sunflower butter', 'cocoa butter', 'apple butter', 'cookie butter', 'butter bean', 'butter lettuce', 'butternut', 'coconut yogurt', 'soy yogurt', 'bean curd', 'soy cream', 'oat cream', 'coconut butter'],
  },
  egg: {
    terms: ['egg', 'mayonnaise', 'mayo', 'aioli', 'meringue', 'albumen', 'albumin', 'hollandaise', 'eggnog', 'frittata', 'omelette', 'omelet', 'quiche', 'carbonara', 'bearnaise'],
    maybe: ['egg noodle', 'ramen', 'fresh pasta', 'brioche', 'cake', 'pancake', 'waffle', 'pastry', 'caesar', 'ranch', 'tartar sauce', 'challah', 'custard', 'cookie', 'gnocchi', 'breaded', 'marshmallow', 'surimi', 'meatball', 'ice cream', 'tempura', 'coleslaw'],
    not: ['egg replacer', 'flax egg'],
  },
  fish: {
    terms: ['fish', 'salmon', 'tuna', 'cod', 'haddock', 'halibut', 'tilapia', 'trout', 'sardine', 'anchovy', 'mackerel', 'herring', 'bass', 'snapper', 'catfish', 'pollock', 'swordfish', 'mahi', 'flounder', 'sole', 'perch', 'pike', 'monkfish', 'eel', 'caviar', 'roe', 'bonito', 'surimi', 'dashi', 'worcestershire', 'branzino', 'sea bream', 'turbot', 'barramundi', 'grouper', 'whitebait', 'kipper', 'lox', 'nam pla', 'katsuobushi', 'garum', 'nuoc mam', 'bouillabaisse', 'furikake'],
    maybe: ['caesar', 'curry paste', 'kimchi', 'miso soup', 'tapenade', 'puttanesca', 'sushi', 'seafood', 'xo sauce', 'pad thai', 'bbq sauce', 'barbecue sauce'],
  },
  shellfish: {
    terms: ['shellfish', 'shrimp', 'prawn', 'crab', 'lobster', 'crayfish', 'crawfish', 'langoustine', 'krill', 'scampi', 'clam', 'mussel', 'oyster', 'scallop', 'squid', 'calamari', 'octopus', 'cuttlefish', 'snail', 'escargot', 'abalone', 'cockle', 'whelk', 'conch', 'seafood', 'belacan', 'bouillabaisse'],
    maybe: ['curry paste', 'kimchi', 'xo sauce', 'surimi', 'laksa', 'gumbo', 'paella', 'sambal', 'tom yum', 'sushi', 'pad thai', 'fish sauce'],
    not: ['oyster mushroom', 'king oyster'],
  },
  tree_nut: {
    terms: ['nut', 'almond', 'walnut', 'cashew', 'pecan', 'pistachio', 'hazelnut', 'macadamia', 'filbert', 'praline', 'marzipan', 'nutella', 'gianduja', 'frangipane', 'amaretto', 'nougat', 'amaretti', 'chestnut', 'nut butter', 'nut milk', 'baklava', 'dukkah'],
    maybe: ['pesto', 'granola', 'muesli', 'trail mix', 'mole', 'romesco', 'coconut', 'pine nut', 'chocolate', 'vegan cheese', 'vegan cream cheese', 'vegan parmesan', 'vegan butter', 'non dairy', 'dairy free', 'korma', 'satay'],
    not: ['water chestnut', 'tiger nut'],
  },
  peanut: {
    terms: ['peanut', 'groundnut', 'satay', 'arachis', 'monkey nut'],
    maybe: ['trail mix', 'mixed nut', 'nut butter', 'mole', 'granola', 'pad thai', 'nut', 'gado gado', 'kare kare', 'massaman'],
    not: ['pine nut', 'tiger nut', 'brazil nut', 'macadamia nut', 'cashew nut'],
  },
  wheat: {
    terms: ['wheat', 'flour', 'bread', 'pasta', 'spaghetti', 'penne', 'fusilli', 'macaroni', 'linguine', 'fettuccine', 'tagliatelle', 'rigatoni', 'lasagna', 'lasagne', 'ravioli', 'tortellini', 'orzo', 'farfalle', 'noodle', 'ramen', 'udon', 'couscous', 'bulgur', 'semolina', 'durum', 'farro', 'spelt', 'kamut', 'einkorn', 'emmer', 'seitan', 'gluten', 'breadcrumb', 'panko', 'cracker', 'crouton', 'bagel', 'baguette', 'brioche', 'ciabatta', 'focaccia', 'sourdough', 'naan', 'pita', 'roti', 'chapati', 'croissant', 'muffin', 'biscuit', 'cookie', 'cake', 'pastry', 'filo', 'phyllo', 'pizza', 'pancake', 'waffle', 'dumpling', 'wonton', 'gyoza', 'gnocchi', 'toast', 'bun', 'tabbouleh', 'freekeh', 'breaded', 'pretzel', 'crumpet', 'challah', 'vermicelli', 'soba', 'tempura', 'beer', 'roux', 'matzo', 'graham', 'angel hair', 'bucatini', 'pappardelle', 'cannelloni', 'ziti', 'orecchiette', 'flatbread', 'bechamel', 'pie crust'],
    maybe: ['soy sauce', 'shoyu', 'teriyaki', 'hoisin', 'tortilla', 'wrap', 'gravy', 'sausage', 'meatball', 'oyster sauce', 'malt', 'seasoning mix', 'bouillon', 'stock cube', 'ponzu', 'roll', 'cereal', 'granola', 'surimi', 'miso', 'gochujang', 'batter', 'veggie burger', 'burger patty', 'falafel', 'worcestershire', 'imitation crab', 'black bean sauce', 'cream of mushroom', 'cream of chicken'],
    not: ['almond flour', 'coconut flour', 'rice flour', 'corn flour', 'cornflour', 'chickpea flour', 'gram flour', 'tapioca flour', 'potato flour', 'buckwheat flour', 'buckwheat', 'cassava flour', 'oat flour', 'sorghum flour', 'millet flour', 'quinoa flour', 'soy flour', 'teff flour', 'arrowroot flour', 'lentil pasta', 'chickpea pasta', 'red lentil pasta', 'black bean pasta', 'rice pasta', 'rice noodle', 'glass noodle', 'rice vermicelli', 'zucchini noodle', 'shirataki noodle', 'kelp noodle', 'mung bean noodle', 'corn tortilla', 'rice cake', 'rice cracker', 'graham masala', 'bread and butter pickle'],
  },
  gluten_grain: {
    terms: ['barley', 'rye', 'triticale', 'malt', 'pumpernickel', 'seitan', 'ale', 'lager', 'stout'],
    maybe: ['oat', 'oatmeal', 'granola', 'muesli'],
    not: ['ginger ale'],
  },
  soy: {
    terms: ['soy', 'soya', 'soybean', 'soyabean', 'tofu', 'tempeh', 'edamame', 'miso', 'natto', 'tamari', 'shoyu', 'teriyaki', 'hoisin', 'tvp', 'textured vegetable protein', 'bean curd', 'yuba', 'okara', 'doenjang', 'gochujang', 'ponzu', 'doubanjiang'],
    maybe: ['oyster sauce', 'black bean sauce', 'bouillon', 'stock cube', 'vegan', 'plant based', 'veggie burger', 'margarine', 'protein powder', 'chocolate', 'mayonnaise', 'mayo', 'worcestershire', 'imitation crab', 'surimi', 'ramen', 'vegetable oil'],
  },
  sesame: {
    terms: ['sesame', 'tahini', 'hummus', 'houmous', 'halva', 'halvah', 'gomasio', 'zaatar', 'za atar', 'benne', 'baba ganoush', 'baba ghanoush', 'furikake', 'dukkah', 'everything bagel', 'gochujang'],
    maybe: ['bagel', 'burger bun', 'bun', 'falafel', 'cracker', 'granola', 'breadstick', 'pita', 'bread', 'teriyaki', 'stir fry sauce', 'ramen'],
  },
  mustard: {
    terms: ['mustard', 'dijon', 'piccalilli'],
    maybe: ['curry powder', 'mayonnaise', 'mayo', 'vinaigrette', 'salad dressing', 'bbq sauce', 'barbecue sauce', 'curry paste', 'sausage', 'hot dog', 'pickle', 'ranch', 'caesar', 'honey mustard'],
  },
  celery: { terms: ['celery', 'celeriac'], maybe: ['stock', 'broth', 'bouillon', 'soup', 'mirepoix', 'gravy', 'bolognese', 'old bay'] },
  lupin: { terms: ['lupin', 'lupini', 'lupine'], maybe: ['gluten free'] },
  sulphite: {
    terms: ['sulphite', 'sulfite', 'wine', 'dried apricot', 'raisin', 'sultana', 'cider', 'champagne', 'prosecco', 'sherry'],
    maybe: ['vinegar', 'dried', 'molasse', 'sausage', 'pickle', 'sauerkraut', 'grape juice', 'lemon juice', 'lime juice', 'balsamic', 'shrimp'],
  },
  corn: { terms: ['corn', 'maize', 'cornstarch', 'cornmeal', 'cornflour', 'polenta', 'hominy', 'masa', 'grit', 'popcorn', 'corn tortilla', 'tortilla chip', 'nacho'], maybe: ['tortilla', 'baking powder', 'syrup', 'cereal', 'taco'], not: ['peppercorn', 'corned beef'] },

  pork: { terms: ['pork', 'bacon', 'ham', 'prosciutto', 'pancetta', 'chorizo', 'salami', 'pepperoni', 'lard', 'guanciale', 'speck', 'mortadella', 'nduja', 'capicola', 'soppressata', 'carnitas', 'carbonara', 'spam', 'bratwurst', 'andouille', 'serrano ham'], maybe: ['sausage', 'hot dog', 'frankfurter', 'meatball', 'gelatin', 'gelatine', 'marshmallow', 'refried bean', 'dumpling', 'gyoza', 'wonton', 'ramen'], not: ['turkey bacon', 'beef bacon', 'chicken sausage', 'turkey sausage', 'beef sausage', 'turkey ham', 'beef salami', 'beef pepperoni', 'turkey pepperoni', 'soy chorizo'] },
  meat: { terms: ['meat', 'beef', 'steak', 'veal', 'lamb', 'mutton', 'goat', 'venison', 'bison', 'rabbit', 'boar', 'chicken', 'turkey', 'duck', 'goose', 'quail', 'pheasant', 'poultry', 'sausage', 'hot dog', 'frankfurter', 'bratwurst', 'meatball', 'mince', 'pastrami', 'brisket', 'liver', 'kidney', 'tripe', 'oxtail', 'foie gras', 'pate', 'tallow', 'suet', 'schmaltz', 'gelatin', 'gelatine', 'jerky', 'bolognese', 'merguez', 'bresaola', 'sirloin', 'ribeye', 'short rib', 'spare rib', 'bone broth', 'marshmallow', 'corned beef', 'drumstick', 'kebab'], maybe: ['broth', 'stock', 'bouillon', 'gravy', 'refried bean', 'burger', 'dumpling', 'gyoza', 'wonton', 'ramen', 'demi glace'], not: ['kidney bean', 'goat cheese', 'mincemeat', 'beef tomato', 'beefsteak tomato', 'vegetable broth', 'vegetable stock', 'vegetable bouillon', 'mushroom broth', 'mushroom stock', 'coconut meat', 'black bean burger', 'hen of the wood', 'chicken of the wood', 'lamb lettuce'] },
  animal_other: { terms: ['honey', 'beeswax', 'royal jelly', 'bee pollen', 'gelatin', 'gelatine', 'lard', 'cochineal', 'carmine', 'isinglass'], not: ['honeydew', 'honeycrisp', 'honeynut'] },
  rennet_cheese: { terms: [], maybe: ['parmesan', 'parmigiano', 'pecorino', 'gorgonzola', 'gruyere', 'manchego', 'grana padano'] },
  alcohol: { terms: ['wine', 'beer', 'vodka', 'rum', 'whiskey', 'whisky', 'bourbon', 'brandy', 'cognac', 'sherry', 'marsala', 'port', 'mirin', 'sake', 'liqueur', 'gin', 'tequila', 'vermouth', 'champagne', 'prosecco', 'amaretto', 'ale', 'lager', 'stout', 'kirsch', 'cooking wine', 'shaoxing'], maybe: ['vanilla extract', 'cider'], not: ['wine vinegar', 'cider vinegar', 'ginger ale', 'root beer', 'ginger beer'] },
};

/** User-facing allergy names mapped to groups. Anything else is matched literally. */
const ALLERGY_ALIASES: Record<string, string[]> = {
  milk: ['milk'], dairy: ['milk'], lactose: ['milk'], 'lactose intolerance': ['milk'], 'lactose intolerant': ['milk'], 'cow milk': ['milk'], casein: ['milk'], whey: ['milk'], cheese: ['milk'],
  egg: ['egg'], fish: ['fish'], shellfish: ['shellfish'], crustacean: ['shellfish'], mollusc: ['shellfish'], mollusk: ['shellfish'], shrimp: ['shellfish'], prawn: ['shellfish'], crab: ['shellfish'], lobster: ['shellfish'], seafood: ['fish', 'shellfish'],
  'tree nut': ['tree_nut'], nut: ['tree_nut', 'peanut'], almond: ['tree_nut'], cashew: ['tree_nut'], walnut: ['tree_nut'], hazelnut: ['tree_nut'], pistachio: ['tree_nut'], pecan: ['tree_nut'],
  peanut: ['peanut'], groundnut: ['peanut'], wheat: ['wheat'], gluten: ['wheat', 'gluten_grain'], celiac: ['wheat', 'gluten_grain'], coeliac: ['wheat', 'gluten_grain'], 'celiac disease': ['wheat', 'gluten_grain'], 'coeliac disease': ['wheat', 'gluten_grain'],
  soy: ['soy'], soya: ['soy'], soybean: ['soy'], sesame: ['sesame'], mustard: ['mustard'], celery: ['celery'], lupin: ['lupin'], sulphite: ['sulphite'], sulfite: ['sulphite'], corn: ['corn'], maize: ['corn'], pork: ['pork'], 'red meat': ['meat', 'pork'], meat: ['meat', 'pork'], alcohol: ['alcohol'],
};

const DIET_GROUPS: Record<Diet, string[]> = {
  omnivore: [],
  pescatarian: ['meat', 'pork'],
  vegetarian: ['meat', 'pork', 'fish', 'shellfish', 'rennet_cheese'],
  vegan: ['meat', 'pork', 'fish', 'shellfish', 'milk', 'egg', 'animal_other'],
};

const LABELS: Record<string, string> = { tree_nut: 'tree nuts', gluten_grain: 'gluten', animal_other: 'an animal product', rennet_cheese: 'animal rennet', meat: 'meat', pork: 'pork', sulphite: 'sulphites' };
const label = (g: string) => LABELS[g] ?? g;

const prepared = new Map<string, { terms: string[]; maybe: string[]; not: string[] }>();
function group(id: string) {
  let g = prepared.get(id);
  if (!g) {
    const prep = (list: string[] = []) => list.map(phrase).sort((a, b) => b.length - a.length);
    const raw = GROUPS[id]!;
    prepared.set(id, (g = { terms: prep(raw.terms), maybe: prep(raw.maybe), not: prep(raw.not) }));
  }
  return g;
}

const STOP = new Set(['with', 'and', 'or', 'in', 'on', 'topped', 'plus', 'then', 'to']);

/** Removes "gluten free all purpose flour" but leaves "gluten free wrap with bread" its bread. */
function dropClaimed(text: string, claims: string[], terms: string[]): string {
  let out = text;
  for (const claim of claims) {
    const p = phrase(claim);
    for (let at = out.indexOf(p); at >= 0; at = out.indexOf(p, at + 3)) {
      const after = out.slice(at + p.length).split(' ').filter(Boolean);
      const stop = after.findIndex((w) => STOP.has(w) || w === '|');
      const span = after.slice(0, Math.min(stop < 0 ? 4 : stop, 4));
      let cut = 0;
      for (let n = 1; n <= span.length && !cut; n++) {
        if (terms.some((t) => ` ${span.slice(0, n).join(' ')} `.endsWith(t))) cut = n;
      }
      out = `${out.slice(0, at)} | ${after.slice(cut).join(' ')} `;
    }
  }
  return out;
}

/** Whether a piece of text names something in the group. */
export function matchGroup(text: string, id: string): 'yes' | 'maybe' | 'no' {
  const g = group(id);
  let rest = phrase(text);
  for (const n of g.not) rest = rest.replaceAll(n, ' | ');
  // "vegan cheese" is not dairy, but it may well be made of nuts, so `maybe` skips the claims.
  if (g.maybe.some((t) => rest.includes(t)) && !g.terms.some((t) => dropClaimed(rest, CLAIMS[id] ?? [], g.terms).includes(t))) {
    const cleared = dropClaimed(rest, CLAIMS[id] ?? [], [...g.terms, ...g.maybe]);
    return g.maybe.some((t) => cleared.includes(t)) ? 'maybe' : 'no';
  }
  return g.terms.some((t) => dropClaimed(rest, CLAIMS[id] ?? [], g.terms).includes(t)) ? 'yes' : 'no';
}

const normalizeId = (s: string) => phrase(s).trim();
const norm = (s: string) => normalizeId(s.replace(/\ballerg(y|ies|ic|en)\b|\bto\b|\bfree\b/gi, ' '));

export function allergyGroups(allergy: string): string[] | null {
  return ALLERGY_ALIASES[norm(allergy)] ?? null;
}

export interface CheckedIngredient {
  /** Every name we have for it: the model's, the fridge item's and the food record's. */
  names: string[];
  food?: DetailedFood | null;
}

export interface DietFinding { ingredient: string; reason: string }
export interface DietCheck {
  /** Any entry means the recipe must not be shown. */
  violations: DietFinding[];
  /** Things a person with this allergy should read the label of. */
  checkLabel: DietFinding[];
}

/** Text such as the title and steps can also name foods that are missing from the ingredient list. */
export function checkRecipe(ingredients: CheckedIngredient[], freeText: string[], profile: FoodPreferences): DietCheck {
  const out: DietCheck = { violations: [], checkLabel: [] };
  const seen = new Set<string>();
  const add = (list: DietFinding[], ingredient: string, reason: string) => {
    const key = `${ingredient}|${reason}`;
    if (!seen.has(key)) list.push({ ingredient, reason });
    seen.add(key);
  };

  const inspect = (id: string, strict: boolean, why: string) => {
    for (const ing of ingredients) {
      const name = ing.names[0] ?? 'ingredient';
      const food = ing.food;
      const declared = food?.allergens?.some((a) => allergyGroups(a)?.includes(id) || matchGroup(a, id) === 'yes');
      const traces = strict && food?.mayContain?.some((a) => allergyGroups(a)?.includes(id) || matchGroup(a, id) === 'yes');
      const inText = food?.ingredientsText ? matchGroup(food.ingredientsText, id) : 'no';
      const inName = [...ing.names, food?.name ?? ''].map((n) => matchGroup(n, id));
      // A complete source record settles a "maybe", but never overrules a plain "yes".
      const cleared = food?.allergens !== undefined && !!food.ingredientsText && !declared && inText === 'no';
      if (declared || traces || inText === 'yes' || inName.includes('yes')) add(out.violations, name, why);
      else if (inName.includes('maybe') && !cleared) add(strict ? out.violations : out.checkLabel, name, why);
      else if (strict && isBranded(food) && food?.allergens === undefined) add(out.checkLabel, name, why);
      else if (inText === 'maybe') add(out.checkLabel, name, why);
    }
    for (const t of freeText) {
      if (matchGroup(t, id) === 'yes') add(out.violations, 'the recipe text', why);
    }
  };
  const literal = (term: string, why: string) => {
    const p = norm(term);
    if (!p) return;
    const hit = (s: string) => phrase(s).includes(` ${p} `);
    for (const ing of ingredients) {
      const texts = [...ing.names, ing.food?.name ?? '', ing.food?.ingredientsText ?? '', ...(ing.food?.allergens ?? [])];
      if (texts.some(hit)) add(out.violations, ing.names[0] ?? 'ingredient', why);
    }
    if (freeText.some(hit)) add(out.violations, 'the recipe text', why);
  };

  for (const allergy of profile.allergies) {
    const groups = allergyGroups(allergy);
    groups?.forEach((g) => inspect(g, true, `${label(g)} allergy`));
    literal(allergy, `${groups ? label(groups[0]!) : allergy.trim()} allergy`);
  }
  for (const d of profile.dislikes) literal(d, `dislikes ${d.trim()}`);
  for (const g of DIET_GROUPS[profile.diet]) inspect(g, false, `not ${profile.diet} (${label(g)})`);
  return out;
}

const isBranded = (food?: DetailedFood | null) => !!food && (food.source === 'openfoodfacts' || !!food.brand);

/** True when a name is one of the foods the person wants help staying away from. */
export function matchesAny(name: string, terms: string[]): boolean {
  return terms.some((t) => phrase(t).trim() !== '' && phrase(name).includes(phrase(t)));
}
