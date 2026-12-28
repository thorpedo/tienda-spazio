# Spazio en Blanco · Tienda + Backoffice

Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage). Pensado para desplegar en Vercel.

## Qué incluye

**Tienda** (`/`): catálogo por categorías, ficha de producto con tallas/colores, carrito, checkout
(crea el pedido como *pendiente de pago*), área de cliente (`/cuenta`) con sus pedidos, solicitud
de devoluciones e incidencias con conversación.

**Backoffice** (`/admin`, solo equipo):

| Sección | Qué hace |
|---|---|
| Resumen | Pendientes de pago, por enviar, devoluciones e incidencias abiertas, poco stock |
| Productos | Crear/editar, estado (borrador/publicado/archivado), variantes con SKU y precio propio, imágenes (Supabase Storage), categorías |
| Stock | Inventario con alerta de mínimo, entradas de proveedor, ajustes y bajas, historial de movimientos |
| Pedidos | Marcar pagado (descuenta stock), preparando → enviado (transportista + seguimiento) → entregado, cancelar (repone stock), notas e historial |
| Devoluciones | Aprobar/rechazar, revisar cada prenda (revendible/dañada), recepcionar (lo revendible vuelve al stock solo), reembolsar |
| Reembolsos | Todos los reembolsos, marcar pendientes como hechos/fallidos |
| Incidencias | Bandeja por prioridad, respuestas al cliente y notas internas, asignación |
| Equipo | (solo admin) dar o quitar acceso al backoffice |
| Ajustes | (solo admin) logo, nombre de la tienda y datos fiscales (razón social, NIF, dirección, serie de facturas) |

## Reglas que garantiza la base de datos

- El stock **solo** cambia con movimientos (`stock_movements`); nadie puede editar el número a mano y nunca queda negativo.
- Los movimientos no se pueden editar ni borrar (son el histórico).
- No se puede devolver más de lo comprado ni reembolsar más que el total del pedido.
- Row Level Security: el público solo ve productos publicados; cada cliente solo ve lo suyo; las notas internas nunca le llegan.

## Puesta en marcha

1. **Crea un proyecto en [Supabase](https://supabase.com/dashboard)**.
2. **Ejecuta la migración**: abre *SQL Editor*, pega el contenido de
   `supabase/migrations/20261211000000_backoffice.sql` y ejecútalo. Después haz lo mismo con
   `supabase/migrations/20261211010000_ajustes_tienda.sql` (logo y nombre de la tienda) y
   `supabase/migrations/20261211020000_datos_fiscales.sql` (datos fiscales y numeración de facturas).
   Por último ejecuta también `supabase/migrations/20261211030000_permisos_api.sql` (permisos de la
   API; sin él todas las peticiones a Supabase dan 401).
   Y `supabase/migrations/20261213000000_email_contacto.sql` (datos del titular para el aviso legal).
   Ejecuta también, en orden, el resto de archivos de `supabase/migrations/`, incluido
   `20261228000000_tipos_envio.sql` (tipos de envío de *Ajustes → Envíos*).
   (O con la CLI: `npx supabase link` y `npx supabase db push`.)
3. **Variables de entorno**: copia `.env.example` a `.env.local` y rellena las claves de
   *Project Settings → API Keys* (publishable y secret).
4. **Arranca en local**:
   ```bash
   npm install
   npm run dev
   ```
5. **Hazte administrador**: regístrate en `http://localhost:3000/login` y en el SQL Editor ejecuta:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'TU_EMAIL';
   ```
   Ya puedes entrar en `/admin`.

## Desplegar en Vercel

- Sube el proyecto a un repositorio de GitHub e impórtalo en Vercel (o usa `npx vercel`).
- Añade las mismas variables de `.env.example` en *Vercel → Settings → Environment Variables*.
- En Supabase → *Authentication → URL Configuration*, pon la URL de Vercel como *Site URL*.

## Pendiente / siguientes pasos

- **Emails** (confirmación, envío, respuestas de incidencias): los puntos están marcados con
  comentarios "Aquí enviarías…".

## Pagos con tarjeta y Bizum (TPV Getnet by Santander)

El TPV de Getnet funciona sobre Redsys (redirección + firma HMAC_SHA256_V1). Código en `src/lib/redsys.ts`
y `src/lib/payments.ts`; migración `20261215000000_pagos_tpv.sql`.

1. **Credenciales** en Vercel → Environment Variables (ver `.env.example`): `GETNET_MERCHANT_CODE`,
   `GETNET_TERMINAL`, `GETNET_SECRET_KEY` para cobrar de verdad y, opcionalmente, las `GETNET_TEST_*` de tu
   TPV de pruebas. Sin las de pruebas se usa el comercio de pruebas público de Redsys. Redespliega tras cambiarlas.
2. **Portal del TPV**: notificación online HTTP a `https://TU-DOMINIO/api/pagos/getnet`.
3. **Backoffice → Ajustes → Pagos**: activa la tarjeta, Bizum (si está contratado), modo pruebas/real
   y la transferencia con sus instrucciones (`{pedido}` se sustituye por el número).

Flujo: el checkout crea el pedido y un intento de cobro (`payment_attempts`), `/pago/[id]` envía al cliente a
la página del banco, la notificación firmada llama a `mark_order_paid` y `/pago/resultado` muestra el estado.
Si el pago llega sin stock o para un pedido ya cancelado, se devuelve solo. Los pedidos por TPV sin pagar
se cancelan a las 2 horas. Los reembolsos «al mismo medio de pago» se lanzan en el TPV desde el backoffice.

Prueba en modo pruebas con la tarjeta 4548 8100 0000 0003, caducidad 12/49, CVV 123.

## Recuperar contraseña

- Supabase → Authentication → URL Configuration: añade `http://localhost:3000/**` y, al desplegar, `https://TU-DOMINIO/**` en *Redirect URLs*.
- El enlace del correo caduca según *Email OTP Expiration* (Authentication → Sign In / Providers → Email). Está en 3600 s (1 hora).
- El servidor de correo de Supabase por defecto solo envía a miembros del equipo y unos pocos correos por hora. Para clientes reales configura un SMTP propio (Authentication → Emails → SMTP Settings).
