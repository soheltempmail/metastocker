import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://dlluecqryxxtwhdptsdu.supabase.co";

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsbHVlY3FyeXh4dHdoZHB0c2R1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzgyNTEsImV4cCI6MjExMTExNDI1MX0.tO2OArCCZemG4Om99zfau8Iq7cJARZvi2ZCXUGGhXd0";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
