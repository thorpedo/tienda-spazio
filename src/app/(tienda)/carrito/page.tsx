import { getUser } from "@/lib/auth";
import { CartView } from "./cart-view";

export const metadata = { title: "Carrito" };

export default async function CartPage() {
  const user = await getUser();
  return <CartView email={user?.email ?? ""} />;
}
