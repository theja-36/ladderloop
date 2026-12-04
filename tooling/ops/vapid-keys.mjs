/**
 * Prints a new VAPID key pair for browser push, made on this machine with Node's own crypto. Nothing is sent anywhere.
 *
 *   node tooling/ops/vapid-keys.mjs
 *
 * Put the two values in the deployment's secret store as VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, and set VAPID_SUBJECT
 * to a mailto: or https: contact. Keep the private key secret; changing the pair means every browser must turn
 * notifications on again.
 */
import { createECDH } from "node:crypto";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
console.info(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString("base64url")}`);
console.info(`VAPID_PRIVATE_KEY=${ecdh.getPrivateKey().toString("base64url")}`);
