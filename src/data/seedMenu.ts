import type { MenuCategory, MenuItem, StoreConfig } from '../types';

export const HERO_IMAGE_PATH = '/src/assets/images/hero_smash_burger_1795947539119.jpg';

export const GALLERY_IMAGES: { label: string; path: string }[] = [
  {
    label: 'Duplo Smash Bacon',
    path: '/src/assets/images/burger_classico_duplo_1795947539733.jpg',
  },
  {
    label: 'Brasa Melt Caramelizado',
    path: '/src/assets/images/burger_melt_caramelizado_1795952615665.jpg',
  },
  {
    label: 'Chicken Crocante',
    path: '/src/assets/images/burger_frango_crocante_1795947540012.jpg',
  },
  {
    label: 'Combo Brasa BBQ',
    path: '/src/assets/images/combo_artesanal_especial_1795947541117.jpg',
  },
  {
    label: 'Batata Cheddar & Bacon',
    path: '/src/assets/images/porcao_batata_bacon_1795947540151.jpg',
  },
  {
    label: 'Milkshake Chocolate Belga',
    path: '/src/assets/images/shake_chocolate_belga_1795947541003.jpg',
  },
  {
    label: 'Soda Limão Siciliano',
    path: '/src/assets/images/soda_limao_siciliano_1795952615433.jpg',
  },
  {
    label: 'Refrigerante Lata Gelado',
    path: '/src/assets/images/refrigerante_lata_gelado_1795952615954.jpg',
  },
  {
    label: 'Brownie com Doce de Leite',
    path: '/src/assets/images/brownie_doce_leite_1795952615923.jpg',
  },
  {
    label: 'Smash na Chapa (Hero)',
    path: '/src/assets/images/hero_smash_burger_1795947539119.jpg',
  },
];

export const DEFAULT_MENU_CATEGORIES: MenuCategory[] = [
  {
    id: 'burgers',
    name: 'Lanches',
    description: 'Smash burgers prensados na chapa e sanduíches artesanais no pão brioche.',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'combos',
    name: 'Combos',
    description: 'Lanches completos com fritas crocantes e acompanhamentos da casa.',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'porcoes',
    name: 'Porções',
    description: 'Batatas temperadas e acompanhamentos ideais para compartilhar.',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'bebidas',
    name: 'Bebidas',
    description: 'Milkshakes artesanais, sodas italianas e refrigerantes gelados.',
    sortOrder: 4,
    active: true,
  },
  {
    id: 'sobremesas',
    name: 'Sobremesas',
    description: 'Doces preparados diariamente na nossa cozinha.',
    sortOrder: 5,
    active: true,
  },
];

export function getCategoryName(categoryId: string, categories: MenuCategory[]): string {
  const found = categories.find((c) => c.id === categoryId);
  if (found) return found.name;
  const fallback = DEFAULT_MENU_CATEGORIES.find((c) => c.id === categoryId);
  return fallback ? fallback.name : categoryId;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  storeName: 'Brasa & Pão',
  tagline: 'Smash burgers artesanais, fritas crocantes e shakes preparados na hora.',
  whatsappNumber: '5511999999999',
  isOpen: true,
  openingHours: 'Ter a Dom · 18:00 às 23:30',
  openTime: '18:00',
  closeTime: '23:30',
  address: 'Rua Augusta, 1420 · Consolação, São Paulo',
  deliveryFee: 7.9,
  estimatedPrepTime: '20–30 min',
  estimatedTime: '30–40 min',
};

export const DEFAULT_MENU_ITEMS: MenuItem[] = [
  {
    id: 'burger-duplo-smash',
    name: 'Duplo Smash da Casa',
    description:
      'Dois blends bovinos 90g prensados na chapa, queijo cheddar duplo, bacon crocante, alface americana, tomate e maionese defumada no pão brioche selado.',
    price: 36.9,
    category: 'burgers',
    imageUrl: '/src/assets/images/burger_classico_duplo_1795947539733.jpg',
    available: true,
    featured: true,
    prepTimeMinutes: 15,
    sortOrder: 1,
    options: [
      { id: 'extra-cheddar', label: 'Queijo cheddar extra', priceDelta: 5.0 },
      { id: 'extra-bacon', label: 'Bacon crocante extra', priceDelta: 6.0 },
      { id: 'extra-blend', label: 'Hambúrguer extra 90g', priceDelta: 9.0 },
      { id: 'sem-alface', label: 'Remover alface', priceDelta: 0 },
      { id: 'sem-tomate', label: 'Remover tomate', priceDelta: 0 },
    ],
  },
  {
    id: 'burger-chicken-crocante',
    name: 'Crispy Chicken & Slaw',
    description:
      'Sobrecoxa empanada na farinha panko, salada coleslaw crocante, picles artesanal da casa e maionese de ervas picante no pão brioche.',
    price: 32.9,
    category: 'burgers',
    imageUrl: '/src/assets/images/burger_frango_crocante_1795947540012.jpg',
    available: true,
    featured: true,
    prepTimeMinutes: 16,
    sortOrder: 2,
    options: [
      { id: 'extra-cheddar', label: 'Queijo cheddar extra', priceDelta: 5.0 },
      { id: 'extra-bacon', label: 'Bacon crocante extra', priceDelta: 6.0 },
      { id: 'sem-picles', label: 'Remover picles', priceDelta: 0 },
      { id: 'sem-slaw', label: 'Remover salada coleslaw', priceDelta: 0 },
    ],
  },
  {
    id: 'burger-cebola-caramelizada',
    name: 'Brasa Melt Caramelizado',
    description:
      'Dois smash burgers suculentos, cheddar derretido, bacon fatiado, cebola caramelizada lentamente no shoyu e rúcula no pão brioche.',
    price: 38.9,
    category: 'burgers',
    imageUrl: '/src/assets/images/burger_melt_caramelizado_1795952615665.jpg',
    available: true,
    featured: false,
    prepTimeMinutes: 16,
    sortOrder: 3,
    options: [
      { id: 'extra-cheddar', label: 'Queijo cheddar extra', priceDelta: 5.0 },
      { id: 'extra-bacon', label: 'Bacon crocante extra', priceDelta: 6.0 },
      { id: 'sem-cebola', label: 'Remover cebola caramelizada', priceDelta: 0 },
      { id: 'sem-rucula', label: 'Remover rúcula', priceDelta: 0 },
    ],
  },
  {
    id: 'combo-brasa-bbq',
    name: 'Combo Brasa BBQ & Anéis',
    description:
      'Burger 160g na brasa com cheddar, tiras de bacon, molho barbecue artesanal, onion rings crocantes, fritas rústicas e molho aioli.',
    price: 54.9,
    category: 'combos',
    imageUrl: '/src/assets/images/combo_artesanal_especial_1795947541117.jpg',
    available: true,
    featured: true,
    prepTimeMinutes: 20,
    sortOrder: 4,
    options: [
      { id: 'extra-cheddar', label: 'Queijo cheddar extra no burger', priceDelta: 5.0 },
      { id: 'extra-aioli', label: 'Pote extra de molho aioli', priceDelta: 4.0 },
      { id: 'sem-cebola-roxa', label: 'Remover cebola roxa', priceDelta: 0 },
      { id: 'sem-rucula', label: 'Remover rúcula', priceDelta: 0 },
    ],
  },
  {
    id: 'porcao-batata-cheddar-bacon',
    name: 'Fritas Cheddar & Bacon',
    description:
      'Porção generosa de batatas fritas crocantes cobertas com creme de cheddar artesanal, cubos de bacon defumado e cebolinha fresca.',
    price: 29.9,
    category: 'porcoes',
    imageUrl: '/src/assets/images/porcao_batata_bacon_1795947540151.jpg',
    available: true,
    featured: false,
    prepTimeMinutes: 12,
    sortOrder: 5,
    options: [
      { id: 'extra-cheddar-porcao', label: 'Dobro de creme de cheddar', priceDelta: 6.5 },
      { id: 'extra-bacon-porcao', label: 'Dobro de bacon crocante', priceDelta: 7.0 },
      { id: 'sem-cebolinha', label: 'Remover cebolinha', priceDelta: 0 },
    ],
  },
  {
    id: 'bebida-shake-belga',
    name: 'Milkshake Chocolate Belga',
    description:
      'Sorvete artesanal batido com ganache de chocolate meio amargo belga 54%, finalizado com raspas de chocolate e cacau.',
    price: 24.9,
    category: 'bebidas',
    imageUrl: '/src/assets/images/shake_chocolate_belga_1795947541003.jpg',
    available: true,
    featured: true,
    prepTimeMinutes: 6,
    sortOrder: 6,
    options: [
      { id: 'extra-chantilly', label: 'Chantilly artesanal', priceDelta: 4.0 },
      { id: 'extra-calda', label: 'Calda extra de chocolate', priceDelta: 3.5 },
      { id: 'sem-raspas', label: 'Sem raspas de chocolate', priceDelta: 0 },
    ],
  },
  {
    id: 'bebida-limonada-siciliana',
    name: 'Soda Italiana de Limão Siciliano',
    description:
      'Água com gás bem gelada, xarope natural de limão siciliano, rodelas frescas e folhas de hortelã (400ml).',
    price: 13.9,
    category: 'bebidas',
    imageUrl: '/src/assets/images/soda_limao_siciliano_1795952615433.jpg',
    available: true,
    featured: false,
    prepTimeMinutes: 3,
    sortOrder: 7,
    options: [
      { id: 'sem-gelo', label: 'Pouco gelo', priceDelta: 0 },
      { id: 'sem-hortela', label: 'Sem hortelã', priceDelta: 0 },
    ],
  },
  {
    id: 'bebida-refrigerante-lata',
    name: 'Refrigerante Lata 350ml',
    description:
      'Coca-Cola, Coca-Cola Zero ou Guaraná Antarctica trincando de gelado. Informe o sabor nas observações.',
    price: 7.5,
    category: 'bebidas',
    imageUrl: '/src/assets/images/refrigerante_lata_gelado_1795952615954.jpg',
    available: true,
    featured: false,
    prepTimeMinutes: 1,
    sortOrder: 8,
    options: [],
  },
  {
    id: 'sobremesa-brownie-quente',
    name: 'Brownie Quente com Doce de Leite',
    description:
      'Brownie de chocolate 70% assado na casa com casquinha crocante, servido morno com colherada de doce de leite cremoso.',
    price: 18.9,
    category: 'sobremesas',
    imageUrl: '/src/assets/images/brownie_doce_leite_1795952615923.jpg',
    available: true,
    featured: false,
    prepTimeMinutes: 6,
    sortOrder: 9,
    options: [
      { id: 'extra-sorvete', label: 'Bola de sorvete de creme', priceDelta: 7.5 },
      { id: 'extra-doce-leite', label: 'Doce de leite extra', priceDelta: 4.5 },
    ],
  },
];
