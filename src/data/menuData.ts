export const BRAND = {
  fullName: 'Arcon Burguer — Na Brasa',
  shortName: 'Arcon Burguer',
  slogan: 'Brasa e Gelo em perfeita harmonia!',
  logoSrc: '/assets/aistudio/arcon_burguer_logo_4k_806b1fdb.png',
  medals: [
    '🥇 Hamburgueria na brasa de Prazeres',
    '🥇 Hamburgueria para refrigerista do Brasil',
  ],
  locationLabel: 'Prazeres – Jaboatão dos Guararapes, PE',
  locationShort: 'Prazeres – Jaboatão',
  mapsUrl: 'https://maps.app.goo.gl/BVgxPizskbQRBxU49',
  googleReviewUrl:
    'https://search.google.com/local/writereview?placeid=ChIJH-S5ic3hqgcReOC8kvd2ZVk',
  instagramHandle: '@arcon_burguer',
  instagramUrl: 'https://www.instagram.com/arcon_burguer/',
  whatsappDisplay: '+55 81 9539-4367',
  whatsappDigits: '558195394367',
  whatsappBaseUrl: 'https://wa.me/558195394367',
  hoursShortSummary: 'Ter–Sex e Dom 18h–22h30 • Sáb 18h–23h',
  deliveryFeeNotice:
    'Taxa de entrega confirmada diretamente no WhatsApp conforme o seu endereço.',
} as const;

export type BurgerNameStyle = 'r-gas' | 'psi' | 'gradient';
export type BurgerSauceMode = 'choice' | 'cheddar' | 'none';
export type BurgerLine = '100g' | '150g';

export interface BurgerItem {
  id: string;
  name: string;
  line: BurgerLine;
  price: number;
  pressure: 1 | 2 | 3 | 4 | 5;
  description: string;
  sauceMode: BurgerSauceMode;
  sauceHighlight?: string;
  nameStyle: BurgerNameStyle;
  featuredFullWidth?: boolean;
}

export interface SimpleMenuItem {
  id: string;
  name: string;
  price: number;
  category: 'porcoes' | 'bebidas' | 'molhos' | 'molho-extra' | 'adicionais';
  variants?: {
    label: string;
    price: number;
  }[];
}

export const PRESSURE_SCALE_GUIDE: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Pressão 1/5 — Clássico leve (1 blend 100g), ideal para fome moderada.',
  2: 'Pressão 2/5 — Encorpado na medida (1 blend 100g + acompanhamento clássico).',
  3: 'Pressão 3/5 — Duplo de respeito (2 blends 100g com cheddar cremoso).',
  4: 'Pressão 4/5 — Alta carga (duplo turbinado ou 150g premium recheado).',
  5: 'Pressão 5/5 — Pressão máxima (triplo 100g ou 150g com carne de sol e coalho).',
};

export const BURGERS_100G: BurgerItem[] = [
  {
    id: 'r-22',
    name: 'R-22',
    line: '100g',
    price: 15,
    pressure: 1,
    description:
      'Pão selado, blend de carne 100g, queijo, alface, tomate, cebola caramelizada.',
    sauceMode: 'choice',
    sauceHighlight: 'Molho à sua escolha',
    nameStyle: 'r-gas',
  },
  {
    id: 'r-134b',
    name: 'R-134b',
    line: '100g',
    price: 17,
    pressure: 2,
    description:
      'Pão selado, blend de carne 100g, queijo, ovo, alface, tomate, cebola.',
    sauceMode: 'choice',
    sauceHighlight: 'Molho à sua escolha',
    nameStyle: 'r-gas',
  },
  {
    id: 'r-410a',
    name: 'R-410a',
    line: '100g',
    price: 18,
    pressure: 2,
    description:
      'Pão selado, blend de carne 100g, queijo, bacon, alface, tomate, cebola caramelizada.',
    sauceMode: 'choice',
    sauceHighlight: 'Molho à sua escolha',
    nameStyle: 'r-gas',
  },
  {
    id: 'r-32',
    name: 'R-32',
    line: '100g',
    price: 18,
    pressure: 2,
    description:
      'Pão selado, blend de carne 100g, queijo, calabresa, alface, tomate, cebola caramelizada.',
    sauceMode: 'choice',
    sauceHighlight: 'Molho à sua escolha',
    nameStyle: 'r-gas',
  },
  {
    id: 'r-404a',
    name: 'R-404a',
    line: '100g',
    price: 25,
    pressure: 3,
    description:
      'Pão selado, 2 blends de carne 100g, queijo cheddar, alface, tomate, cebola caramelizada.',
    sauceMode: 'cheddar',
    sauceHighlight: 'Molho à base de cheddar',
    nameStyle: 'r-gas',
  },
  {
    id: 'r-600',
    name: 'R-600',
    line: '100g',
    price: 28,
    pressure: 4,
    description:
      'Pão selado, 2 blends de carne 100g, queijo cheddar, onion rings, bacon, alface, tomate, cebola caramelizada.',
    sauceMode: 'cheddar',
    sauceHighlight: 'Molho à base de cheddar',
    nameStyle: 'r-gas',
  },
  {
    id: 'r-290',
    name: 'R-290',
    line: '100g',
    price: 30,
    pressure: 5,
    description:
      'Pão selado, 3 blends de carne 100g, queijo cheddar, onion rings, alface, tomate, cebola caramelizada.',
    sauceMode: 'cheddar',
    sauceHighlight: 'Molho à base de cheddar',
    nameStyle: 'r-gas',
    featuredFullWidth: true,
  },
];

export const BURGERS_150G: BurgerItem[] = [
  {
    id: '500-psi',
    name: '500 psi',
    line: '150g',
    price: 32,
    pressure: 4,
    description:
      'Pão selado, blend de carne 150g, disco de toscana, queijo, onion rings, cream cheese, alface, tomate, cebola na brasa.',
    sauceMode: 'none',
    nameStyle: 'psi',
  },
  {
    id: 'vacuo',
    name: 'Vácuo',
    line: '150g',
    price: 32,
    pressure: 5,
    description:
      'Pão australiano, blend de carne 150g, queijo, carne de sol desfiada, queijo coalho, geleia de abacaxi com pimenta, alface, tomate, cebola caramelizada.',
    sauceMode: 'none',
    nameStyle: 'gradient',
  },
  {
    id: 'aguia',
    name: 'Águia',
    line: '150g',
    price: 32,
    pressure: 4,
    description:
      'Pão selado, catupiry empanado, carne de 150g, queijo, bacon caramelizado.',
    sauceMode: 'none',
    nameStyle: 'gradient',
    featuredFullWidth: true,
  },
];

export const ALL_BURGERS: BurgerItem[] = [...BURGERS_100G, ...BURGERS_150G];

export const PORCOES: SimpleMenuItem[] = [
  {
    id: 'batata',
    name: 'Batata',
    price: 7,
    category: 'porcoes',
    variants: [
      { label: 'P', price: 7 },
      { label: 'M', price: 10 },
    ],
  },
  { id: 'batata-recheada', name: 'Batata recheada', price: 27, category: 'porcoes' },
  { id: 'batata-premium', name: 'Batata premium', price: 32, category: 'porcoes' },
  { id: 'coxinha-frango', name: 'Coxinha de frango', price: 9, category: 'porcoes' },
  { id: 'coxinha-camarao', name: 'Coxinha de camarão', price: 11, category: 'porcoes' },
  { id: 'coxinha-charque', name: 'Coxinha de charque', price: 11, category: 'porcoes' },
  { id: 'coxinha-costela', name: 'Coxinha de costela', price: 11, category: 'porcoes' },
  { id: 'onion-rings-10', name: 'Onion rings (10 un.)', price: 15, category: 'porcoes' },
  { id: 'mini-coxinha', name: 'Mini coxinha', price: 15, category: 'porcoes' },
];

export const BEBIDAS: SimpleMenuItem[] = [
  { id: 'refri-lata', name: 'Refrigerante lata', price: 7, category: 'bebidas' },
  { id: 'coca-vidro', name: 'Coca vidro', price: 10, category: 'bebidas' },
  { id: 'coca-pet-1l', name: 'Coca pet 1L', price: 12, category: 'bebidas' },
  { id: 'guarana-litro', name: 'Guaraná litro', price: 10, category: 'bebidas' },
  { id: 'agua', name: 'Água', price: 2, category: 'bebidas' },
  { id: 'agua-com-gas', name: 'Água com gás', price: 4, category: 'bebidas' },
  { id: 'suco-natural', name: 'Suco natural', price: 5, category: 'bebidas' },
  { id: 'suco-com-leite', name: 'Suco com leite', price: 7, category: 'bebidas' },
  { id: 'limoneto', name: 'Limoneto', price: 8, category: 'bebidas' },
  { id: 'milkshake-tradicional', name: 'Milk-shake tradicional', price: 14, category: 'bebidas' },
  { id: 'milkshake-premium', name: 'Milk-shake premium', price: 18, category: 'bebidas' },
];

export const MOLHOS: SimpleMenuItem[] = [
  { id: 'molho-maionese-caseira', name: 'Maionese caseira', price: 2, category: 'molhos' },
  { id: 'molho-maionese-bacon', name: 'Maionese de bacon', price: 2, category: 'molhos' },
  { id: 'molho-mostarda-mel', name: 'Mostarda e mel', price: 2, category: 'molhos' },
  { id: 'molho-barbecue', name: 'Barbecue', price: 2, category: 'molhos' },
];

export const MOLHO_EXTRA: SimpleMenuItem[] = [
  { id: 'extra-adicional-molho', name: 'Adicional de molho', price: 2, category: 'molho-extra' },
  { id: 'extra-piscina-cheddar', name: 'Piscina de cheddar', price: 8, category: 'molho-extra' },
];

export const ADICIONAIS: SimpleMenuItem[] = [
  { id: 'add-queijo-coalho', name: 'Queijo coalho', price: 6, category: 'adicionais' },
  { id: 'add-onion-rings', name: 'Onion rings', price: 4, category: 'adicionais' },
  { id: 'add-ovo', name: 'Ovo', price: 3, category: 'adicionais' },
  { id: 'add-calabresa', name: 'Calabresa', price: 5, category: 'adicionais' },
  { id: 'add-blend-toscana', name: 'Blend de toscana', price: 6, category: 'adicionais' },
  { id: 'add-blend-100g', name: 'Blend de carne 100g', price: 7, category: 'adicionais' },
  { id: 'add-blend-150g', name: 'Blend de carne 150g', price: 11, category: 'adicionais' },
  { id: 'add-bacon', name: 'Bacon', price: 6, category: 'adicionais' },
];

export const INCLUDED_SAUCE_OPTIONS = MOLHOS.map((m) => m.name);

export const POPULAR_SEARCHES = [
  'Cheddar',
  'Bacon',
  '150g',
  'Batata',
  'Coxinha',
  'Milk-shake',
] as const;

export const CATEGORIES = [
  { id: 'hamburgueres', label: 'Hambúrgueres', shortLabel: 'Burgers', color: 'orange' },
  { id: 'porcoes', label: 'Porções', shortLabel: 'Porções', color: 'orange' },
  { id: 'bebidas', label: 'Bebidas', shortLabel: 'Bebidas', color: 'blue' },
  { id: 'molhos', label: 'Molhos', shortLabel: 'Molhos', color: 'slate' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const HOW_TO_ORDER_STEPS = [
  {
    id: 'step-1',
    number: '01',
    title: 'Escolha e personalize',
    description:
      'Explore a linha 100g ou 150g Premium, confira a escala de pressão no manômetro e clique em "+ Adicionar" para escolher o molho incluso, piscina de cheddar, adicionais ou observações.',
  },
  {
    id: 'step-2',
    number: '02',
    title: 'Revise sua sacola',
    description:
      'Adicione porções, batata P ou M e bebidas geladas. Abra sua sacola no botão laranja flutuante para ajustar quantidades e conferir o subtotal em tempo real.',
  },
  {
    id: 'step-3',
    number: '03',
    title: 'Envie pronto no WhatsApp',
    description:
      'Escolha Delivery ou Retirada no Local, informe seu nome, endereço e forma de pagamento. O pedido sai todo formatado direto para o WhatsApp da Arcon Burguer!',
  },
] as const;
