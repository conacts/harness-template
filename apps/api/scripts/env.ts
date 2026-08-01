export const vercelDatabaseMigrationEnvironment = {
  DATABASE_URL: process.env.DATABASE_URL,
  PREVIEW_DATABASE_REVISION_SHA: process.env.PREVIEW_DATABASE_REVISION_SHA,
  VERCEL: process.env.VERCEL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
}
