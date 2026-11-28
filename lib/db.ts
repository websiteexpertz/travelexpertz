import { MongoClient, MongoClientOptions, Db, GridFSBucket, ServerApiVersion } from "mongodb";

const defaultDbName = process.env.MONGODB_DB || "travelexpertz";

// Vercel serverless + MongoDB Atlas production connection options.
// SSL alert 80 (TLS internal error) is caused by missing/wrong TLS config
// in the MongoDB Node.js driver 7.x on Vercel's Node runtime.
// Key fixes:
//  - serverApi: Stable API prevents Atlas from sending unsupported TLS extensions
//  - maxPoolSize: 1 — serverless functions don't share connection pools
//  - minPoolSize: 0 — don't hold idle connections (Vercel freezes the runtime)
//  - maxIdleTimeMS: 10000 — release connections before Vercel freezes the lambda
//  - serverSelectionTimeoutMS: 5000 — fail fast rather than hanging 10s
//  - connectTimeoutMS: 10000 — TLS handshake budget
//  - socketTimeoutMS: 30000 — query timeout
const isServerless =
  process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME != null;

const options: MongoClientOptions = {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
  maxPoolSize: isServerless ? 1 : 10,
  minPoolSize: 0,
  maxIdleTimeMS: isServerless ? 10000 : 60000,
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 10000,
  socketTimeoutMS: 30000,
  retryWrites: true,
  retryReads: true,
};

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

export function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.startsWith("mock://") || uri === "mongodb://mock") {
    // Safe mock client in disconnected test environments
    return Promise.resolve({
      db: () => ({} as any),
      close: async () => {},
    } as any);
  }

  // Reuse global promise across hot-reloads in dev and warm lambda invocations in serverless
  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri, options);
    global._mongoClientPromise = client.connect().catch((err) => {
      // Clear cache on error so subsequent requests can retry
      global._mongoClientPromise = undefined;
      console.error("MongoDB connection error:", err);
      throw err;
    });
  }

  return global._mongoClientPromise;
}

const clientPromise = {
  then: <TResult1 = MongoClient, TResult2 = never>(
    onfulfilled?: ((value: MongoClient) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ) => getClientPromise().then(onfulfilled, onrejected),
  catch: <TResult = never>(
    onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null
  ) => getClientPromise().catch(onrejected),
  finally: (onfinally?: (() => void) | null) => getClientPromise().finally(onfinally),
} as Promise<MongoClient>;

export default clientPromise;

// Database helper
export async function getDb(databaseName: string = defaultDbName): Promise<Db> {
  try {
    const client = await getClientPromise();
    return client.db(databaseName);
  } catch (err) {
    console.error("Failed to acquire MongoDB client:", err);
    throw new Error(
      "Unable to connect to the database. Check MONGODB_URI and network."
    );
  }
}

// GridFS Bucket helper
export async function getGridFSBucket(
  bucketName: string = "uploads",
  databaseName: string = defaultDbName
): Promise<GridFSBucket> {
  const db = await getDb(databaseName);
  return new GridFSBucket(db, { bucketName });
}
