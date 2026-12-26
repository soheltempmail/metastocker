import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://qzuhzjjgqdhyjpbtvxkj.supabase.co";

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF6dWh6ampncWRoeWpwYnR2eGtqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwOTk5MjksImV4cCI6MjExMDY3NTkyOX0.Z454Kj9d43LCG2FYwU96B5myQcGG3AjKgMHr2kGaY1U";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
