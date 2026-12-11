// MongoDB access for the Sector Analysis module.
// Collections:
//   sectors     { _id: slug, name, description, icon, parentId|null, keywords[], order, createdAt, updatedAt }
//               (sub-sectors are sectors with parentId set)
//   companies   { _id, name, ticker, exchange, sectorId, subSectorId, logo, dataStatus, screenerName, marketCap, lastUpdated, ... }
//   ipos        { _id, source: 'feed'|'manual', feed{...}, auto{sectorId,subSectorId,matchedOn}, admin{...overrides}, peers[], published, ... }
//   financials  { entity: 'company'|'ipo', refId, period, periodLabel, periodEnd, statement, metrics{}, notes{}, source, sourceUrl, origin, fetchedAt, updatedAt }
//               financial records are independent of company/IPO records and can be refreshed on their own.
import { MongoClient } from 'mongodb';

const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tipo';
let client;
let db;
let connecting;

export async function getDb() {
  if (db) return db;
  connecting ??= (async () => {
    client = new MongoClient(URI, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    db = client.db();
    await Promise.all([
      db.collection('sectors').createIndex({ parentId: 1, order: 1 }),
      db.collection('companies').createIndex({ exchange: 1, ticker: 1 }, { unique: true }),
      db.collection('companies').createIndex({ sectorId: 1, subSectorId: 1 }),
      db.collection('ipos').createIndex({ 'effective.sectorId': 1 }),
      db.collection('financials').createIndex({ entity: 1, refId: 1, period: 1, origin: 1 }, { unique: true }),
    ]);
    return db;
  })().catch((e) => {
    connecting = null;
    throw e;
  });
  return connecting;
}

export const col = async (name) => (await getDb()).collection(name);

export const isDbError = (e) => /ECONNREFUSED|Server selection|MongoNetwork|topology/i.test(String(e?.message));
