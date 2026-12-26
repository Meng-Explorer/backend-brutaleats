// Deletes the data in the five sample collections, then adds the sample data.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';

const collections = {
  restaurants: 'restaurants',
  menuItems: 'menuitems',
  drivers: 'drivers',
  orders: 'orders',
  reviews: 'reviews',
};

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is missing. Copy .env.example to .env first.');
  process.exit(1);
}

const text = await readFile(new URL('./data.json', import.meta.url), 'utf8');
const data = JSON.parse(text, (key, value) => {
  if (['_id', 'restaurant', 'driver', 'menuItem'].includes(key)) return new mongoose.Types.ObjectId(value);
  if (key === 'createdAt' || key === 'updatedAt') return new Date(value);
  return value;
});

for (const key of Object.keys(collections)) {
  if (!Array.isArray(data[key])) throw new Error(`Seed data for ${key} must be an array`);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const { db } = mongoose.connection;

  // Safety check: do not delete data in another project's database.
  if (db.databaseName !== 'brutaleats') {
    throw new Error(`Stopped. The database is "${db.databaseName}", not "brutaleats". Check MONGODB_URI.`);
  }

  for (const [key, name] of Object.entries(collections)) {
    await db.collection(name).deleteMany({});
    if (data[key].length > 0) await db.collection(name).insertMany(data[key]);
    console.log(`${name}: ${data[key].length} documents`);
  }
  console.log('Seed finished');
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
