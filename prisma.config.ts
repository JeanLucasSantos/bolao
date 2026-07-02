import 'dotenv/config';

function normalizePostgresUrl(url: string | undefined) {
  if (!url) return undefined;

  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('supabase.com') || parsed.hostname.includes('pooler.supabase.com')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

const databaseUrl = normalizePostgresUrl(process.env.DIRECT_URL ?? process.env.DATABASE_URL) ?? 'postgresql://postgres:postgres@127.0.0.1:5432/bolao?schema=public';

export default {
  schema: 'prisma/schema.prisma',
  datasource: {
    url: databaseUrl,
  },
  migrations: {
    path: 'prisma/migrations',
  },
};
