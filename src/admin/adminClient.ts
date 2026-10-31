import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readSupabaseConfig } from '../lib/supabaseConfig'

/*
  The full Supabase library (with login) is used ONLY in the admin area, which
  is a separate download (lazy-loaded), so public visitors never pay for it.
  Security does not depend on this code: the database allows writes to
  tariffs and rules only for users listed in admin_users (Phase 3 RLS).
*/
const config = readSupabaseConfig(import.meta.env)

export const adminClient: SupabaseClient | null =
  config.status === 'ok'
    ? createClient(config.url, config.key, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'solar-faisla-admin-auth' },
      })
    : null
