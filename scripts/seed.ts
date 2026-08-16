import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { initUserDb } from '../services/user-service/src/db';
import { UserRepository } from '../services/user-service/src/models/user.repository';
import { initProductDb } from '../services/product-service/src/db';
import { ProductRepository } from '../services/product-service/src/models/product.repository';

async function seed() {
  console.log('🌱 [Seeder] Initializing databases...');
  await initUserDb();
  await initProductDb();

  console.log('👤 [Seeder] Seeding Users...');
  const salt = await bcrypt.genSalt(10);

  // Admin Account
  const existingAdmin = await UserRepository.findByEmail('admin@ecommerce.local');
  if (!existingAdmin) {
    const adminHash = await bcrypt.hash('AdminPass123!', salt);
    await UserRepository.create({
      id: uuidv4(),
      email: 'admin@ecommerce.local',
      passwordHash: adminHash,
      firstName: 'System',
      lastName: 'Administrator',
      role: 'ADMIN',
      phone: '+1-555-0001',
    });
    console.log('  -> Created Admin: admin@ecommerce.local (Password: AdminPass123!)');
  }

  // Customer Account
  const existingCustomer = await UserRepository.findByEmail('customer@ecommerce.local');
  let customerId = existingCustomer?.id;
  if (!existingCustomer) {
    const customerHash = await bcrypt.hash('CustomerPass123!', salt);
    const cust = await UserRepository.create({
      id: uuidv4(),
      email: 'customer@ecommerce.local',
      passwordHash: customerHash,
      firstName: 'John',
      lastName: 'Doe',
      role: 'CUSTOMER',
      phone: '+1-555-0100',
    });
    customerId = cust.id;
    console.log('  -> Created Customer: customer@ecommerce.local (Password: CustomerPass123!)');

    // Customer Address
    await UserRepository.addAddress({
      id: uuidv4(),
      userId: cust.id,
      street: '123 Tech Boulevard, Suite 400',
      city: 'San Francisco',
      state: 'CA',
      postalCode: '94107',
      country: 'USA',
      isDefault: true,
    });
  }

  console.log('📦 [Seeder] Seeding Categories & Products...');
  const categoriesData = [
    { name: 'Electronics', description: 'Gadgets, phones, and digital accessories' },
    { name: 'Audio', description: 'Headphones, earbuds, and premium speakers' },
    { name: 'Computers & Accessories', description: 'Laptops, keyboards, mice, and monitors' },
    { name: 'Wearables', description: 'Smartwatches, fitness bands, and smart rings' },
  ];

  const categoryMap = new Map<string, string>();

  for (const cat of categoriesData) {
    const slug = cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const id = `cat-${slug}`;
    categoryMap.set(cat.name, id);
    try {
      await ProductRepository.createCategory({
        id,
        name: cat.name,
        slug,
        description: cat.description,
      });
      console.log(`  -> Category created: ${cat.name}`);
    } catch {
      // Category might already exist
    }
  }

  const productsData = [
    {
      id: 'prod-001',
      name: 'Sony WH-1000XM5 Noise Canceling Headphones',
      description: 'Industry-leading noise cancellation with two processors and 8 microphones for unparalleled quietness.',
      price: 349.99,
      sku: 'SONY-WH1000XM5-BLK',
      stock: 45,
      categoryName: 'Audio',
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
      tags: ['audio', 'wireless', 'bluetooth', 'anc'],
    },
    {
      id: 'prod-002',
      name: 'Apple MacBook Pro 14" M3 Pro',
      description: 'Supercharged by M3 Pro with 18GB unified memory and 512GB SSD storage.',
      price: 1999.00,
      sku: 'APPL-MBP14-M3-512',
      stock: 20,
      categoryName: 'Computers & Accessories',
      imageUrl: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800',
      tags: ['laptop', 'apple', 'm3', 'workstation'],
    },
    {
      id: 'prod-003',
      name: 'Keychron Q1 Pro Custom Mechanical Keyboard',
      description: 'Full aluminum 75% layout wireless custom mechanical keyboard with hot-swappable switches.',
      price: 199.99,
      sku: 'KEY-Q1PRO-RGB-RED',
      stock: 60,
      categoryName: 'Computers & Accessories',
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800',
      tags: ['keyboard', 'mechanical', 'rgb', 'wireless'],
    },
    {
      id: 'prod-004',
      name: 'Garmin Fenix 7X Sapphire Solar Smartwatch',
      description: 'Multisport GPS watch with solar charging lens, built-in flashlight, and advanced health metrics.',
      price: 799.99,
      sku: 'GARM-FENIX7X-SOLAR',
      stock: 15,
      categoryName: 'Wearables',
      imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800',
      tags: ['smartwatch', 'gps', 'solar', 'fitness'],
    },
    {
      id: 'prod-005',
      name: 'Logitech MX Master 3S Wireless Mouse',
      description: 'Performance wireless mouse with 8K DPI tracking on glass and quiet clicks.',
      price: 99.99,
      sku: 'LOGI-MXM3S-GRAPHITE',
      stock: 120,
      categoryName: 'Computers & Accessories',
      imageUrl: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=800',
      tags: ['mouse', 'ergonomic', 'bluetooth', 'productivity'],
    },
    {
      id: 'prod-006',
      name: 'Bose SoundLink Revolve+ II Bluetooth Speaker',
      description: 'True 360-degree portable wireless speaker delivering deep, jaw-dropping sound.',
      price: 229.00,
      sku: 'BOSE-REVPLUS2-BLK',
      stock: 35,
      categoryName: 'Audio',
      imageUrl: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=800',
      tags: ['speaker', 'bluetooth', 'bose', 'portable'],
    },
  ];

  for (const p of productsData) {
    const categoryId = categoryMap.get(p.categoryName) || 'cat-electronics';
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const now = new Date().toISOString();

    try {
      await ProductRepository.createProduct({
        id: p.id,
        name: p.name,
        slug,
        description: p.description,
        price: p.price,
        currency: 'USD',
        sku: p.sku,
        stock: p.stock,
        imageUrl: p.imageUrl,
        categoryId,
        tags: p.tags,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      console.log(`  -> Product created: ${p.name} ($${p.price}, Stock: ${p.stock})`);
    } catch {
      // Product might already exist
    }
  }

  console.log('✅ [Seeder] Database seeding completed successfully!\n');
}

seed().catch((err) => {
  console.error('❌ [Seeder] Error during seed:', err);
  process.exit(1);
});
