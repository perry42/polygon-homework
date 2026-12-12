import { MongoClient } from 'mongodb';

const [command, uri, database] = process.argv.slice(2);
if (!uri || !database || database === 'mapapp') {
  console.error('Usage: mongoTool.mjs <drop|dump> <uri> <database other than mapapp>');
  process.exit(2);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
try {
  const db = client.db(database);
  if (command === 'drop') {
    await db.dropDatabase();
    console.log('{}');
  } else if (command === 'dump') {
    const collection = db.collection('mapFeatures');
    console.log(
      JSON.stringify({
        features: await collection.find().toArray(),
        indexes: await collection.indexes(),
        options: await collection.options(),
      }),
    );
  } else {
    console.error(`Unknown command ${command}`);
    process.exit(2);
  }
} finally {
  await client.close();
}
