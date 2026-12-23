/**
 * Demo data for MeShop: categories, products (built from the original
 * prototype photos in /src/image, converted to WebP), banners, coupons,
 * users, reviews and 12 months of orders for the analytics dashboard.
 *
 *   npm run seed            → wipes and reseeds the database
 */
import { pathToFileURL } from 'node:url';
import slugify from 'slugify';
import { env } from '../config/env.js';
import { roundMoney } from '../services/pricing.js';
import { prepareSeedImages } from './images.js';
import { Banner, Cart, Category, Coupon, Order, Product, Review, Subscriber, User } from '../models/index.js';

const slug = (s) => slugify(s, { lower: true, strict: true, locale: 'fr' });
const sizes = (prefix, stocks, price, discountPrice) =>
  ['S', 'M', 'L', 'XL'].map((size, i) => ({
    sku: `${prefix}-${size}`,
    name: `Taille ${size}`,
    options: { taille: size },
    stock: stocks[i],
    ...(price && { price }),
    ...(discountPrice && { discountPrice }),
  }));

const days = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);

// Deterministic pseudo-random generator so the demo data is stable between runs.
let state = 42;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

export async function seed({ reset = false } = {}) {
  // The default password is public (README): never create a production admin with it.
  if (env.isProd && env.seedAdminPassword.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be set (>= 12 chars) to seed a production database');
  }
  const adminPassword = env.seedAdminPassword || 'Admin123!';
  if (reset) {
    await Promise.all([Banner, Cart, Category, Coupon, Order, Product, Review, Subscriber, User].map((M) => M.deleteMany({})));
  }
  console.log('[seed] Preparing images...');

  const img = await prepareSeedImages();

  console.log('[seed] Creating categories, products, banners and coupons...');
  const cats = await Category.insertMany([
    { name: 'Vêtements', slug: 'vetements', icon: 'fa-shirt', image: img.blazerIvory, order: 1, description: 'Robes, blazers et tenues élégantes.' },
    { name: 'Beauté', slug: 'beaute', icon: 'fa-wand-magic-sparkles', image: img.makeupSet, order: 2, description: 'Maquillage et soins.' },
    { name: 'Bijoux', slug: 'bijoux', icon: 'fa-gem', image: img.jewelrySet, order: 3, description: 'Colliers, bagues et montres.' },
    { name: 'Accessoires', slug: 'accessoires', icon: 'fa-bag-shopping', image: img.bag, order: 4, description: 'Sacs et accessoires esthétiques.' },
  ]);
  const cat = Object.fromEntries(cats.map((c) => [c.slug, c._id]));

  const fabric = (v) => ({ name: 'Matière', value: v });
  const productsData = [
    {
      title: 'Blazer Ivoire Élégance', brand: 'MeShop Atelier', category: cat.vetements, price: 59000, discountPrice: 46000,
      images: [img.blazerIvory], isFeatured: true, variants: sizes('BLZ-IVO', [6, 12, 8, 3]),
      description: 'Blazer coupe droite à un bouton, revers crantés et poches à rabat. Une pièce intemporelle qui sublime chaque tenue, du bureau au dîner.',
      attributes: [fabric('Polyester recyclé & viscose'), { name: 'Coupe', value: 'Droite' }, { name: 'Entretien', value: 'Lavage à 30°C' }],
    },
    {
      title: 'Robe Émeraude Nœud', brand: 'MeShop Atelier', category: cat.vetements, price: 49000,
      images: [img.dressBow], isFeatured: true, variants: sizes('RB-EME', [4, 9, 7, 2]),
      description: 'Robe midi vert émeraude à décolleté cœur, manches bouffantes et nœud sculptural. Parfaite pour les beaux jours et les cérémonies.',
      attributes: [fabric('Crêpe fluide'), { name: 'Longueur', value: 'Midi' }],
    },
    {
      title: 'Robe Satin Vert Forêt', brand: 'Maison Lune', category: cat.vetements, price: 65000, discountPrice: 52000,
      images: [img.dressSatin], variants: sizes('RB-SAT', [3, 5, 5, 1]),
      description: 'Robe portefeuille en satin fluide, encolure en V torsadée et ceinture à nouer. Un tombé lumineux pour vos soirées.',
      attributes: [fabric('Satin'), { name: 'Manches', value: '3/4 bouffantes' }],
    },
    {
      title: 'Blouse Cache-Cœur Crème', brand: 'Maison Lune', category: cat.vetements, price: 32500,
      images: [img.blouse], variants: sizes('BL-CRM', [10, 15, 10, 6]),
      description: 'Blouse cache-cœur satinée, manches longues élastiquées et lien à nouer à la taille. Se porte aussi bien avec un jean qu’un pantalon tailleur.',
      attributes: [fabric('Satin de viscose')],
    },
    {
      title: 'Tailleur Camel Signature', brand: 'MeShop Atelier', category: cat.vetements, price: 91000,
      images: [img.suitCamel], isFeatured: true, variants: sizes('TL-CML', [2, 6, 4, 2]),
      description: 'Ensemble veste cintrée et pantalon taille haute à ceinture nouée. L’élégance professionnelle, version chaleureuse.',
      attributes: [fabric('Crêpe stretch'), { name: 'Inclus', value: 'Veste + pantalon' }],
    },
    {
      title: 'Robe de Soirée Pailletée Argent', brand: 'Nuit Étoilée', category: cat.vetements, price: 78000, discountPrice: 58500,
      images: [img.silver], isFeatured: true, dealEndsAt: days(3), variants: sizes('RB-ARG', [3, 4, 2, 1]),
      description: 'Robe courte à fines bretelles entièrement brodée de sequins argentés. Brillez à toutes vos fêtes !',
      attributes: [fabric('Tulle & sequins'), { name: 'Longueur', value: 'Courte' }],
    },
    {
      title: 'Robe Rouge Passion', brand: 'Nuit Étoilée', category: cat.vetements, price: 46000,
      images: [img.red], stockSKU: 3,
      description: 'Robe rouge à bretelles et corsage plissé, taille ajustée. La pièce audacieuse de votre garde-robe.',
      attributes: [fabric('Mousseline'), { name: 'Taille unique', value: 'S/M' }],
    },
    {
      title: 'Rouge à Lèvres Velours', brand: 'Lumière Beauté', category: cat.beaute, price: 13000,
      images: [img.lipstick], isFeatured: true,
      variants: [
        { sku: 'RAL-FRA', name: 'Framboise', options: { teinte: 'Framboise' }, stock: 25 },
        { sku: 'RAL-COR', name: 'Corail', options: { teinte: 'Corail' }, stock: 14 },
        { sku: 'RAL-NUD', name: 'Nude rosé', options: { teinte: 'Nude rosé' }, stock: 4 },
      ],
      description: 'Rouge à lèvres au fini velours mat, tenue 12h et soin à l’huile de jojoba.',
      attributes: [{ name: 'Fini', value: 'Mat velours' }, { name: 'Contenance', value: '3,5 g' }],
    },
    {
      title: 'Vernis à Ongles Glossy', brand: 'Lumière Beauté', category: cat.beaute, price: 6500,
      images: [img.polish],
      variants: [
        { sku: 'VRN-ROS', name: 'Rose bonbon', options: { teinte: 'Rose bonbon' }, stock: 30 },
        { sku: 'VRN-COR', name: 'Corail', options: { teinte: 'Corail' }, stock: 18 },
        { sku: 'VRN-NUD', name: 'Pêche', options: { teinte: 'Pêche' }, stock: 0 },
      ],
      description: 'Vernis effet gel ultra-brillant, séchage rapide et application facile.',
      attributes: [{ name: 'Contenance', value: '10 ml' }],
    },
    {
      title: 'Poudre Perles Bonne Mine', brand: 'Lumière Beauté', category: cat.beaute, price: 16500, discountPrice: 13000,
      images: [img.blush], stockSKU: 22,
      description: 'Perles de poudre illuminatrices pour un teint frais et un effet bonne mine naturel.',
      attributes: [{ name: 'Contenance', value: '25 g' }],
    },
    {
      title: 'Coffret Maquillage Essentiel', brand: 'Lumière Beauté', category: cat.beaute, price: 39500,
      images: [img.makeupSet, img.lipstick, img.polish, img.blush], isFeatured: true, stockSKU: 12,
      description: 'Le kit complet : rouge à lèvres, deux vernis, poudre perles et pinceau kabuki. L’idée cadeau parfaite.',
      attributes: [{ name: 'Contenu', value: '5 produits' }],
    },
    {
      title: 'Collier Rubis Royal', brand: 'Éclat d’Or', category: cat.bijoux, price: 97500,
      images: [img.necklace], isFeatured: true, stockSKU: 5,
      description: 'Collier plastron doré orné de pierres rouges façon rubis. Une pièce statement pour les grandes occasions.',
      attributes: [{ name: 'Métal', value: 'Laiton plaqué or 18 carats' }],
    },
    {
      title: 'Pendentif Améthyste Doré', brand: 'Éclat d’Or', category: cat.bijoux, price: 52000,
      images: [img.pendant], stockSKU: 9,
      description: 'Double chaîne fine et pendentif pierre violette, en écho à l’univers MeShop.',
      attributes: [{ name: 'Longueur', value: '42 + 5 cm' }],
    },
    {
      title: 'Bagues Trio Or', brand: 'Éclat d’Or', category: cat.bijoux, price: 38500, dealEndsAt: days(5),
      images: [img.rings],
      variants: [
        { sku: 'BAG-52', name: 'Taille 52', options: { taille: '52' }, stock: 6 },
        { sku: 'BAG-54', name: 'Taille 54', options: { taille: '54' }, stock: 8 },
        { sku: 'BAG-56', name: 'Taille 56', options: { taille: '56' }, stock: 3 },
      ],
      description: 'Lot de bagues dorées serties de pierres colorées, à porter seules ou accumulées.',
      attributes: [{ name: 'Métal', value: 'Acier inoxydable doré' }],
    },
    {
      title: 'Montre Dorée Classique', brand: 'Éclat d’Or', category: cat.bijoux, price: 84500, discountPrice: 71500,
      images: [img.watch], stockSKU: 0,
      description: 'Montre à cadran nacré et bracelet maillons dorés. Mouvement quartz, étanche 3 ATM.',
      attributes: [{ name: 'Diamètre', value: '32 mm' }],
    },
    {
      title: 'Tote Bag MeShop Violet', brand: 'MeShop', category: cat.accessoires, price: 19500,
      images: [img.bag], stockSKU: 40, isFeatured: true,
      description: 'Le sac emblématique MeShop, en papier kraft renforcé violet avec cœur. Pour emporter vos coups de cœur partout.',
      attributes: [{ name: 'Dimensions', value: '38 × 30 × 12 cm' }],
    },
  ];

  const products = [];
  for (const p of productsData) {
    // Product.create runs the save hooks (variant stock sum, effective price).
    products.push(await Product.create({ ...p, slug: slug(p.title), images: p.images.filter(Boolean) }));
  }
  const bySlug = Object.fromEntries(products.map((p) => [p.slug, p]));

  await Banner.insertMany([
    {
      placement: 'hero', order: 1, image: img.heroMain,
      title: 'Tombez amoureux du shopping avec MeShop',
      subtitle: 'Mode, beauté et bijoux sélectionnés avec soin. Livraison offerte dès 30 000 FCFA.',
      ctaText: 'Acheter maintenant', ctaLink: '/shop',
    },
    {
      placement: 'hero', order: 2, image: img.heroSilver,
      title: 'La collection Soirée est arrivée',
      subtitle: 'Paillettes, satin et couleurs vibrantes pour briller à chaque fête.',
      ctaText: 'Explorer la collection', ctaLink: '/shop?category=vetements',
    },
    {
      placement: 'hero', order: 3, image: img.heroMakeup,
      title: 'Beauté : l’éclat au quotidien',
      subtitle: 'Rouges à lèvres, vernis et poudres pour sublimer votre style.',
      ctaText: 'Découvrir', ctaLink: '/shop?category=beaute',
    },
    {
      placement: 'deal', order: 1, image: img.silver,
      title: 'Vente flash Soirée', subtitle: 'La robe pailletée argent à prix doux.',
      discountLabel: '-25 %', ctaText: 'J’en profite', ctaLink: `/product/${bySlug[slug('Robe de Soirée Pailletée Argent')].slug}`, endsAt: days(3),
    },
    {
      placement: 'deal', order: 2, image: img.rings,
      title: 'Semaine des bijoux', subtitle: 'Code BIJOUX15 : -15 % dès 30 000 FCFA d’achat.',
      discountLabel: '-15 %', ctaText: 'Voir les bijoux', ctaLink: '/shop?category=bijoux', endsAt: days(5),
    },
    {
      placement: 'deal', order: 3, image: img.heroRed,
      title: 'Rouge Passion', subtitle: 'Dernières pièces disponibles !',
      discountLabel: 'Stock limité', ctaText: 'Vite !', ctaLink: `/product/${slug('Robe Rouge Passion')}`, endsAt: days(2),
    },
  ]);

  await Coupon.insertMany([
    { code: 'BIENVENUE10', type: 'percent', value: 10 },
    { code: 'BIJOUX15', type: 'percent', value: 15, minAmount: 30000, expiresAt: days(30) },
    // Same dates and value as frontend/src/components/ChristmasPromo.jsx
    { code: 'NOEL20', type: 'percent', value: 20, startsAt: new Date('2026-12-25T00:00:00+01:00'), expiresAt: new Date('2027-01-01T00:00:00+01:00') },
    { code: 'MOINS3000', type: 'fixed', value: 3000, minAmount: 20000 },
  ]);

  console.log('[seed] Creating users, reviews and order history...');
  const admin = await User.create({ name: 'Admin MeShop', email: 'admin@meshop.com', password: adminPassword, role: 'admin', lastLoginAt: new Date() });
  const demo = await User.create({
    name: 'Client Démo', email: 'client@meshop.com', password: 'Client123!', lastLoginAt: new Date(),
    addresses: [{ fullName: 'Client Démo', phone: '+33 6 12 34 56 78', street: '12 rue de la Paix', city: 'Paris', postalCode: '75002', country: 'France', isDefault: true }],
  });

  const names = ['Aïcha Diallo', 'Sophie Martin', 'Fatou Ndiaye', 'Camille Bernard', 'Inès Benali', 'Léa Dubois', 'Grace Mensah', 'Chloé Laurent', 'Mariam Traoré', 'Emma Petit', 'Nadia Haddad', 'Julie Moreau'];
  const cities = [['Paris', '75011'], ['Lyon', '69002'], ['Marseille', '13001'], ['Bordeaux', '33000'], ['Lille', '59000'], ['Nantes', '44000']];
  const customers = [demo];
  for (const [i, name] of names.entries()) {
    const [city, postalCode] = cities[i % cities.length];
    customers.push(
      await User.create({
        name,
        email: `${slug(name).replace(/-/g, '.')}@example.com`,
        password: 'Client123!',
        createdAt: new Date(Date.now() - (30 + i * 25) * 86400000),
        lastLoginAt: i % 3 === 0 ? new Date(Date.now() - i * 86400000) : new Date(Date.now() - 90 * 86400000),
        addresses: [{ fullName: name, street: `${10 + i} avenue des Lilas`, city, postalCode, country: 'France', isDefault: true }],
      })
    );
  }

  const comments = {
    5: ['Magnifique, encore plus beau en vrai !', 'Qualité au top et livraison rapide. Je recommande MeShop les yeux fermés.', 'Coup de cœur absolu, je l’ai déjà portée trois fois.', 'Parfait, conforme à la description. Emballage soigné.'],
    4: ['Très joli produit, taille un peu grand.', 'Belle qualité, j’aurais aimé plus de couleurs.', 'Très satisfaite, livraison en 3 jours.'],
    3: ['Correct mais la couleur est légèrement différente de la photo.'],
  };

  // ~70 paid orders spread over the past 12 months.
  const statuses = ['Delivered', 'Delivered', 'Delivered', 'Shipped', 'Processing', 'Cancelled'];
  const soldCount = new Map();
  const purchases = [];
  for (let i = 0; i < 70; i += 1) {
    const user = pick(customers.slice(1).concat(demo));
    const daysAgo = Math.floor(rand() * 360) + 1;
    const createdAt = new Date(Date.now() - daysAgo * 86400000);
    const items = [];
    const lines = 1 + Math.floor(rand() * 3);
    for (let l = 0; l < lines; l += 1) {
      const product = pick(products);
      if (items.some((it) => it.product.equals(product._id))) continue;
      const variant = product.variants.length ? pick(product.variants) : null;
      const resolved = product.resolveVariant(variant?.sku || null);
      const quantity = 1 + Math.floor(rand() * 2);
      items.push({
        product: product._id, title: product.title, slug: product.slug, image: product.images[0],
        variantSku: variant?.sku, variantName: variant?.name, quantity, price: resolved.unitPrice,
      });
    }
    const itemsPrice = roundMoney(items.reduce((s, it) => s + it.price * it.quantity, 0));
    const shippingPrice = itemsPrice >= env.freeShippingThreshold ? 0 : env.standardShipping;
    const status = daysAgo < 4 ? pick(['Processing', 'Shipped']) : pick(statuses);
    const history = [{ status: 'Pending', at: createdAt, note: 'Commande créée' }, { status: 'Processing', at: createdAt, note: 'Paiement confirmé' }];
    if (['Shipped', 'Delivered'].includes(status)) history.push({ status: 'Shipped', at: new Date(createdAt.getTime() + 86400000) });
    if (status === 'Delivered') history.push({ status: 'Delivered', at: new Date(createdAt.getTime() + 4 * 86400000) });
    if (status === 'Cancelled') history.push({ status: 'Cancelled', at: new Date(createdAt.getTime() + 3600000), note: 'Annulée par le client' });

    await Order.create({
      user: user._id,
      orderItems: items,
      shippingAddress: { ...user.addresses[0].toObject(), _id: undefined },
      paymentMethod: pick(['Stripe', 'Stripe', 'Razorpay']),
      paymentResult: { id: `seed_${i}`, status: 'succeeded', updateTime: createdAt.toISOString(), email: user.email },
      currency: env.currency,
      itemsPrice,
      taxPrice: roundMoney(itemsPrice - itemsPrice / (1 + env.taxRate)),
      shippingPrice,
      totalPrice: roundMoney(itemsPrice + shippingPrice),
      isPaid: true,
      paidAt: createdAt,
      orderStatus: status,
      statusHistory: history,
      stockReleased: status === 'Cancelled',
      ...(['Shipped', 'Delivered'].includes(status) && { carrier: pick(['Colissimo', 'Chronopost', 'DHL']), trackingNumber: `6A${Math.floor(rand() * 1e10)}` }),
      ...(status === 'Delivered' && { deliveredAt: new Date(createdAt.getTime() + 4 * 86400000) }),
      createdAt,
    });
    if (status !== 'Cancelled') {
      for (const it of items) {
        soldCount.set(String(it.product), (soldCount.get(String(it.product)) || 0) + it.quantity);
        if (status === 'Delivered') purchases.push({ user, product: it.product });
      }
    }
  }

  // Verified reviews from delivered purchases.
  const reviewed = new Set();
  for (const { user, product } of purchases) {
    const key = `${user._id}-${product}`;
    if (reviewed.has(key) || rand() < 0.35) continue;
    reviewed.add(key);
    const rating = pick([5, 5, 5, 4, 4, 3]);
    await Review.create({ product, user: user._id, name: user.name, rating, comment: pick(comments[rating]), verified: true });
  }

  for (const product of products) {
    const [agg] = await Review.aggregate([{ $match: { product: product._id } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
    await Product.updateOne(
      { _id: product._id },
      { $set: { sold: soldCount.get(String(product._id)) || 0, 'ratings.average': agg ? Math.round(agg.avg * 10) / 10 : 0, 'ratings.count': agg?.n || 0 } }
    );
  }

  console.log(`[seed] Done: ${products.length} products, ${customers.length + 1} users, 70 orders.`);
  console.log('[seed] Admin  → admin@meshop.com / ' + (env.seedAdminPassword ? '(SEED_ADMIN_PASSWORD)' : adminPassword));
  console.log('[seed] Client → client@meshop.com / Client123!');
  return { admin };
}

// CLI: `npm run seed`
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { connectDB, disconnectDB } = await import('../config/db.js');
  await connectDB();
  await seed({ reset: true });
  await disconnectDB();
  process.exit(0);
}
