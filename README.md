# User CRUD API

A Node.js REST API for managing user profiles with AWS Lambda and MongoDB Atlas. Profiles live in the `users` collection and survive server restarts.

## Run locally

Install Node.js 24 LTS and npm. In a test Atlas project, create a free cluster, allow your current IP address and give a database user read and write access to the test database.

Create a `.env` file in the project folder. Set `MONGODB_URI` to the Atlas driver connection string with your database credentials. Set `DB_NAME` to `user_service_test`, the database name required by the local server. Keep `.env` out of Git.

From the project folder, run these commands.

```sh
npm install
node --env-file=.env local.js
```

Open [the user list](http://127.0.0.1:3001/users). An empty collection returns `[]`. Stop the server with Ctrl+C.

## API

Use `http://127.0.0.1:3001` as the local base URL. Send request bodies as `application/json`.

| **Method** | **Path** | **Success** |
| ---------- | -------- | ----------- |
| POST | `/users` | 201 with the new user |
| GET | `/users` | 200 with a list of users |
| GET | `/users/:id` | 200 with one user |
| PUT | `/users/:id` | 200 with the updated user |
| DELETE | `/users/:id` | 200 with a confirmation message |

### Create a user

Send `POST /users` with a nonempty name and a valid email address. The role and status are optional.

```json
{
  "name": "Asha Kumar",
  "email": "asha@example.com",
  "role": "intern"
}
```

The MongoDB driver assigns an `_id`. The API sets `createdAt` and `updatedAt` to the same time. If omitted, the role defaults to `user` and the status to `active`. The API trims and lowercases email addresses before saving them.

### Update and find users

Replace `:id` with the `_id` from the create response. Send `PUT /users/:id` with this body to change only the status.

```json
{
  "status": "inactive"
}
```

Supply at least one of `name`, `email`, `role` or `status`. The status can be `active` or `inactive`. The API refreshes `updatedAt` and preserves the other fields.

- `GET /users?status=inactive` returns inactive users.
- `GET /users?limit=2` returns up to two users.
- `GET /users?status=active&skip=2&limit=2` skips the first two active users and returns up to two more.

Results are sorted by ascending `_id`. The default limit is 20 and the default skip is 0. Use a limit from 1 to 100 and a nonnegative integer for skip.

### Check error handling

Repeat the original `POST /users` request. Expect HTTP 409 with `{"message":"Email already exists"}`. A unique email index prevents duplicate profiles.

Send `PUT /users/:id` with `{"status":"pending"}`. Expect HTTP 400. Use `GET /users/:id` to confirm the profile is unchanged. A malformed ID such as `101` also returns HTTP 400.

Send `DELETE /users/:id` for the test profile, then repeat the GET request. Expect HTTP 404 with `{"message":"User not found"}`.

## How requests work

[local.js](https://github.com/sherinanaya/aws-lambda-mongodb-crud/blob/main/local.js) turns each local HTTP request into a Lambda event. In AWS, the IAM-protected Function URL passes the event directly to [the handler in index.js](https://github.com/sherinanaya/aws-lambda-mongodb-crud/blob/main/index.js). The handler reads the method, path, query string and JSON body, runs the MongoDB operation and returns JSON.

Create and update share the same validation function. The handler converts valid 24-character hexadecimal IDs to MongoDB ObjectIds before querying. Warm invocations in the same Lambda environment reuse the MongoClient connection pool.
