import type { Aisle } from '@countable/shared';
import { words } from './names';

/** Shop order: whole foods first, snacks near the end. */
export const AISLES: readonly { id: Aisle; label: string }[] = [
  { id: 'produce', label: 'Fruit and vegetables' },
  { id: 'meat-seafood', label: 'Meat and seafood' },
  { id: 'dairy-eggs', label: 'Dairy and eggs' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'frozen', label: 'Frozen' },
  { id: 'beverages', label: 'Drinks' },
  { id: 'household', label: 'Household' },
  { id: 'other', label: 'Other' },
  { id: 'snacks-sweets', label: 'Snacks and sweets' },
];

const KEYWORDS: Partial<Record<Aisle, string>> = {
  produce:
    'apple,apricot,arugula,asparagus,avocado,banana,basil,bean sprout,beet,bell pepper,berry,blackberry,blueberry,bok choy,broccoli,brussels sprout,cabbage,carrot,cauliflower,celery,cherry,cilantro,clementine,coriander,corn on the cob,cucumber,dill,eggplant,fennel,fruit,garlic,ginger,grape,grapefruit,green bean,green onion,herb,jalapeno,kale,kiwi,leek,lemon,lettuce,lime,mango,melon,mint,mushroom,nectarine,onion,orange,parsley,parsnip,peach,pear,pepper,pineapple,plum,potato,pumpkin,radish,raspberry,rosemary,salad,scallion,shallot,spinach,squash,strawberry,sweet potato,thyme,tomato,turnip,vegetable,watermelon,zucchini',
  'meat-seafood':
    'bacon,beef,chicken,cod,crab,duck,fish,ham,lamb,meat,meatball,pork,prawn,salmon,sausage,shrimp,steak,tilapia,trout,turkey,veal',
  'dairy-eggs':
    'butter,buttermilk,cheddar,cheese,cottage cheese,cream,cream cheese,creme fraiche,egg,feta,kefir,milk,mozzarella,oat milk,almond milk,soy milk,parmesan,ricotta,sour cream,tofu,yogurt,yoghurt,hummus',
  bakery: 'bagel,baguette,bread,bun,croissant,english muffin,muffin,naan,pita,roll,sourdough,tortilla',
  pantry:
    'almond,almond butter,baking powder,baking soda,barley,bean,black bean,black pepper,bouillon,broth,bulgur,canned corn,canned tomato,canned tuna,cashew,cereal,chicken broth,chicken stock,chickpea,chili powder,cinnamon,cocoa powder,coconut milk,cornstarch,couscous,cumin,curry paste,curry powder,flour,garlic powder,granola,honey,ketchup,lentil,maple syrup,mayonnaise,mustard,noodle,nut,oat,oil,olive,olive oil,onion powder,oregano,paprika,pasta,pasta sauce,peanut butter,quinoa,raisin,red pepper flake,rice,salsa,salt,seed,soy sauce,spaghetti,spice,stock,sugar,tahini,tomato paste,tomato sauce,tuna,vanilla,vegetable broth,vegetable oil,vegetable stock,vinegar,walnut,yeast',
  frozen: 'frozen,ice cream,sorbet,gelato,popsicle,frozen yogurt,frozen pizza,pizza',
  beverages: 'apple juice,beer,coffee,cola,energy drink,juice,kombucha,lemonade,orange juice,seltzer,soda,sparkling water,tea,water,wine',
  'snacks-sweets':
    'biscuit,brownie,cake,candy,caramel,chip,chocolate,chocolate chip,cookie,cracker,cupcake,dark chocolate,donut,doughnut,granola bar,gummy,gummy bear,popcorn,potato chip,pretzel,tortilla chip',
  household:
    'aluminum foil,battery,bleach,detergent,dish soap,foil,laundry detergent,paper towel,parchment paper,shampoo,soap,sponge,tissue,toilet paper,toothpaste,trash bag',
};

const PHRASES: { aisle: Aisle; phrase: string; length: number }[] = Object.entries(KEYWORDS).flatMap(
  ([aisle, list]) => list.split(',').map((k) => {
    const w = words(k);
    return { aisle: aisle as Aisle, phrase: ` ${w.join(' ')} `, length: w.length };
  }),
);

/** Best guess from the name. Longer phrases win, then the one nearest the end ('tomato soup' is soup). */
export function guessAisle(name: string): Aisle {
  const tokens = words(name);
  if (tokens.includes('frozen')) return 'frozen';
  if (tokens.includes('canned') || tokens.includes('dried')) return 'pantry';
  const text = ` ${tokens.join(' ')} `;
  let best: { aisle: Aisle; length: number; at: number } | undefined;
  for (const { aisle, phrase, length } of PHRASES) {
    const start = text.lastIndexOf(phrase);
    if (start < 0) continue;
    const at = start + phrase.length;
    if (!best || length > best.length || (length === best.length && at > best.at)) best = { aisle, length, at };
  }
  return best?.aisle ?? 'other';
}
