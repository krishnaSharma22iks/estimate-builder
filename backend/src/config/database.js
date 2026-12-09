import "dotenv/config";
import { setDefaultResultOrder } from "node:dns";
import { PrismaClient } from "../../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import resolveDatabaseUrl from "./resolveDatabaseUrl.js";

setDefaultResultOrder("ipv4first");

const connectionString = await resolveDatabaseUrl(process.env.DATABASE_URL);

if (!connectionString) {
  throw new Error("DATABASE_URL must be set to connect to PostgreSQL.");
}

const adapter = new PrismaPg({ connectionString });

const prisma = new PrismaClient({
  adapter,
});

export default prisma;