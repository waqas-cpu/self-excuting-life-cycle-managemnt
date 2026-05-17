import { privateKeyToAccount } from "viem/accounts";
import type { Hex } from "../interfaces/DataTypes.js";
import type { BatchSigner } from "../interfaces/IAttestationEngine.js";

/**
 * Dev signer only. Production MUST use HSM/MPC (vertical R5.2, horizontal RULE-ZK).
 * Example: `new EnvPrivateKeySigner(process.env.L1_ATTESTATION_PRIVATE_KEY as Hex)`.
 */
export class EnvPrivateKeySigner implements BatchSigner {
  constructor(private readonly privateKey: Hex) {}

  async signHash(hash: Hex): Promise<Hex> {
    const account = privateKeyToAccount(this.privateKey);
    return account.sign({ hash });
  }

  async getAddress(): Promise<Hex> {
    return privateKeyToAccount(this.privateKey).address;
  }

  async getPublicKey(): Promise<Hex> {
    return privateKeyToAccount(this.privateKey).publicKey;
  }
}
