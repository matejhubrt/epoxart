/**
 * Online payment goes through the Comgate payment gateway, as an online bank transfer (the
 * customer picks their bank and confirms the payment there; no cards). While the gateway is
 * switched off, every place that mentions it is hidden and orders cannot be sent:
 *   - obchodní podmínky (section 3.2) and ochrana osobních údajů (recipients),
 *   - the "Doprava a platba" page,
 *   - the payment choice and the submit button in the checkout.
 *
 * Switch: environment variable PUBLIC_PAYMENT_GATEWAY=on (Vercel -> Settings -> Environment
 * Variables, then redeploy; locally in .env and restart the dev server). Anything else = off.
 * REMEMBER: tell the user whenever this is switched on.
 */
export const PAYMENT_GATEWAY_LIVE = import.meta.env.PUBLIC_PAYMENT_GATEWAY === "on";
