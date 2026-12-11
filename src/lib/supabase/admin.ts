import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente con la clave secreta: SALTA RLS. Úsalo solo en el servidor y solo
 * para operaciones que no puede hacer el usuario (crear pedidos en el checkout,
 * webhooks de pago, gestionar usuarios del equipo).
 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
