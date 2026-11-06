import { neon } from '@neondatabase/serverless'
import { readFileSync } from 'node:fs'
import { validateDocument } from '../server/store.mjs'
process.loadEnvFile('.env.local')
const sql=neon(process.env.DATABASE_URL)
const data=validateDocument({...JSON.parse(readFileSync(new URL('../data/catalogue.json',import.meta.url),'utf8')),categories:JSON.parse(readFileSync(new URL('../data/default-categories.json',import.meta.url),'utf8'))})
await sql`CREATE TABLE IF NOT EXISTS homo_catalogue(id text PRIMARY KEY CHECK(id='main'),document jsonb NOT NULL CHECK(jsonb_typeof(document)='object'),revision integer NOT NULL DEFAULT 1 CHECK(revision>0),updated_at timestamptz NOT NULL DEFAULT now())`
const rows=await sql`INSERT INTO homo_catalogue(id,document) VALUES ('main',${JSON.stringify(data)}::jsonb) ON CONFLICT(id) DO NOTHING RETURNING revision`
console.log(rows.length?'Initialized live database with starter content':'Database already initialized; existing data preserved')
