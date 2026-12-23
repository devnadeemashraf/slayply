/**
 * Public half of a key pair that pins the extension ID for every build. Without it Chrome derives
 * the ID of an unpacked extension from its folder path, so moving the folder would lose the data
 * saved under the old ID. Only the public key is kept here; Chrome needs nothing else to load it.
 */
export const EXTENSION_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAnk4FvvbrNtruEQ6WQeCvStfl6lDm7Y3Y+B15J5h7Np1xrKa2yati44/nN3Ue83Aoy31NS0zjnJ/TOW4A7f//Htj0KHnPqQjMcl6eOa7x/9RtvcTwsTUTAFGzr7G7kjHUcuZ92Bv2f48ife4aikH5X6+cNtptp2gTAxFnGvuGwniUqimHIoAkUpp5vSRJT83ujqelh/nEl8319sjX0pWJeQ7VHsfUFIgZcIETIUvHZ6351dZg8aODSTvZDTjznC9GoKg8BCH0ETnmxtfqnplnUXfT7ioLKS4pVEPEyil/knukG4AwSegge1RQ2y9s7UaAGuK937XScLeY9hnBbP4W9QIDAQAB";

/** The ID Chrome derives from EXTENSION_KEY. */
export const EXTENSION_ID = "iljnmipngombklkmmjlfgbgdbnagbnbn";
