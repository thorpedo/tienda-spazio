import { getUser } from "@/lib/auth";
import { availableMethods, loadPaymentSettings } from "@/lib/payments";
import { CartView } from "./cart-view";
import { NO_INDEX } from "@/lib/seo";

export const metadata = { title: "Carrito", robots: NO_INDEX };

export default async function CartPage() {
  const [user, settings] = await Promise.all([getUser(), loadPaymentSettings()]);
  return <CartView email={user?.email ?? ""} methods={availableMethods(settings)} />;
}
