import dotenv from "dotenv";
const app = require("./app");
const env = require("./config/env");
const db = require("./config/db");

dotenv.config();

async function startServer() {
  try {
    await db.initDatabase();

    app.listen(env.PORT, () => {
      console.log(`Server running on port ${env.PORT}`);
    });
  } catch (err) {
    console.error("Startup failed:", err);
    process.exit(1);
  }
}

startServer();
