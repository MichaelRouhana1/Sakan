import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

/** Single connection client for local/dev; tune max for production. */
export const sqlClient = postgres(connectionString, { max: 10 });

export const db = drizzle(sqlClient, { schema });
export type Database = typeof db;
