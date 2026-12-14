// Site settings. The site owner fills in the two Supabase values after making the free Supabase project.
// The anon key is meant to be public; the database is protected by the row-level security
// rules in supabase/schema.sql. Never put the service_role key here.
window.SITE_CONFIG = {
  siteName: "CertPath",            // placeholder name from the Figma design
  supabaseUrl: "",                 // e.g. "https://abcdefghijklmno.supabase.co"
  supabaseAnonKey: "",             // Project Settings > API > anon public key
  // "preview" shows questions and articles still marked draft or placeholder, with a label.
  // "public" hides anything that hasn't been checked against its official source.
  contentMode: "preview"
};
