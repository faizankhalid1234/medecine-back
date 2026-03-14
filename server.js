const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
require('dotenv').config();
const config = require('./config');

const OPENFDA_BASE = 'https://api.fda.gov';
// Category to Unsplash medicine/pharmacy image mapping
const CATEGORY_IMAGES = {
  'Antibiotics': 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=600&h=600&fit=crop&q=80',
  'Pain Relief': 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=600&h=600&fit=crop&q=80',
  'Cardiovascular': 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1f?w=600&h=600&fit=crop&q=80',
  'Diabetes': 'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=600&h=600&fit=crop&q=80',
  'Vitamins': 'https://images.unsplash.com/photo-1550572017-edd951b55104?w=600&h=600&fit=crop&q=80',
  'Digestive': 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=600&h=600&fit=crop&q=80',
  'Respiratory': 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=600&h=600&fit=crop&q=80',
  'Skin Care': 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=600&h=600&fit=crop&q=80',
  'Default': 'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=600&h=600&fit=crop&q=80',
};

const app = express();
const PORT = config.PORT;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Middleware
app.use(cors());
app.use(express.json());

async function start() {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  console.log('MongoDB Connected Successfully');
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

start().catch((err) => {
  console.error('MongoDB Error:', err.message);
  console.log('Tip: Set MONGODB_URI in .env or install MongoDB locally');
  process.exit(1);
});

// --- Schemas & Routes (run at load) ---

// Medicine Schema
const medicineSchema = new mongoose.Schema({
  name: { type: String, required: true },
  genericName: { type: String, required: true },
  category: { type: String, required: true },
  price: { type: Number, required: true },
  description: { type: String, required: true },
  manufacturer: { type: String, required: true },
  dosage: { type: String, required: true },
  stock: { type: Number, default: 100 },
        image: { type: String, default: 'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=400&h=300&fit=crop' },
  prescriptionRequired: { type: Boolean, default: false },
  expiryDate: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

const Medicine = mongoose.model('Medicine', medicineSchema);

// Category Schema
const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  description: { type: String },
  createdAt: { type: Date, default: Date.now }
});

const Category = mongoose.model('Category', categorySchema);

// User Schema
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true },
  password: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);

// Auth Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Routes

// Auth Routes
// Signup
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = new User({
      name,
      email,
      phone,
      password: hashedPassword
    });

    await user.save();

    // Generate token
    const token = jwt.sign(
      { userId: user._id, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User created successfully',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate token
    const token = jwt.sign(
      { userId: user._id, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get current user
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all medicines
app.get('/api/medicines', async (req, res) => {
  try {
    const { category, search, page = 1, limit = 12 } = req.query;
    const query = {};
    
    if (category) query.category = category;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { genericName: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    const medicines = await Medicine.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });
    
    const total = await Medicine.countDocuments(query);
    
    res.json({
      medicines,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single medicine
app.get('/api/medicines/:id', async (req, res) => {
  try {
    const medicine = await Medicine.findById(req.params.id);
    if (!medicine) {
      return res.status(404).json({ error: 'Medicine not found' });
    }
    res.json(medicine);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all categories
app.get('/api/categories', async (req, res) => {
  try {
    const categories = await Category.find().sort({ name: 1 });
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create medicine
app.post('/api/medicines', async (req, res) => {
  try {
    const medicine = new Medicine(req.body);
    await medicine.save();
    res.status(201).json(medicine);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Update medicine
app.put('/api/medicines/:id', async (req, res) => {
  try {
    const medicine = await Medicine.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!medicine) return res.status(404).json({ error: 'Medicine not found' });
    res.json(medicine);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Delete medicine
app.delete('/api/medicines/:id', async (req, res) => {
  try {
    const medicine = await Medicine.findByIdAndDelete(req.params.id);
    if (!medicine) return res.status(404).json({ error: 'Medicine not found' });
    res.json({ message: 'Medicine deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Map FDA pharm_class/product_type to our categories
function mapFdaToCategory(fdaDrug) {
  const pc = (fdaDrug.pharm_class || []).concat(fdaDrug.pharm_class_epc || []).join(' ').toLowerCase();
  const pt = (fdaDrug.product_type || '').toLowerCase();
  if (pc.includes('antibiotic') || pc.includes('penicillin') || pc.includes('macrolide')) return 'Antibiotics';
  if (pc.includes('analgesic') || pc.includes('nsaid') || pc.includes('opioid')) return 'Pain Relief';
  if (pc.includes('statin') || pc.includes('cardiovascular') || pc.includes('vasopressin') || pc.includes('blood pressure')) return 'Cardiovascular';
  if (pc.includes('diabetes') || pc.includes('metformin') || pc.includes('insulin') || pc.includes('glucose')) return 'Diabetes';
  if (pc.includes('vitamin') || pc.includes('supplement') || pc.includes('mineral')) return 'Vitamins';
  if (pc.includes('proton pump') || pc.includes('antacid') || pc.includes('antiemetic') || pc.includes('laxative')) return 'Digestive';
  if (pc.includes('asthma') || pc.includes('bronchodilator') || pc.includes('beta-agonist') || pc.includes('respiratory')) return 'Respiratory';
  if (pc.includes('corticosteroid') || pc.includes('retinoid') || pc.includes('dermatologic') || pc.includes('acne')) return 'Skin Care';
  if (pt.includes('otc')) return 'Pain Relief';
  return 'Vitamins';
}

// Sync medicines from OpenFDA (real FDA drug database)
app.post('/api/medicines/sync-fda', async (req, res) => {
  try {
    const { limit = 30 } = req.body;
    const response = await axios.get(`${OPENFDA_BASE}/drug/ndc.json`, {
      params: {
        limit: Math.min(limit, 100),
        search: 'finished:true',
      },
    });
    const results = response.data.results || [];
    const categoryNames = Object.keys(CATEGORY_IMAGES).filter(k => k !== 'Default');
    
    let added = 0;
    for (const drug of results) {
      const brandName = drug.brand_name || drug.generic_name || 'Unknown';
      const genericName = drug.generic_name || brandName;
      const category = mapFdaToCategory(drug);
      const strength = (drug.active_ingredients && drug.active_ingredients[0]?.strength) || '';
      const exists = await Medicine.findOne({ name: brandName, genericName });
      if (exists) continue;
      
      const image = CATEGORY_IMAGES[category] || CATEGORY_IMAGES['Default'];
      const medicine = new Medicine({
        name: `${brandName} ${strength}`.trim(),
        genericName,
        category: categoryNames.includes(category) ? category : 'Vitamins',
        price: Math.floor(50 + Math.random() * 400),
        description: `FDA-approved ${drug.dosage_form || 'medication'}. ${drug.product_type || ''}. Always consult your physician.`,
        manufacturer: drug.labeler_name || 'FDA Registered',
        dosage: strength || 'As directed by physician',
        stock: Math.floor(50 + Math.random() * 200),
        image,
        prescriptionRequired: (drug.product_type || '').includes('PRESCRIPTION'),
      });
      await medicine.save();
      added++;
    }
    
    res.json({ message: `Synced ${added} medicines from OpenFDA`, added, total: results.length });
  } catch (error) {
    console.error('OpenFDA sync error:', error.message);
    res.status(500).json({ error: error.response?.data?.error?.message || error.message });
  }
});

// Create category
app.post('/api/categories', async (req, res) => {
  try {
    const category = new Category(req.body);
    await category.save();
    res.status(201).json(category);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Seed initial data
app.post('/api/seed', async (req, res) => {
  try {
    // Create categories (ignore if exist)
    const categories = [
      { name: 'Antibiotics', description: 'Medicines to treat bacterial infections' },
      { name: 'Pain Relief', description: 'Medicines for pain and inflammation' },
      { name: 'Cardiovascular', description: 'Heart and blood pressure medications' },
      { name: 'Diabetes', description: 'Diabetes management medications' },
      { name: 'Vitamins', description: 'Vitamin and mineral supplements' },
      { name: 'Digestive', description: 'Digestive system medications' },
      { name: 'Respiratory', description: 'Asthma and respiratory medications' },
      { name: 'Skin Care', description: 'Dermatological treatments' }
    ];
    for (const c of categories) {
      await Category.findOneAndUpdate({ name: c.name }, c, { upsert: true });
    }
    
    // Create sample medicines
    const medicines = [
      {
        name: 'Amoxicillin 500mg',
        genericName: 'Amoxicillin',
        category: 'Antibiotics',
        price: 250,
        description: 'Broad-spectrum antibiotic used to treat various bacterial infections including respiratory tract infections, urinary tract infections, and skin infections.',
        manufacturer: 'PharmaCorp Ltd',
        dosage: '500mg twice daily',
        stock: 150,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=300&fit=crop'
      },
      {
        name: 'Paracetamol 500mg',
        genericName: 'Acetaminophen',
        category: 'Pain Relief',
        price: 50,
        description: 'Effective pain reliever and fever reducer. Safe for adults and children.',
        manufacturer: 'MediHealth Inc',
        dosage: '500mg every 4-6 hours',
        stock: 500,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=300&fit=crop'
      },
      {
        name: 'Metformin 500mg',
        genericName: 'Metformin',
        category: 'Diabetes',
        price: 180,
        description: 'First-line medication for type 2 diabetes. Helps control blood sugar levels.',
        manufacturer: 'DiabetCare Pharma',
        dosage: '500mg twice daily with meals',
        stock: 200,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=400&h=300&fit=crop'
      },
      {
        name: 'Atorvastatin 20mg',
        genericName: 'Atorvastatin',
        category: 'Cardiovascular',
        price: 320,
        description: 'Statin medication to lower cholesterol and reduce risk of heart disease.',
        manufacturer: 'CardioPharm',
        dosage: '20mg once daily',
        stock: 120,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1f?w=400&h=300&fit=crop'
      },
      {
        name: 'Vitamin D3 1000IU',
        genericName: 'Cholecalciferol',
        category: 'Vitamins',
        price: 150,
        description: 'Essential vitamin D supplement for bone health and immune system support.',
        manufacturer: 'NutriVit Co',
        dosage: '1000IU once daily',
        stock: 300,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1550572017-edd951b55104?w=400&h=300&fit=crop'
      },
      {
        name: 'Omeprazole 20mg',
        genericName: 'Omeprazole',
        category: 'Digestive',
        price: 200,
        description: 'Proton pump inhibitor for treating acid reflux and stomach ulcers.',
        manufacturer: 'DigestCare',
        dosage: '20mg once daily before breakfast',
        stock: 180,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=400&h=300&fit=crop'
      },
      {
        name: 'Salbutamol Inhaler',
        genericName: 'Salbutamol',
        category: 'Respiratory',
        price: 280,
        description: 'Bronchodilator inhaler for quick relief from asthma symptoms.',
        manufacturer: 'RespiraMed',
        dosage: '1-2 puffs as needed',
        stock: 100,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=300&fit=crop'
      },
      {
        name: 'Hydrocortisone Cream 1%',
        genericName: 'Hydrocortisone',
        category: 'Skin Care',
        price: 120,
        description: 'Topical corticosteroid cream for treating skin inflammation and itching.',
        manufacturer: 'DermaCare',
        dosage: 'Apply thin layer 2-3 times daily',
        stock: 250,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=400&h=300&fit=crop'
      },
      {
        name: 'Ibuprofen 400mg',
        genericName: 'Ibuprofen',
        category: 'Pain Relief',
        price: 80,
        description: 'Non-steroidal anti-inflammatory drug (NSAID) for pain, inflammation, and fever.',
        manufacturer: 'MediHealth Inc',
        dosage: '400mg every 6-8 hours',
        stock: 400,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=300&fit=crop'
      },
      {
        name: 'Azithromycin 500mg',
        genericName: 'Azithromycin',
        category: 'Antibiotics',
        price: 300,
        description: 'Macrolide antibiotic effective against a wide range of bacterial infections.',
        manufacturer: 'PharmaCorp Ltd',
        dosage: '500mg once daily for 3-5 days',
        stock: 130,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=300&fit=crop'
      },
      {
        name: 'Cetirizine 10mg',
        genericName: 'Cetirizine',
        category: 'Skin Care',
        price: 60,
        description: 'Antihistamine for allergy relief, hay fever, and itching.',
        manufacturer: 'AllerCare Pharma',
        dosage: '10mg once daily',
        stock: 350,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=400&h=300&fit=crop'
      },
      {
        name: 'Lansoprazole 30mg',
        genericName: 'Lansoprazole',
        category: 'Digestive',
        price: 220,
        description: 'Proton pump inhibitor for GERD and stomach ulcers.',
        manufacturer: 'DigestCare',
        dosage: '30mg once daily before breakfast',
        stock: 160,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=400&h=300&fit=crop'
      },
      {
        name: 'Montelukast 10mg',
        genericName: 'Montelukast',
        category: 'Respiratory',
        price: 190,
        description: 'Leukotriene inhibitor for asthma and seasonal allergies.',
        manufacturer: 'RespiraMed',
        dosage: '10mg once daily in evening',
        stock: 140,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=300&fit=crop'
      },
      {
        name: 'Vitamin B Complex',
        genericName: 'B Vitamins',
        category: 'Vitamins',
        price: 120,
        description: 'Essential B vitamins for energy and nervous system health.',
        manufacturer: 'NutriVit Co',
        dosage: 'One tablet daily with food',
        stock: 280,
        prescriptionRequired: false,
        image: 'https://images.unsplash.com/photo-1550572017-edd951b55104?w=400&h=300&fit=crop'
      },
      {
        name: 'Amlodipine 5mg',
        genericName: 'Amlodipine',
        category: 'Cardiovascular',
        price: 150,
        description: 'Calcium channel blocker for hypertension and angina.',
        manufacturer: 'CardioPharm',
        dosage: '5mg once daily',
        stock: 200,
        prescriptionRequired: true,
        image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1f?w=400&h=300&fit=crop'
      }
    ];
    
    let inserted = 0;
    if ((await Medicine.countDocuments()) === 0) {
      await Medicine.insertMany(medicines);
      inserted = medicines.length;
    }
    
    res.json({ message: 'Database seeded successfully', medicines: inserted, categories: categories.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

