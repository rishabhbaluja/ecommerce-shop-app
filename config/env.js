const required = ["DATABASE_HOST", "DATABASE_USER", "DATABASE_PASSWORD"];

for (const env of required) {
  if (!process.env[env]) {
    throw new Error(`Environment variable ${env} is required but not set.`);
  }
}

module.exports = {
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_HOST: process.env.DATABASE_HOST,
  DATABASE_USER: process.env.DATABASE_USER,
  DATABASE_PASSWORD: process.env.DATABASE_PASSWORD,
  DATABASE_NAME: process.env.DATABASE_NAME || "my_shop_app",
};
