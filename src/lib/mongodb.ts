import { building } from '$app/environment';
import { env } from '$env/dynamic/private';
import { MongoClient } from 'mongodb';

const MONGODB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/mock-db';
const uri = MONGODB_URI;
const options = {};

declare global {
  // Reuse the Mongo client across hot reloads in development.
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

let client: MongoClient;
let clientPromise: Promise<MongoClient>;

if (building) {
  // SvelteKit imports the auth hooks during route analysis, before any requests.
  clientPromise = Promise.resolve(new MongoClient(uri, options));
} else if (env.NODE_ENV === 'development') {
  if (!globalThis._mongoClientPromise) {
    client = new MongoClient(uri, options);
    globalThis._mongoClientPromise = client.connect();
  }
  clientPromise = globalThis._mongoClientPromise;
} else {
  client = new MongoClient(uri, options);
  clientPromise = client.connect();
}

export default clientPromise;
