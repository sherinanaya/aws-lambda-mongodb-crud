const { MongoClient, ObjectId } = require('mongodb');
let ready;
async function users() {
  if (!ready) {
    const { MONGODB_URI, DB_NAME } = process.env;
    if (!MONGODB_URI || !DB_NAME) throw Error('Missing configuration');
    const client = new MongoClient(MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 6000 });
    ready = client.connect().then(async () => {
      const collection = client.db(DB_NAME).collection('users');
      await collection.createIndex({ email: 1 }, { unique: true });
      return collection;
    }).catch(async err => {
      ready = undefined;
      await client.close();
      throw err;
    });
  }
  return ready;
}
const reply = (statusCode, data) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
});
const error = (code, message) => reply(code, { message });
const validStatus = s => ['active', 'inactive'].includes(s);
function parse(event, creating) {
  let data;
  try {
    data = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body);
  } catch { return null; }
  if (!data || Array.isArray(data) || !Object.keys(data).length) return null;
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (!['name','email','role','status'].includes(key) ||
        typeof value !== 'string' || !value.trim()) return null;
    fields[key] = value.trim();
  }
  if (creating && (!fields.name || !fields.email)) return null;
  if (fields.status && !validStatus(fields.status)) return null;
  if (fields.email) {
    fields.email = fields.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(fields.email)) return null;
  }
  return fields;
}
exports.handler = async event => {
  try {
    const method = event.requestContext.http.method;
    const route = /^\/users(?:\/([^/]+))?\/?$/.exec(event.rawPath);
    if (!route || !(route[1] ? ['GET','PUT','DELETE'] : ['GET','POST']).includes(method))
      return error(404, 'Route not found');
    if (route[1] && !/^[a-f\d]{24}$/i.test(route[1])) return error(400, 'Invalid user ID');
    const filter = route[1] && { _id: new ObjectId(route[1]) };
    if (!filter && method === 'GET') {
      const { status, limit = '20', skip = '0' } = event.queryStringParameters || {};
      if ((status !== undefined && !validStatus(status)) ||
          !/^\d+$/.test(limit) || +limit < 1 || +limit > 100 ||
          !/^\d+$/.test(skip) || !Number.isSafeInteger(+skip))
        return error(400, 'Invalid status, limit or skip');
      const cursor = (await users()).find(status ? { status } : {});
      return reply(200, await cursor.sort({ _id: 1 }).skip(+skip).limit(+limit).toArray());
    }
    let result;
    if (method === 'POST' || method === 'PUT') {
      const fields = parse(event, method === 'POST');
      if (!fields) return error(400, 'Invalid user fields');
      const now = new Date();
      const collection = await users();
      if (method === 'POST') {
        const user = { role: 'user', status: 'active', ...fields, createdAt: now, updatedAt: now };
        await collection.insertOne(user);
        return reply(201, user);
      }
      result = await collection.findOneAndUpdate(filter,
        { $set: { ...fields, updatedAt: now } }, { returnDocument: 'after' });
    } else if (method === 'DELETE') {
      if ((await (await users()).deleteOne(filter)).deletedCount)
        return reply(200, { message: 'User deleted' });
    } else result = await (await users()).findOne(filter);
    return result ? reply(200, result) : error(404, 'User not found');
  } catch (err) {
    if (err.code === 11000) return error(409, 'Email already exists');
    return error(500, 'Something went wrong');
  }
};
