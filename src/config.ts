import "dotenv/config";


function requiredEnv(name: string): string {
  const val = process.env[name];

  if (!val) {
    throw new Error(
      `missing ${name} in env`,
    );
  }

  return val;
}

const IS_PRODUCTION = process.env.NODE_ENV === "production";

const config = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: requiredEnv("MONGODB_URI"),
  sessionSecret: requiredEnv("SESSION_SECRET"),
  clientUrl: IS_PRODUCTION
    ? requiredEnv("CLIENT_URL")
    : (process.env.CLIENT_URL ?? "http://localhost:3000"),
  isProduction: IS_PRODUCTION,
  githubToken: process.env.GITHUB_TOKEN,
};

export { config };
