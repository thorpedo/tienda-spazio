import { getUser } from "@/lib/auth";
import { availableMethods, loadPaymentSettings } from "@/lib/payments";
import { CartView } from "./cart-view";

export const metadata = { title: "Carrito" };

export default async function CartPage() {
  const [user, settings] = await Promise.all([getUser(), loadPaymentSettings()]);
  return <CartView email={user?.email ?? ""} methods={availableMethods(settings)} />;
}
