# Users API with AWS Lambda and MongoDB Atlas

## Setup
1. Use a test Atlas account with MFA. Create a test project and Free cluster. Give a database user readWrite on user_service_test only. Use dummy data.
2. Allow your current IP. Connect in Compass with the Atlas URI. Use the driver connection string with the database credentials and percent-encode special characters in the password. Never commit it.
3. Use Node.js 24 with npm. Run npm ci. Environment variables required by the handler are MONGODB_URI and DB_NAME. Configure them privately in Lambda. For a local test, set them in the terminal environment and run npm test against user_service_test only. This prints test records and creates and deletes a temporary user. Use a dedicated empty database.
4. Zip index.js, package.json, package-lock.json and node_modules directly at the archive root. Create a Node.js 24.x Lambda with handler index.handler and a 20-second timeout. Upload the zip. Give the function outbound access to Atlas. Allow the approved static outbound IP if available. Your laptop IP only covers Compass and local requests.
5. Create a Function URL with AWS_IAM. Import users.postman_collection.json into Postman. Set baseUrl to the URL without its trailing slash. Set collection authorization to AWS Signature using local temporary credentials including the session token, the function region and service lambda. The caller needs permission to invoke the function and its URL. Alternatively use the supplied JSON events in the Lambda Test tab to exercise the handler without signing HTTP requests. Replace REPLACE_ID with the POST response _id.
6. Run requests in order. The first Postman request saves userId. Use a fresh email on repeat runs if a previous run stopped before delete. Check the users collection and its unique email index in Compass before deletion. Show Atlas connection metrics during the demo. Remove the URL, test credentials and temporary network entries afterwards.

## Routes
- POST /users requires name and email. Example {"name":"Asha","email":"asha@example.com"}. Role defaults to user and status to active. Returns 201 or 409 for a duplicate normalized email.
- GET /users returns 200. Try /users?status=active&limit=5&skip=0. Limit defaults to 20 (1-100), skip to 0. Results sort by _id.
- GET /users/:id returns 200 for a matching 24-digit hexadecimal ObjectId.
- PUT /users/:id accepts any nonempty subset of name, email, role and status. Example {"status":"inactive"}. Returns 200. A duplicate email returns 409.
- DELETE /users/:id returns 200 on deletion. Missing records return 404. Invalid input returns 400. Unexpected failures return a generic 500.

## Design
Function URL sends a v2 event to index.handler. The first database operation opens a MongoClient and ensures a unique email index. Warm requests in that execution environment share the connection promise and pool. Concurrent environments can each have a pool. A failed initialization clears the promise for retry. MongoDB stores dates as BSON dates and _id as an ObjectId. The response serializes them to strings.

## Run the HTTP demo locally

Use the Postman desktop app. After npm ci, put MONGODB_URI and DB_NAME in an untracked .env file in the project root. Run:

```sh
node --env-file=.env local.js
```

Use http://127.0.0.1:3001 as baseUrl with No Auth locally. GET /users checks connectivity. For a manual walkthrough, send requests individually and refresh Compass after each write. The server forwards each request to the same handler used by Lambda. Stop it with Ctrl+C.

To run the 16 handler checks with the same configuration, use node --env-file=.env demo.js on an isolated test database. This command prints responses and removes its test user after the update checks. Avoid sharing logs containing user records.

## Deployment package

Package only index.js, package.json, package-lock.json and the installed node_modules directory. Keep .env, local.js and test files out of Lambda. The code uses a pool of up to five connections per server in each execution environment. A new environment initializes its own client. Monitor total connections in Atlas while invoking the function.

For a live demonstration, show the unique email index, the inserted document, a partial update and the remaining records after deletion. Repeat the delete to show 404. A malformed ID returns 400 before database access. The collection includes negative tests for both cases.
